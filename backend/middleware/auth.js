// backend/middleware/auth.js
const jwt = require('jsonwebtoken');
const { config } = require('../config');
const { AppError } = require('../utils/errors');
const User = require('../models/User');

function extractToken(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    const token = header.slice('Bearer '.length).trim();
    return token || null;
}

// Requires a valid bearer token and an active user. The user is re-read from
// the database on every request so a deactivated account loses access at once
// instead of when its token expires.
async function authenticate(req, res, next) {
    try {
        const token = extractToken(req);
        if (!token) throw new AppError('Authentication required', 401);

        let payload;
        try {
            payload = jwt.verify(token, config.jwtSecret);
        } catch (err) {
            const message = err.name === 'TokenExpiredError' ? 'Session expired, please sign in again' : 'Invalid token';
            throw new AppError(message, 401);
        }

        const user = await User.findById(payload.sub).select('name email role isActive').lean();
        if (!user || user.isActive === false) throw new AppError('Account is no longer active', 401);

        req.user = { id: String(user._id), name: user.name, email: user.email, role: user.role };
        next();
    } catch (err) {
        next(err);
    }
}

function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user) return next(new AppError('Authentication required', 401));
        if (!roles.includes(req.user.role)) {
            return next(new AppError('You do not have permission to perform this action', 403));
        }
        return next();
    };
}

module.exports = { authenticate, requireRole, extractToken };
