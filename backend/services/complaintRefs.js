// backend/services/complaintRefs.js
const Complaint = require('../models/Complaint');
const { AppError } = require('../utils/errors');

// Register entries may only point at complaints that exist and are still
// Open. Accepts one or many references and reports the first bad one.
async function assertComplaintReferences(references) {
    const refs = [...new Set((references || []).filter(Boolean))];
    if (refs.length === 0) return;

    const complaints = await Complaint
        .find({ id: { $in: refs }, isActive: { $ne: false } })
        .select('id status')
        .lean();
    const byId = new Map(complaints.map(complaint => [complaint.id, complaint]));

    for (const ref of refs) {
        const complaint = byId.get(ref);
        if (!complaint) throw new AppError(`Complaint '${ref}' does not exist.`, 400);
        if (complaint.status !== 'Open') {
            throw new AppError(`Complaint '${ref}' is not Open. Only Open complaints can be referenced.`, 400);
        }
    }
}

module.exports = { assertComplaintReferences };
