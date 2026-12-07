// src/context/AuthContext.jsx
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore, UNAUTHORIZED_EVENT } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    // Restore the session from a stored token on first load.
    useEffect(() => {
        let cancelled = false;
        if (!tokenStore.get()) {
            setLoading(false);
            return undefined;
        }
        api.getMe()
            .then(res => { if (!cancelled) setUser(res.user); })
            // A rejected token has already been cleared by the API layer. Any
            // other failure (the server is restarting, the connection dropped)
            // keeps the token so the next load can restore the session.
            .catch(err => { if (err.status === 401) tokenStore.clear(); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, []);

    // The API layer announces rejected tokens; sign out so the router can
    // send the user to the login page instead of showing empty screens.
    useEffect(() => {
        const handleUnauthorized = () => setUser(null);
        window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
        return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    }, []);

    const login = useCallback(async (email, password) => {
        const { token, user: loggedIn } = await api.login(email, password);
        tokenStore.set(token);
        setUser(loggedIn);
        return loggedIn;
    }, []);

    const logout = useCallback(() => {
        tokenStore.clear();
        setUser(null);
    }, []);

    const value = useMemo(() => ({ user, loading, login, logout }), [user, loading, login, logout]);

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
    return context;
}
