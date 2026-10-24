import { useEffect, useState } from 'react';
import { ref, onValue, query, limitToLast } from 'firebase/database';
import { db } from '../config/firebase';
import { toList } from '../utils/format';

/** Live value of one database path. Pass `null` to stay idle (e.g. when not allowed to read). */
export function useDbValue<T = any>(path: string | null): { data: T | null; loading: boolean; error: string | null } {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState<boolean>(!!path);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!path) {
      setData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const unsub = onValue(
      ref(db, path),
      (snap) => {
        setData(snap.exists() ? (snap.val() as T) : null);
        setLoading(false);
      },
      (err) => {
        setError(err?.message || 'Permission denied');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [path]);

  return { data, loading, error };
}

/** Live list (object-of-objects → array). `limit` keeps only the newest N children. */
export function useDbList<T extends { id?: string }>(path: string | null, limit?: number) {
  const [list, setList] = useState<T[]>([]);
  const [loading, setLoading] = useState<boolean>(!!path);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!path) {
      setList([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const base = ref(db, path);
    const unsub = onValue(
      limit ? query(base, limitToLast(limit)) : base,
      (snap) => {
        setList(toList<T>(snap.val()));
        setLoading(false);
      },
      (err) => {
        setError(err?.message || 'Permission denied');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [path, limit]);

  return { list, loading, error };
}
