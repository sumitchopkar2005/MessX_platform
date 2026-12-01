const configuredApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

export const API_BASE_URL = configuredApiUrl ? `${configuredApiUrl}/api` : '/api';
export const SOCKET_SERVER_URL = configuredApiUrl || '/';
