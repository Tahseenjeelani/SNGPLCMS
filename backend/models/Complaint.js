// backend/models/Complaint.js
const mongoose = require('mongoose');
const { COMPLAINT_STATUSES } = require('../constants');

const complaintSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true, trim: true },
    complaintDate: { type: Date, required: true },
    description: { type: String, required: true, trim: true },
    complainant: { type: String, required: true, trim: true },
    station: { type: String, trim: true, default: '' },
    location: { type: String, trim: true, default: '' },
    status: { type: String, enum: COMPLAINT_STATUSES, default: 'Open' },
    remarks: { type: String, trim: true, default: '' },
    createdBy: String,
    createdAt: { type: Date, default: Date.now },
    modifiedBy: String,
    modifiedAt: Date,
    // Soft delete: records are never removed from an audit register.
    isActive: { type: Boolean, default: true },
    deletedAt: Date,
    deletedBy: String
});

complaintSchema.index({ status: 1, createdAt: -1 });
complaintSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Complaint', complaintSchema);
