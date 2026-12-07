// backend/models/Purchase.js
const mongoose = require('mongoose');
const { TRADE_SECTIONS, UNITS, SOURCE_DOC_TYPES } = require('../constants');

const purchaseItemSchema = new mongoose.Schema({
    tradeSection: { type: String, enum: TRADE_SECTIONS, required: true },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, enum: UNITS, required: true },
    unitPrice: { type: Number, default: 0, min: 0 },
    // Always recomputed by the server as quantity * unitPrice.
    total: { type: Number, default: 0, min: 0 },
    location: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    // Per-item decision: does this line go into the Store Stock?
    isStoreStockItem: { type: Boolean, default: false },
    sourceDocType: { type: String, enum: SOURCE_DOC_TYPES, required: true },
    sourceReference: { type: String, default: '', trim: true }
});

const purchaseSchema = new mongoose.Schema({
    cpNo: { type: String, required: true, unique: true, trim: true },
    purchaseDate: { type: Date, required: true },
    registerDate: { type: Date, default: Date.now },
    pageNo: { type: String, default: '', trim: true },
    srNo: { type: String, default: '', trim: true },
    // Legacy mirror of the first item's trade section.
    tradeSection: { type: String, enum: TRADE_SECTIONS },
    billInvoiceNo: { type: String, default: '', trim: true },
    items: { type: [purchaseItemSchema], default: [] },
    totalAmount: { type: Number, default: 0, min: 0 },
    purchasedBy: { type: String, required: true, trim: true },
    employeeSnNo: { type: String, default: '', trim: true },
    jobNo: { type: String, default: '', trim: true },
    expenseHead: { type: String, default: '', trim: true },
    // Legacy summary flag: true when at least one line is store stock.
    isStoreStockItem: { type: Boolean, default: false },
    // Legacy mirror of the first item's source document.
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

purchaseSchema.index({ sourceDocType: 1, sourceReference: 1 });
purchaseSchema.index({ 'items.sourceReference': 1 });
purchaseSchema.index({ createdAt: -1 });
purchaseSchema.index({ purchaseDate: -1 });

module.exports = mongoose.model('Purchase', purchaseSchema);
