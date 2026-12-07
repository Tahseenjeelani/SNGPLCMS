// backend/config.js
// Central place for environment-driven settings. Values are read lazily so
// tests can set process.env before requiring the app.
require('dotenv').config();

const env = process.env;

const config = {
    get nodeEnv() { return env.NODE_ENV || 'development'; },
    get isProduction() { return config.nodeEnv === 'production'; },
    get isTest() { return config.nodeEnv === 'test'; },

    get port() { return Number(env.PORT) || 5000; },
    get mongoUri() { return env.MONGODB_URI || ''; },

    get jwtSecret() { return env.JWT_SECRET || ''; },
    get jwtExpiresIn() { return env.JWT_EXPIRES_IN || '8h'; },

    // Comma-separated list of browser origins allowed to call the API.
    get corsOrigins() {
        return (env.CORS_ORIGIN || 'http://localhost:3000')
            .split(',')
            .map(origin => origin.trim())
            .filter(Boolean);
    },

    // Optional bootstrap admin, created on startup when both are provided.
    get adminEmail() { return (env.ADMIN_EMAIL || '').trim().toLowerCase(); },
    get adminPassword() { return env.ADMIN_PASSWORD || ''; },
    get adminName() { return env.ADMIN_NAME || 'Administrator'; },

    get loginMaxAttempts() { return Number(env.LOGIN_MAX_ATTEMPTS) || 5; },
    get loginWindowMs() { return Number(env.LOGIN_WINDOW_MS) || 15 * 60 * 1000; }
};

const REQUIRED_FOR_SERVER = ['MONGODB_URI', 'JWT_SECRET'];

// Called by server.js before anything starts listening. Failing fast with a
// clear message beats a half-running server that rejects every request.
function assertServerEnv() {
    const missing = REQUIRED_FOR_SERVER.filter(name => !env[name]);
    if (missing.length > 0) {
        throw new Error(
            `Missing required environment variable(s): ${missing.join(', ')}. ` +
            'Copy backend/.env.example to backend/.env and fill it in.'
        );
    }
    if (config.isProduction && config.jwtSecret.length < 32) {
        throw new Error('JWT_SECRET must be at least 32 characters in production.');
    }
}

module.exports = { config, assertServerEnv };
