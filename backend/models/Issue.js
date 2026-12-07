// backend/models/Issue.js
const mongoose = require('mongoose');
const { TRADE_SECTIONS, UNITS, SOURCE_DOC_TYPES } = require('../constants');

const issueSchema = new mongoose.Schema({
    irNo: { type: String, required: true, unique: true, trim: true },
    issueDate: { type: Date, required: true },
    tradeSection: { type: String, enum: TRADE_SECTIONS, required: true },
    itemId: { type: String, default: '' },
    itemName: { type: String, required: true, trim: true },
    // Legacy mirror of issuedQuantity, kept so older records and clients keep working.
    quantity: { type: Number, default: 0, min: 0 },
    issuedQuantity: { type: Number, default: 0, min: 0 },
    returnQuantity: { type: Number, default: 0, min: 0 },
    unit: { type: String, enum: UNITS, required: true },
    returnUnit: { type: String, enum: UNITS },
    vehicleNo: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    issuedTo: { type: String, required: true, trim: true },
    issuedBy: { type: String, default: '', trim: true },
    station: { type: String, default: '', trim: true },
    location: { type: String, default: '', trim: true },
    // Legacy flag for records that only stored a site return in `quantity`.
    isSiteReturn: { type: Boolean, default: false },
    // Flat single source document (one per entry)
    sourceDocType: { type: String, enum: SOURCE_DOC_TYPES, required: true },
    // Required for every source type except ROUTINE_WORK (enforced by the route).
    sourceReference: { type: String, default: '', trim: true },
    remarks: { type: String, default: '', trim: true },
    createdBy: String,
    createdAt: { type: Date, default: Date.now },
    modifiedBy: String,
    modifiedAt: Date,
    isActive: { type: Boolean, default: true },
    deletedAt: Date,
    deletedBy: String
});

issueSchema.index({ sourceDocType: 1, sourceReference: 1 });
issueSchema.index({ createdAt: -1 });
issueSchema.index({ tradeSection: 1, createdAt: -1 });

module.exports = mongoose.model('Issue', issueSchema);
