// backend/constants.js
// Single source of truth for the enumerations used by the Mongoose schemas,
// the request validators and the aggregation services.

const TRADE_SECTIONS = ['MASONRY', 'PLUMBING', 'CARPENTRY', 'PAINTING'];

const UNITS = ['Bags', 'Kg', 'Pieces', 'Liters', 'Meters', 'Cft', 'Tins', 'Rolls'];

const SOURCE_DOC_TYPES = ['COMPLAINT', 'APPROVAL', 'HSE_ANOMALY', 'EMAIL', 'ROUTINE_WORK'];

// Every source document except routine work must carry a reference number.
const SOURCE_DOC_TYPES_REQUIRING_REF = SOURCE_DOC_TYPES.filter(type => type !== 'ROUTINE_WORK');

const COMPLAINT_STATUSES = ['Open', 'Completed'];

// Manual stock additions (Material Receipt / Store Addition, or a direct cash purchase).
const ADJUSTMENT_DOC_TYPES = ['MR_DA', 'CASH_PURCHASE'];

const USER_ROLES = ['admin', 'staff'];

const ROLES = {
    ADMIN: 'admin',
    STAFF: 'staff'
};

module.exports = {
    TRADE_SECTIONS,
    UNITS,
    SOURCE_DOC_TYPES,
    SOURCE_DOC_TYPES_REQUIRING_REF,
    COMPLAINT_STATUSES,
    ADJUSTMENT_DOC_TYPES,
    USER_ROLES,
    ROLES
};
