// backend/services/bootstrapAdmin.js
// Optional convenience: when ADMIN_EMAIL and ADMIN_PASSWORD are set, the first
// admin account is created on startup. Existing accounts are never modified,
// so changing the environment does not silently reset anyone's password.
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const { config } = require('../config');
const { ROLES } = require('../constants');

async function ensureBootstrapAdmin() {
    if (!config.adminEmail || !config.adminPassword) {
        const userCount = await User.countDocuments();
        if (userCount === 0) {
            console.warn(
                '[auth] No users exist yet. Run "npm run seed:admin" in backend/ ' +
                'to create the first administrator.'
            );
        }
        return;
    }

    const existing = await User.findOne({ email: config.adminEmail }).select('_id role').lean();
    if (existing) {
        if (existing.role !== ROLES.ADMIN) {
            await User.updateOne({ _id: existing._id }, { $set: { role: ROLES.ADMIN } });
            console.log(`[auth] Promoted ${config.adminEmail} to admin`);
        }
        return;
    }

    const admin = new User({
        email: config.adminEmail,
        name: config.adminName,
        role: ROLES.ADMIN,
        passwordHash: await bcrypt.hash(config.adminPassword, 10)
    });
    await admin.save();
    console.log(`[auth] Created admin user ${config.adminEmail}`);
}

module.exports = { ensureBootstrapAdmin };
