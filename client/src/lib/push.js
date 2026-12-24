import api from './api';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_FIREBASE_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const pushConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

export async function enablePushNotifications() {
  if (!pushConfigured) {
    return { ok: false, message: 'Push notifications are not configured for this deployment.' };
  }
  if (!('serviceWorker' in navigator) || !('Notification' in window)) {
    return { ok: false, message: 'This browser does not support web push.' };
  }
  const permission = await window.Notification.requestPermission();
  if (permission !== 'granted') {
    return { ok: false, message: 'Notification permission was not granted.' };
  }
  try {
    const { initializeApp, getApps } = await import('firebase/app');
    const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
    const supported = await isSupported();
    if (!supported) return { ok: false, message: 'Push messaging is not supported in this browser.' };
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    const messaging = getMessaging(app);
    const registration = await navigator.serviceWorker.ready;
    const token = await getToken(messaging, {
      vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration: registration,
    });
    if (!token) return { ok: false, message: 'Could not obtain a push token.' };
    await api.post('/auth/fcm-token', { token, platform: 'web' });
    return { ok: true, message: 'This device is registered for push notifications.' };
  } catch (err) {
    return { ok: false, message: err.message || 'Could not enable push notifications.' };
  }
}
