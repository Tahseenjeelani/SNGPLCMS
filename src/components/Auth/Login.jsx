// src/components/Auth/Login.jsx
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FaSignInAlt, FaTools } from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

const Login = () => {
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [serverWarning, setServerWarning] = useState('');

    // A hosted backend can be asleep. Touching it as soon as the sign-in page
    // opens lets it start up while the credentials are being typed. A refusal
    // or a missing route is a configuration problem worth showing at once;
    // anything else (still starting, no connection) is left to sign-in.
    useEffect(() => {
        let cancelled = false;
        api.health().catch(err => {
            if (cancelled || !err.status || err.status >= 500) return;
            setServerWarning(err.status === 403
                ? 'This site is not allowed to call the API. The server must list this address in CORS_ORIGIN.'
                : `The API is not answering as expected (HTTP ${err.status}).`);
        });
        return () => { cancelled = true; };
    }, []);

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError('');
        setSubmitting(true);
        try {
            await login(email.trim(), password);
            const target = location.state?.from?.pathname || '/dashboard';
            navigate(target, { replace: true });
        } catch (err) {
            setError(err.message || 'Sign in failed. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="login-page">
            <div className="card login-card">
                <div className="login-brand">
                    <span className="login-logo"><FaTools /></span>
                    <div>
                        <h1 className="login-title">SNGPL CMS</h1>
                        <p className="login-subtitle">Civil Maintenance Management System</p>
                    </div>
                </div>

                {serverWarning && <div className="alert alert-danger">{serverWarning}</div>}
                {error && <div className="alert alert-danger">{error}</div>}

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label" htmlFor="login-email">Email</label>
                        <input
                            id="login-email"
                            type="email"
                            className="form-control"
                            value={email}
                            onChange={event => setEmail(event.target.value)}
                            autoComplete="username"
                            required
                            autoFocus
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label" htmlFor="login-password">Password</label>
                        <input
                            id="login-password"
                            type="password"
                            className="form-control"
                            value={password}
                            onChange={event => setPassword(event.target.value)}
                            autoComplete="current-password"
                            required
                        />
                    </div>
                    <button type="submit" className="btn btn-primary login-submit" disabled={submitting}>
                        <FaSignInAlt /> {submitting ? 'Signing in...' : 'Sign in'}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default Login;
