import { io } from 'socket.io-client';
import { API_BASE, getStoredStaffToken } from './api';

let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io(API_BASE, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });
  }
  return socket;
}

export function joinStaffRoom(tokenOverride) {
  const s = getSocket();
  const effectiveToken = tokenOverride || getStoredStaffToken() || undefined;
  s.emit('staff:join', { token: effectiveToken });
}
