// backend/utils/validate.js
// Small declarative validator shared by every route. It returns a cleaned
// object containing only the fields described by the schema, which also
// prevents mass-assignment of fields such as _id, createdBy or isActive.
const { AppError } = require('./errors');

const MAX_SAFE_QUANTITY = 1e9;
const MAX_SAFE_AMOUNT = 1e12;

function fail(field, message) {
    throw new AppError(`${field} ${message}`, 400);
}

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date);
}

function isEmpty(value) {
    return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
}

const validators = {
    string(value, field, rule) {
        if (typeof value !== 'string') fail(field, 'must be a string');
        const cleaned = rule.trim === false ? value : value.trim();
        if (rule.required && cleaned === '') fail(field, 'is required');
        if (rule.minLength && cleaned.length < rule.minLength) {
            fail(field, `must be at least ${rule.minLength} characters`);
        }
        if (rule.maxLength && cleaned.length > rule.maxLength) {
            fail(field, `must be at most ${rule.maxLength} characters`);
        }
        if (rule.pattern && cleaned !== '' && !rule.pattern.test(cleaned)) {
            fail(field, rule.patternMessage || 'has an invalid format');
        }
        return cleaned;
    },

    number(value, field, rule) {
        const num = (typeof value === 'string' && value.trim() !== '') ? Number(value) : value;
        if (typeof num !== 'number' || !Number.isFinite(num)) fail(field, 'must be a number');
        if (rule.integer && !Number.isInteger(num)) fail(field, 'must be a whole number');
        if (rule.positive && num <= 0) fail(field, 'must be greater than 0');
        if (rule.min !== undefined && num < rule.min) fail(field, `must be at least ${rule.min}`);
        if (rule.max !== undefined && num > rule.max) fail(field, `must be at most ${rule.max}`);
        return num;
    },

    date(value, field, rule) {
        const date = parseDate(value);
        if (!date) fail(field, 'must be a valid date');
        return date;
    },

    enum(value, field, rule) {
        if (typeof value !== 'string' || !rule.values.includes(value)) {
            fail(field, `must be one of: ${rule.values.join(', ')}`);
        }
        return value;
    },

    boolean(value, field) {
        if (typeof value === 'boolean') return value;
        if (value === 'true' || value === 'false') return value === 'true';
        fail(field, 'must be true or false');
        return false;
    },

    array(value, field, rule) {
        if (!Array.isArray(value)) fail(field, 'must be an array');
        if (rule.minLength && value.length < rule.minLength) {
            fail(field, `must contain at least ${rule.minLength} item(s)`);
        }
        if (rule.maxLength && value.length > rule.maxLength) {
            fail(field, `must contain at most ${rule.maxLength} item(s)`);
        }
        return value.map((item, index) => {
            if (!isPlainObject(item)) fail(`${field}[${index}]`, 'must be an object');
            return validateObject(item, rule.itemSchema, `${field}[${index}].`);
        });
    }
};

// Accepts Date instances, ISO strings and YYYY-MM-DD strings. Calendar dates
// are checked for round-trip validity so 2026-02-31 is rejected rather than
// silently rolling over to March.
function parseDate(value) {
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    if (typeof value !== 'string' && typeof value !== 'number') return null;

    if (typeof value === 'string') {
        const calendar = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
        if (calendar) {
            const [, y, m, d] = calendar.map(Number);
            const date = new Date(Date.UTC(y, m - 1, d));
            const valid = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
            return valid ? date : null;
        }
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Validate `input` against `schema` and return a new object with only the
 * declared fields. A field that is absent (undefined / null / blank string)
 * is filled from `rule.default` when given, otherwise left undefined.
 */
function validateObject(input, schema, prefix = '') {
    if (!isPlainObject(input)) throw new AppError('Request body must be a JSON object', 400);

    const result = {};
    for (const [field, rule] of Object.entries(schema)) {
        const label = `${prefix}${field}`;
        const value = input[field];

        if (isEmpty(value)) {
            if (rule.required) fail(label, 'is required');
            if (rule.default !== undefined) {
                result[field] = typeof rule.default === 'function' ? rule.default() : rule.default;
            }
            continue;
        }

        const validator = validators[rule.type];
        if (!validator) throw new Error(`No validator for type "${rule.type}" (field ${label})`);
        result[field] = validator(value, label, rule);
    }
    return result;
}

/**
 * Read a query-string parameter as a single string. Anything else (arrays or
 * objects such as ?status[$ne]=Open, which Express's extended parser turns
 * into Mongo operators) is rejected.
 */
function queryString(req, name) {
    const value = req.query[name];
    if (value === undefined || value === '') return undefined;
    if (typeof value !== 'string') {
        throw new AppError(`Query parameter '${name}' must be a single string value`, 400);
    }
    return value;
}

function queryInteger(req, name, { min, max } = {}) {
    const raw = queryString(req, name);
    if (raw === undefined) return undefined;
    if (!/^-?\d+$/.test(raw)) throw new AppError(`Query parameter '${name}' must be an integer`, 400);
    const value = Number(raw);
    if (min !== undefined && value < min) throw new AppError(`Query parameter '${name}' must be >= ${min}`, 400);
    if (max !== undefined && value > max) throw new AppError(`Query parameter '${name}' must be <= ${max}`, 400);
    return value;
}

module.exports = {
    validateObject,
    queryString,
    queryInteger,
    parseDate,
    isPlainObject,
    MAX_SAFE_QUANTITY,
    MAX_SAFE_AMOUNT
};
