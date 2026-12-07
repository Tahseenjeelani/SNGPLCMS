// backend/utils/sourceDocs.js
// Items inside a Purchase or Scrap carry their own source document. Records
// created before per-item sources existed only have one on the parent, so the
// parent's values are inherited when — and only when — the item has none.
const { AppError } = require('./errors');

function hasValue(value) {
    return value !== undefined && value !== null && value !== '';
}

function resolveItemSource(item, parent) {
    const parentDoc = parent || {};
    if (hasValue(item.sourceDocType)) {
        return {
            sourceDocType: item.sourceDocType,
            sourceReference: item.sourceReference || ''
        };
    }
    return {
        sourceDocType: parentDoc.sourceDocType || '',
        sourceReference: item.sourceReference || parentDoc.sourceReference || ''
    };
}

// ROUTINE_WORK never carries a reference; every other source document must.
function normalizeSourceReference(sourceDocType, sourceReference) {
    if (sourceDocType === 'ROUTINE_WORK') return '';
    const reference = String(sourceReference || '').trim();
    if (!reference) {
        throw new AppError(`A reference number is required for ${sourceDocType}.`, 400);
    }
    return reference;
}

module.exports = { resolveItemSource, hasValue, normalizeSourceReference };
