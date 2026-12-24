const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const { app } = require('../src/app');
const { errorHandler } = require('../src/middleware/error');

let server;
let baseUrl;

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

test('root endpoint reports that the API process is running', async () => {
  const response = await fetch(baseUrl);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, message: 'MessX API is running' });
});

test('health endpoint reports database readiness accurately', async () => {
  const wasConnected = mongoose.connection.readyState === 1;
  const response = await fetch(`${baseUrl}/api/health`);
  const body = await response.json();
  assert.equal(response.status, wasConnected ? 200 : 503);
  assert.equal(body.ok, wasConnected);
  assert.equal(body.database, wasConnected ? 'ready' : 'unavailable');
});

test('unknown API routes return a JSON 404', async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  assert.equal(response.status, 404);
  assert.match((await response.json()).message, /Route not found/);
});

test('malformed JSON is handled as a client error', async () => {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid',
  });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).message, 'Malformed JSON request body');
});

test('null and non-object JSON bodies are rejected with HTTP 400', async (t) => {
  for (const body of ['null', '[]', '"text"']) {
    await t.test(body, async () => {
      const response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      assert.equal(response.status, 400);
      assert.equal(typeof (await response.json()).message, 'string');
    });
  }
});

test('owner registration rejects short passwords before database access', async () => {
  const response = await fetch(`${baseUrl}/api/auth/register-owner`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Test Owner',
      email: 'owner@example.test',
      password: 'short1',
      messName: 'Test Mess',
    }),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).message, /10 and 128/);
});

test('untrusted browser origins receive no CORS grant', async () => {
  const response = await fetch(`${baseUrl}/api/health`, { headers: { Origin: 'https://attacker.example' } });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
});

test('central error logs and responses omit database URIs and credential text', () => {
  const originalError = console.error;
  let logged;
  let statusCode;
  let responseBody;
  console.error = (...args) => {
    logged = JSON.stringify(args);
  };
  try {
    errorHandler(
      new Error('mongodb://user:password@host/db?token=secret JWT_SECRET=private'),
      { method: 'GET', path: '/api/private' },
      {
        status(code) {
          statusCode = code;
          return this;
        },
        json(body) {
          responseBody = body;
          return this;
        },
      },
      () => {}
    );
  } finally {
    console.error = originalError;
  }
  assert.equal(statusCode, 500);
  assert.equal(responseBody.message, 'Internal server error');
  assert.doesNotMatch(logged, /password|token=secret|JWT_SECRET=private/);
});
