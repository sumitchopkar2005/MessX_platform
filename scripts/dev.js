const { spawn } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const path = require('node:path');

const rootDir = path.resolve(__dirname, '..');
const clientDir = path.join(rootDir, 'client');
const serverDir = path.join(rootDir, 'server');
const dotenv = require(path.join(serverDir, 'node_modules', 'dotenv'));

function readPortFromEnvFile(filePath, ...names) {
  if (!fs.existsSync(filePath)) return undefined;
  const parsed = dotenv.parse(fs.readFileSync(filePath));
  for (const name of names) {
    const port = Number(parsed[name]);
    if (Number.isInteger(port) && port > 0 && port <= 65535) return port;
  }
  return undefined;
}

function isPortAvailable(port) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', (error) => {
      if (error.code === 'EADDRINUSE') return resolve(false);
      return reject(error);
    });
    probe.listen(port, '127.0.0.1', () => {
      probe.close((error) => (error ? reject(error) : resolve(true)));
    });
  });
}

async function findAvailablePort(startPort) {
  for (let port = startPort; port <= 65535; port += 1) {
    if (await isPortAvailable(port)) return port;
  }
  throw new Error(`No available port found starting at ${startPort}`);
}

function waitForHttp(url, label, child) {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    let settled = false;
    let retryTimer;

    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(retryTimer);
      if (error) reject(error);
      else resolve();
    };

    const check = () => {
      if (child.exitCode !== null || child.signalCode) {
        return finish(new Error(`${label} exited before becoming ready`));
      }
      if (Date.now() - startedAt >= 60000) {
        return finish(new Error(`${label} did not become ready within 60 seconds`));
      }

      const request = http.get(url, (response) => {
        response.resume();
        if (response.statusCode >= 200 && response.statusCode < 400) return finish();
        retryTimer = setTimeout(check, 500);
      });
      request.setTimeout(1500, () => request.destroy());
      request.on('error', () => {
        retryTimer = setTimeout(check, 500);
      });
    };

    check();
  });
}

function openBrowser(url) {
  if (process.env.MESSX_OPEN_BROWSER === 'false') return;

  let command;
  let args;
  if (process.platform === 'win32') {
    command = 'cmd.exe';
    args = ['/c', 'start', '', url];
  } else if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else {
    command = 'xdg-open';
    args = [url];
  }

  const browser = spawn(command, args, { stdio: 'ignore', detached: true });
  browser.on('error', (error) => {
    console.warn(`[dev] Could not open a browser automatically: ${error.message}`);
  });
  browser.unref();
}

async function start() {
  const serverEnvFile = path.join(serverDir, '.env');
  const clientEnvFile = path.join(clientDir, '.env');
  const apiStartPort =
    Number(process.env.MESSX_PORT || process.env.PORT) ||
    readPortFromEnvFile(serverEnvFile, 'MESSX_PORT', 'PORT') ||
    5500;
  const clientStartPort =
    Number(process.env.VITE_PORT) ||
    readPortFromEnvFile(clientEnvFile, 'VITE_PORT') ||
    5180;

  const apiPort = await findAvailablePort(apiStartPort);
  const clientPort = await findAvailablePort(clientStartPort);
  const apiUrl = `http://127.0.0.1:${apiPort}`;
  const clientUrl = `http://127.0.0.1:${clientPort}`;

  const serverEntry = path.join(serverDir, 'node_modules', 'nodemon', 'bin', 'nodemon.js');
  const viteEntry = path.join(clientDir, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!fs.existsSync(serverEntry)) throw new Error(`Server dependencies are missing. Run npm install in ${serverDir}`);
  if (!fs.existsSync(viteEntry)) throw new Error(`Client dependencies are missing. Run npm install in ${clientDir}`);

  const children = [];
  let stopping = false;
  let exitCode = 0;

  const stopChildren = (code = 0) => {
    if (stopping) return;
    stopping = true;
    exitCode = code;
    for (const child of children) {
      if (child.exitCode === null && !child.signalCode) child.kill();
    }
  };

  const watchChild = (label, child) => {
    children.push(child);
    child.on('error', (error) => {
      console.error(`[dev] Failed to start ${label}: ${error.message}`);
      stopChildren(1);
    });
    child.on('exit', (code) => {
      if (!stopping && code !== 0) {
        console.error(`[dev] ${label} stopped unexpectedly`);
        stopChildren(code || 1);
      }
    });
  };

  process.on('SIGINT', () => stopChildren(0));
  process.on('SIGTERM', () => stopChildren(0));

  const api = spawn(process.execPath, [serverEntry, '--exitcrash', 'src/index.js'], {
    cwd: serverDir,
    env: { ...process.env, MESSX_PORT: String(apiPort), CLIENT_URL: clientUrl },
    stdio: 'inherit',
  });
  watchChild('API server', api);

  console.log(`[dev] Starting API on ${apiUrl}`);

  try {
    await waitForHttp(`${apiUrl}/api/health`, 'API server', api);
  } catch (error) {
    if (!stopping) {
      console.error(`[dev] ${error.message}`);
      stopChildren(1);
    }
  }

  if (!stopping) {
    console.log(`[dev] API health: ${apiUrl}/api/health`);
    const frontend = spawn(
      process.execPath,
      [viteEntry, '--host', '127.0.0.1', '--port', String(clientPort), '--strictPort'],
      {
        cwd: clientDir,
        env: {
          ...process.env,
          VITE_API_URL: apiUrl,
          VITE_API_PROXY_TARGET: apiUrl,
        },
        stdio: 'inherit',
      }
    );
    watchChild('Frontend', frontend);
    console.log(`[dev] Starting frontend on ${clientUrl}`);

    try {
      await waitForHttp(clientUrl, 'Frontend', frontend);
      if (!stopping) {
        console.log(`[dev] Frontend: ${clientUrl}`);
        openBrowser(clientUrl);
      }
    } catch (error) {
      if (!stopping) {
        console.error(`[dev] ${error.message}`);
        stopChildren(1);
      }
    }
  }

  await Promise.all(
    children.map(
      (child) =>
        new Promise((resolve) => {
          if (child.exitCode !== null || child.signalCode) return resolve();
          child.once('exit', resolve);
        })
    )
  );
  process.exitCode = exitCode;
}

start().catch((error) => {
  console.error(`[dev] ${error.message}`);
  process.exitCode = 1;
});
