import { useCallback, useEffect, useState } from 'react';
import api, { errorMessage } from '../lib/api';

export function useApi(path, { enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(path) && enabled);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    if (!path || !enabled) return null;
    setLoading(true);
    try {
      const res = await api.get(path);
      setData(res.data);
      setError('');
      return res.data;
    } catch (err) {
      setError(errorMessage(err));
      return null;
    } finally {
      setLoading(false);
    }
  }, [path, enabled]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, loading, error, reload, setData };
}
