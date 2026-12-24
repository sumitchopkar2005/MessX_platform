import { io } from 'socket.io-client';
import { SOCKET_SERVER_URL } from './apiConfig';

let socket = null;

export function connectSocket(token) {
  if (!token) return null;
  if (!socket) {
    socket = io(SOCKET_SERVER_URL, {
      auth: { token },
      autoConnect: true,
      transports: ['websocket', 'polling'],
    });
  } else {
    socket.auth = { token };
    if (!socket.connected) socket.connect();
  }
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
