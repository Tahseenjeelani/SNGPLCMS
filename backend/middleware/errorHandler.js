// backend/middleware/errorHandler.js
const { AppError } = require('../utils/errors');
const { config } = require('../config');

// Unknown /api routes get JSON, not Express's HTML "Cannot GET" page.
function notFound(req, res, next) {
    if (req.path.startsWith('/api')) {
        return res.status(404).json({ message: `No API route for ${req.method} ${req.path}` });
    }
    return next();
}

// Single error middleware. Known error shapes are translated into stable
// status codes and client-safe messages; anything unexpected is logged
// server-side and reported as a generic 500 so internals never leak.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
    if (err instanceof AppError) {
        const body = { message: err.message };
        if (err.details !== undefined) body.details = err.details;
        return res.status(err.status).json(body);
    }

    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'Request body is not valid JSON' });
    }
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ message: 'Request body is too large' });
    }

    if (err.name === 'ValidationError' && err.errors) {
        const details = Object.values(err.errors).map(e => e.message);
        return res.status(400).json({ message: details[0] || 'Validation failed', details });
    }
    if (err.name === 'CastError') {
        return res.status(400).json({ message: `Invalid value for ${err.path}` });
    }
    if (err.code === 11000) {
        const fields = Object.keys(err.keyPattern || err.keyValue || {});
        return res.status(409).json({
            message: `A record with this ${fields.length ? fields.join(', ') : 'value'} already exists`
        });
    }

    if (!config.isTest) {
        console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    }
    return res.status(500).json({ message: 'Internal server error' });
}

module.exports = { notFound, errorHandler };
