// backend/server.js
// Process entry point: validates the environment, connects to MongoDB and
// only then starts listening.
const mongoose = require('mongoose');
const { config, assertServerEnv } = require('./config');
const { createApp } = require('./app');
const { ensureBootstrapAdmin } = require('./services/bootstrapAdmin');

assertServerEnv();

const app = createApp();
let server;

mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 })
    .then(async () => {
        console.log('MongoDB connected successfully');
        await ensureBootstrapAdmin();
        server = app.listen(config.port, () => {
            console.log(`Server running on port ${config.port}`);
        });
    })
    .catch((err) => {
        console.error('Failed to start server:', err.message);
        process.exit(1);
    });

function shutdown(signal) {
    console.log(`${signal} received, shutting down`);
    const closeDatabase = () => {
        mongoose.connection.close(false)
            .then(() => process.exit(0))
            .catch(() => process.exit(1));
    };
    if (server) {
        server.close(closeDatabase);
        // Do not wait forever for keep-alive connections.
        setTimeout(() => process.exit(1), 10000).unref();
    } else {
        closeDatabase();
    }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => {
    console.error('Unhandled promise rejection:', reason);
});
