// src/hooks/useApiResource.js
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loads a resource from the API and exposes { data, loading, error, reload }.
 *
 * @param {Function} fetcher  called on mount, when `deps` change and on reload
 * @param {Array} deps        values that should trigger a refetch (e.g. an id)
 */
export function useApiResource(fetcher, deps = []) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [reloadToken, setReloadToken] = useState(0);

    // Kept in a ref so callers can pass an inline function without causing
    // a refetch on every render.
    const fetcherRef = useRef(fetcher);
    fetcherRef.current = fetcher;

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError('');

        Promise.resolve()
            .then(() => fetcherRef.current())
            .then(result => { if (!cancelled) setData(result); })
            .catch(err => { if (!cancelled) setError(err.message || 'Something went wrong'); })
            .finally(() => { if (!cancelled) setLoading(false); });

        return () => { cancelled = true; };
        // The caller controls refetching through `deps` and `reload`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [...deps, reloadToken]);

    const reload = useCallback(() => setReloadToken(token => token + 1), []);

    return { data, loading, error, reload, setData };
}
