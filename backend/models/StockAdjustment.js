// backend/models/StockAdjustment.js
// Manual stock additions that are not Issue or Cash Purchase documents:
// Material Receipt / Store Addition (MR/D.A.) and direct cash purchases.
const mongoose = require('mongoose');
const { TRADE_SECTIONS, UNITS, ADJUSTMENT_DOC_TYPES } = require('../constants');

const stockAdjustmentSchema = new mongoose.Schema({
    ref: { type: String, required: true, unique: true, trim: true },
    docType: { type: String, enum: ADJUSTMENT_DOC_TYPES, required: true },
    date: { type: Date, required: true, default: Date.now },
    tradeSection: { type: String, enum: TRADE_SECTIONS, required: true },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, enum: UNITS, required: true },
    docRef: { type: String, default: '', trim: true },
    remarks: { type: String, default: '', trim: true },
    createdBy: String,
    createdAt: { type: Date, default: Date.now },
    isActive: { type: Boolean, default: true },
    deletedAt: Date,
    deletedBy: String
});

stockAdjustmentSchema.index({ isActive: 1, date: -1 });

module.exports = mongoose.model('StockAdjustment', stockAdjustmentSchema);
