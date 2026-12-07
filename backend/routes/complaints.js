// backend/routes/complaints.js
const express = require('express');
const router = express.Router();
const Complaint = require('../models/Complaint');
const Counter = require('../models/Counter');
const Issue = require('../models/Issue');
const Purchase = require('../models/Purchase');
const Scrap = require('../models/Scrap');
const { COMPLAINT_STATUSES, ROLES } = require('../constants');
const { AppError, asyncHandler } = require('../utils/errors');
const { validateObject, queryString } = require('../utils/validate');
const { nextSequence, formatComplaintId } = require('../utils/counters');
const { requireRole } = require('../middleware/auth');
const { buildComplaintLinks } = require('../services/linksService');

const ACTIVE = { isActive: { $ne: false } };

const bodySchema = {
    complaintDate: { type: 'date', required: true },
    description: { type: 'string', required: true, maxLength: 5000 },
    complainant: { type: 'string', required: true, maxLength: 200 },
    station: { type: 'string', maxLength: 200, default: '' },
    location: { type: 'string', maxLength: 300, default: '' },
    remarks: { type: 'string', maxLength: 2000, default: '' }
};

const updateSchema = {
    ...bodySchema,
    status: { type: 'enum', values: COMPLAINT_STATUSES }
};

const linkedToComplaint = (complaintId) => ({
    $or: [
        { sourceDocType: 'COMPLAINT', sourceReference: complaintId },
        { 'items.sourceDocType': 'COMPLAINT', 'items.sourceReference': complaintId }
    ]
});

// Get all complaints (optionally filter by status)
router.get('/', asyncHandler(async (req, res) => {
    const filter = { ...ACTIVE };
    const status = queryString(req, 'status');
    if (status !== undefined) {
        if (!COMPLAINT_STATUSES.includes(status)) {
            throw new AppError(`Invalid status. Allowed: ${COMPLAINT_STATUSES.join(', ')}`, 400);
        }
        filter.status = status;
    }
    const complaints = await Complaint.find(filter).sort({ createdAt: -1 }).lean();
    res.json(complaints);
}));

// Get only Open complaints (for dropdowns in register forms)
router.get('/open', asyncHandler(async (req, res) => {
    const complaints = await Complaint.find({ ...ACTIVE, status: 'Open' })
        .select('id complaintDate complainant description station location')
        .sort({ createdAt: -1 })
        .lean();
    res.json(complaints);
}));

// Get linked register entries for a complaint
router.get('/:id/links', asyncHandler(async (req, res) => {
    // Express has already URL-decoded req.params.id.
    const complaintId = req.params.id;
    const complaint = await Complaint.findOne({ id: complaintId, ...ACTIVE }).select('id').lean();
    if (!complaint) throw new AppError('Complaint not found', 404);

    const [issues, purchases, scraps] = await Promise.all([
        Issue.find({ ...ACTIVE, sourceDocType: 'COMPLAINT', sourceReference: complaintId }).lean(),
        Purchase.find({ ...ACTIVE, ...linkedToComplaint(complaintId) }).lean(),
        Scrap.find({ ...ACTIVE, ...linkedToComplaint(complaintId) }).lean()
    ]);

    res.json(buildComplaintLinks(complaintId, { issues, purchases, scraps }));
}));

// Get single complaint by its business ID
router.get('/:id', asyncHandler(async (req, res) => {
    const complaint = await Complaint.findOne({ id: req.params.id, ...ACTIVE }).lean();
    if (!complaint) throw new AppError('Complaint not found', 404);
    res.json(complaint);
}));

// Create complaint
router.post('/', asyncHandler(async (req, res) => {
    const data = validateObject(req.body, bodySchema);
    const now = new Date();
    const seq = await nextSequence(Counter, 'complaint');

    const complaint = new Complaint({
        ...data,
        id: formatComplaintId(seq, now),
        status: 'Open',
        createdBy: req.user.name,
        createdAt: now,
        modifiedBy: req.user.name,
        modifiedAt: now
    });

    await complaint.save();
    res.status(201).json(complaint);
}));

// Update complaint
router.put('/:id', asyncHandler(async (req, res) => {
    const complaint = await Complaint.findOne({ id: req.params.id, ...ACTIVE });
    if (!complaint) throw new AppError('Complaint not found', 404);

    const data = validateObject(req.body, updateSchema);
    Object.assign(complaint, data, { modifiedBy: req.user.name, modifiedAt: new Date() });

    await complaint.save();
    res.json(complaint);
}));

// Delete complaint (soft). A complaint with register entries pointing at it
// is part of the audit trail and cannot be removed.
router.delete('/:id', requireRole(ROLES.ADMIN), asyncHandler(async (req, res) => {
    const complaint = await Complaint.findOne({ id: req.params.id, ...ACTIVE });
    if (!complaint) throw new AppError('Complaint not found', 404);

    const [issues, purchases, scraps] = await Promise.all([
        Issue.countDocuments({ ...ACTIVE, sourceDocType: 'COMPLAINT', sourceReference: complaint.id }),
        Purchase.countDocuments({ ...ACTIVE, ...linkedToComplaint(complaint.id) }),
        Scrap.countDocuments({ ...ACTIVE, ...linkedToComplaint(complaint.id) })
    ]);
    if (issues + purchases + scraps > 0) {
        throw new AppError(
            `Complaint ${complaint.id} has linked register entries ` +
            `(${issues} issue(s), ${purchases} purchase(s), ${scraps} scrap(s)) and cannot be deleted. ` +
            'Mark it Completed instead.',
            409
        );
    }

    complaint.isActive = false;
    complaint.deletedAt = new Date();
    complaint.deletedBy = req.user.name;
    complaint.modifiedBy = req.user.name;
    complaint.modifiedAt = new Date();
    await complaint.save();

    res.json({ message: 'Complaint deleted' });
}));

// Restore a soft-deleted complaint
router.post('/:id/restore', requireRole(ROLES.ADMIN), asyncHandler(async (req, res) => {
    const complaint = await Complaint.findOne({ id: req.params.id, isActive: false });
    if (!complaint) throw new AppError('Deleted complaint not found', 404);

    complaint.isActive = true;
    complaint.deletedAt = undefined;
    complaint.deletedBy = undefined;
    complaint.modifiedBy = req.user.name;
    complaint.modifiedAt = new Date();
    await complaint.save();

    res.json(complaint);
}));

module.exports = router;
