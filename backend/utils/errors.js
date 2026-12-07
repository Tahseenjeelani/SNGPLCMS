// backend/utils/errors.js

// An error that is safe to show the client (message + HTTP status).
class AppError extends Error {
    constructor(message, status = 400, details) {
        super(message);
        this.name = 'AppError';
        this.status = status;
        if (details !== undefined) this.details = details;
    }
}

// Wraps an async route handler so rejected promises reach the error middleware
// instead of hanging the request (Express 4 does not do this on its own).
const asyncHandler = (fn) => (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = { AppError, asyncHandler };
