// backend/models/Scrap.js
const mongoose = require('mongoose');
const { TRADE_SECTIONS, UNITS, SOURCE_DOC_TYPES } = require('../constants');

const scrapItemSchema = new mongoose.Schema({
    tradeSection: { type: String, enum: TRADE_SECTIONS, required: true },
    itemId: { type: String, default: '' },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, enum: UNITS, required: true },
    sourceDocType: { type: String, enum: SOURCE_DOC_TYPES, required: true },
    sourceReference: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true }
});

const scrapSchema = new mongoose.Schema({
    srNo: { type: String, required: true, unique: true, trim: true },
    date: { type: Date, required: true },
    location: { type: String, default: '', trim: true },
    returnedBy: { type: String, required: true, trim: true },
    sourceOfShifting: { type: String, default: '', trim: true },
    // The top-level item fields below mirror the first entry in `items` and
    // exist only for backwards compatibility with records created before
    // multi-item support. New code must read `items`.
    tradeSection: { type: String, enum: TRADE_SECTIONS },
    itemId: { type: String, default: '' },
    itemName: { type: String, default: '', trim: true },
    quantity: { type: Number, default: 0, min: 0 },
    unit: { type: String, enum: UNITS },
    items: { type: [scrapItemSchema], default: [] },
    description: { type: String, default: '', trim: true },
    receivedBy: { type: String, default: '', trim: true },
    sourceDocType: { type: String, enum: SOURCE_DOC_TYPES },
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

scrapSchema.index({ sourceDocType: 1, sourceReference: 1 });
scrapSchema.index({ 'items.sourceReference': 1 });
scrapSchema.index({ createdAt: -1 });
scrapSchema.index({ date: -1 });

module.exports = mongoose.model('Scrap', scrapSchema);
