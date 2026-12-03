import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../services/api";

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const fnRef = useRef(fn); fnRef.current = fn;

  const run = useCallback(async () => {
    setLoading(true); setError(null);
    try { const r = await fnRef.current(); if (alive.current) setData(r); }
    catch (e) { if (alive.current) setError(errorMessage(e)); }
    finally { if (alive.current) setLoading(false); }
  }, []);

  useEffect(() => { alive.current = true; run(); return () => { alive.current = false; }; /* eslint-disable-next-line */ }, deps);
  return { data, loading, error, reload: run, setData };
}
