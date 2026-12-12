"use client";

import { useCallback, useEffect, useRef, useState, type DependencyList } from "react";

import { friendlyError } from "@/lib/format";

/**
 * Corre una consulta al montar (y cuando cambian las dependencias). Devuelve data, loading, error,
 * reload (vuelve a pedir sin borrar lo que ya se ve) y setData (para actualizar al toque, antes de que responda la base).
 */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null }>({
    data: null,
    loading: true,
    error: null,
  });
  const [nonce, setNonce] = useState(0);
  const lastNonce = useRef(0);

  useEffect(() => {
    let alive = true;
    const isReload = nonce !== lastNonce.current;
    lastNonce.current = nonce;
    // Si es un reload, se deja lo que ya se ve; si cambiaron las dependencias, se muestra cargando.
    setState((s) => (isReload ? { ...s, error: null } : { data: null, loading: true, error: null }));
    fn().then(
      (data) => alive && setState({ data, loading: false, error: null }),
      (err) => alive && setState((s) => ({ data: isReload ? s.data : null, loading: false, error: friendlyError(err) })),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((update: (prev: T | null) => T | null) => {
    setState((s) => ({ ...s, data: update(s.data) }));
  }, []);
  return { ...state, reload, setData };
}
