// backend/routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { config } = require('../config');
const { ROLES } = require('../constants');
const User = require('../models/User');
const { AppError, asyncHandler } = require('../utils/errors');
const { validateObject } = require('../utils/validate');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// In-memory brute-force guard: counts failed attempts per IP + email inside a
// rolling window. It is per-process, which is enough for a single API server;
// a multi-instance deployment should move this to a shared store.
const attempts = new Map();

// A real hash of a value nobody knows. Comparing against it when the account
// does not exist keeps the response time similar to a wrong-password response.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('sngl-timing-equaliser', 10);

function attemptKey(req, email) {
    return `${req.ip}|${email}`;
}

function pruneAttempts(now) {
    if (attempts.size < 500) return;
    for (const [key, record] of attempts) {
        if (record.resetAt <= now) attempts.delete(key);
    }
}

function assertNotLocked(key) {
    const now = Date.now();
    pruneAttempts(now);
    const record = attempts.get(key);
    if (record && record.resetAt > now && record.count >= config.loginMaxAttempts) {
        const minutes = Math.max(1, Math.ceil((record.resetAt - now) / 60000));
        throw new AppError(`Too many failed sign-in attempts. Try again in ${minutes} minute(s).`, 429);
    }
}

function recordFailure(key) {
    const now = Date.now();
    const record = attempts.get(key);
    if (!record || record.resetAt <= now) {
        attempts.set(key, { count: 1, resetAt: now + config.loginWindowMs });
        return;
    }
    record.count += 1;
}

const loginSchema = {
    email: {
        type: 'string',
        required: true,
        maxLength: 254,
        pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        patternMessage: 'must be a valid email address'
    },
    // Not trimmed: passwords may legitimately contain spaces.
    password: { type: 'string', required: true, maxLength: 200, trim: false }
};

function publicUser(user) {
    return { id: String(user._id), email: user.email, name: user.name, role: user.role };
}

// POST /api/auth/login
router.post('/login', asyncHandler(async (req, res) => {
    const { email, password } = validateObject(req.body, loginSchema);
    const normalizedEmail = email.toLowerCase();
    const key = attemptKey(req, normalizedEmail);

    assertNotLocked(key);

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    // Always run a comparison so a missing account and a wrong password take
    // a similar amount of time.
    const hash = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
    const ok = await bcrypt.compare(password, hash);

    if (!user || !ok || user.isActive === false) {
        recordFailure(key);
        throw new AppError('Invalid email or password', 401);
    }

    attempts.delete(key);
    user.lastLoginAt = new Date();
    await user.save();

    const token = jwt.sign(
        { sub: String(user._id), role: user.role },
        config.jwtSecret,
        { expiresIn: config.jwtExpiresIn }
    );
    res.json({ token, user: publicUser(user) });
}));

// GET /api/auth/me
router.get('/me', authenticate, asyncHandler(async (req, res) => {
    res.json({ user: req.user });
}));

// POST /api/auth/users — admins create staff accounts.
const createUserSchema = {
    email: loginSchema.email,
    name: { type: 'string', required: true, maxLength: 120 },
    password: { type: 'string', required: true, minLength: 8, maxLength: 200, trim: false },
    role: { type: 'enum', values: [ROLES.ADMIN, ROLES.STAFF], default: ROLES.STAFF }
};

router.post('/users', authenticate, asyncHandler(async (req, res) => {
    if (req.user.role !== ROLES.ADMIN) throw new AppError('You do not have permission to perform this action', 403);
    const { email, name, password, role } = validateObject(req.body, createUserSchema);
    const normalizedEmail = email.toLowerCase();

    if (await User.findOne({ email: normalizedEmail }).select('_id').lean()) {
        throw new AppError('A user with this email already exists', 409);
    }

    const user = new User({
        email: normalizedEmail,
        name,
        role,
        passwordHash: await bcrypt.hash(password, 10)
    });
    await user.save();
    res.status(201).json({ user: publicUser(user) });
}));

module.exports = router;
