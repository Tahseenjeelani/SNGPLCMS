'use strict';
// tests/helpers/setup.js
// Wires the Express app to in-memory models and returns a supertest agent.
const path = require('path');
const Module = require('module');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { createModel } = require('./memoryModels');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-not-used-in-production';
process.env.CORS_ORIGIN = 'http://localhost:3000';

const models = {
    User: createModel('User', { unique: ['email'], hidden: ['passwordHash'] }),
    Counter: createModel('Counter'),
    Complaint: createModel('Complaint', { unique: ['id'] }),
    Issue: createModel('Issue', { unique: ['irNo'] }),
    Purchase: createModel('Purchase', { unique: ['cpNo'] }),
    Scrap: createModel('Scrap', { unique: ['srNo'] }),
    StockAdjustment: createModel('StockAdjustment', { unique: ['ref'] }),
    StockVerification: createModel('StockVerification')
};

const mongooseStub = {
    connection: { readyState: 1, close: async () => {} },
    Schema: class Schema {},
    model: () => { throw new Error('tests must use the in-memory models'); }
};

// Anything under backend/ that asks for a model gets the in-memory one.
const APP_ROOT = path.resolve(__dirname, '..', '..');

const originalLoad = Module._load;
Module._load = function load(requested, parent, ...rest) {
    if (requested === 'mongoose') return mongooseStub;
    const modelMatch = /^(?:\.\.\/|\.\/)models\/(\w+)$/.exec(requested);
    if (modelMatch && parent && parent.filename && parent.filename.startsWith(`${APP_ROOT}${path.sep}`)) {
        const model = models[modelMatch[1]];
        if (!model) throw new Error(`No in-memory model registered for ${modelMatch[1]}`);
        return model;
    }
    return originalLoad.call(this, requested, parent, ...rest);
};

const { createApp } = require('../../app');
const app = createApp();

function reset() {
    for (const model of Object.values(models)) model.reset();
}

async function createUser({ email = 'admin@example.com', name = 'Admin', role = 'admin', password = 'password123' } = {}) {
    const user = new models.User({
        email,
        name,
        role,
        isActive: true,
        passwordHash: await bcrypt.hash(password, 4)
    });
    await user.save();
    return user;
}

function tokenFor(user) {
    return jwt.sign({ sub: String(user._id), role: user.role }, process.env.JWT_SECRET, { expiresIn: '1h' });
}

module.exports = { app, request, models, reset, createUser, tokenFor };
