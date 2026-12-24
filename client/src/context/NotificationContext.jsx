import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api, { errorMessage, TOKEN_KEY } from '../lib/api';
import { connectSocket, getSocket } from '../lib/socket';
import { useAuth } from './AuthContext';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const fetchAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data } = await api.get('/notifications');
      setNotifications(data.notifications || []);
      setUnread((data.notifications || []).filter((n) => !n.readAt).length);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not load notifications. Try again.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  const fetchUnread = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await api.get('/notifications/unread-count');
      setUnread(data.count || 0);
    } catch (err) {
      setError(errorMessage(err, 'Could not refresh notification count.'));
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnread(0);
      setError('');
      return undefined;
    }
    fetchUnread();
    const token = localStorage.getItem(TOKEN_KEY);
    const socket = connectSocket(token);
    if (!socket) return undefined;
    const onNew = (payload) => {
      setNotifications((prev) => [payload, ...prev].slice(0, 200));
      setUnread((count) => count + 1);
      toast(payload.title, { icon: '🔔', id: String(payload._id) });
      if (document.hidden && 'Notification' in window && window.Notification.permission === 'granted') {
        try {
          new window.Notification(payload.title, { body: payload.body, icon: '/icons/icon-192.png' });
        } catch {
          /* browser may block in some contexts */
        }
      }
    };
    socket.on('notification:new', onNew);
    return () => {
      const active = getSocket();
      if (active) active.off('notification:new', onNew);
    };
  }, [user, fetchUnread]);

  const markRead = useCallback(
    async (id) => {
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, readAt: new Date().toISOString() } : n))
      );
      setUnread((count) => Math.max(0, count - 1));
      try {
        await api.patch(`/notifications/${id}/read`);
      } catch (err) {
        toast.error(errorMessage(err, 'Could not mark notification as read'));
        fetchAll();
      }
    },
    [fetchAll]
  );

  const markAllRead = useCallback(async () => {
    try {
      await api.post('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
      setUnread(0);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Could not mark notifications as read.'));
      toast.error(errorMessage(err, 'Could not mark notifications as read'));
    }
  }, []);

  const remove = useCallback(
    async (id) => {
      const target = notifications.find((n) => n._id === id);
      try {
        await api.delete(`/notifications/${id}`);
        setNotifications((prev) => prev.filter((n) => n._id !== id));
        if (target && !target.readAt) setUnread((count) => Math.max(0, count - 1));
      } catch (err) {
        toast.error(errorMessage(err, 'Could not delete notification'));
      }
    },
    [notifications]
  );

  const value = useMemo(
    () => ({
      notifications,
      unread,
      loading,
      error,
      drawerOpen,
      setDrawerOpen,
      fetchAll,
      fetchUnread,
      markRead,
      markAllRead,
      remove,
    }),
    [notifications, unread, loading, error, drawerOpen, fetchAll, fetchUnread, markRead, markAllRead, remove]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
