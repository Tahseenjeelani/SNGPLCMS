// backend/app.js
// Builds the Express application. Kept separate from server.js so tests can
// mount it without opening a port or connecting to MongoDB.
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { config } = require('./config');
const { AppError } = require('./utils/errors');
const { authenticate } = require('./middleware/auth');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth');
const complaintRoutes = require('./routes/complaints');
const issueRoutes = require('./routes/issues');
const purchaseRoutes = require('./routes/purchases');
const scrapRoutes = require('./routes/scraps');
const stockRoutes = require('./routes/stock');
const stockAdjustmentRoutes = require('./routes/stockAdjustments');
const dashboardRoutes = require('./routes/dashboard');

const CONNECTION_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'];

function corsOrigin(origin, callback) {
    // Same-origin requests, curl and server-to-server calls carry no Origin.
    if (!origin) return callback(null, true);
    const allowed = config.corsOrigins;
    if (allowed.includes('*') || allowed.includes(origin)) return callback(null, true);
    return callback(new AppError('Origin is not allowed by CORS', 403));
}

function createApp() {
    const app = express();
    app.disable('x-powered-by');

    app.use(cors({ origin: corsOrigin, credentials: true }));
    app.use(express.json({ limit: '1mb' }));

    app.get('/api/health', (req, res) => {
        const readyState = mongoose.connection.readyState;
        const database = CONNECTION_STATES[readyState] || 'unknown';
        res.status(readyState === 1 ? 200 : 503).json({
            status: readyState === 1 ? 'ok' : 'degraded',
            database
        });
    });

    // /login is public; everything else below requires a valid token.
    app.use('/api/auth', authRoutes);
    app.use('/api/complaints', authenticate, complaintRoutes);
    app.use('/api/issues', authenticate, issueRoutes);
    app.use('/api/purchases', authenticate, purchaseRoutes);
    app.use('/api/scraps', authenticate, scrapRoutes);
    app.use('/api/stock', authenticate, stockRoutes);
    app.use('/api/stock-adjustments', authenticate, stockAdjustmentRoutes);
    app.use('/api/dashboard', authenticate, dashboardRoutes);

    app.use(notFound);
    app.use(errorHandler);

    return app;
}

module.exports = { createApp };
