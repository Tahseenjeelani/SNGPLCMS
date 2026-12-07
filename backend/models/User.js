// backend/models/User.js
const mongoose = require('mongoose');
const { USER_ROLES, ROLES } = require('../constants');

const userSchema = new mongoose.Schema({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    // Never returned by default; the login route opts in explicitly.
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, default: ROLES.STAFF },
    isActive: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
    lastLoginAt: Date
});

module.exports = mongoose.model('User', userSchema);
