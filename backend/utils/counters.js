// backend/utils/counters.js
// Document numbers come from a per-register counter. The increment is a
// single atomic findOneAndUpdate so two concurrent requests can never read
// the same sequence value.
const { AppError } = require('./errors');

async function nextSequence(Counter, name) {
    const counter = await Counter.findByIdAndUpdate(
        name,
        { $inc: { seq: 1 } },
        { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    if (!counter || typeof counter.seq !== 'number') {
        throw new AppError('Could not allocate a document number', 500);
    }
    return counter.seq;
}

function pad(seq, width) {
    return String(seq).padStart(width, '0');
}

// IR-001, CP-001, SR-001, ADJ-001
function formatDocNo(prefix, seq, width = 3) {
    return `${prefix}${pad(seq, width)}`;
}

// 01/07/2026 — sequence, month and year of creation.
function formatComplaintId(seq, date) {
    const month = pad(date.getMonth() + 1, 2);
    const year = date.getFullYear();
    return `${pad(seq, 2)}/${month}/${year}`;
}

// Money is stored rounded to two decimals so client-side float maths cannot
// drift the stored totals.
function roundMoney(value) {
    return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

module.exports = { nextSequence, formatDocNo, formatComplaintId, roundMoney };
