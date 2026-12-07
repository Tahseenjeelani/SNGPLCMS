'use strict';
// tests/helpers/memoryModels.js
// A tiny in-memory stand-in for the Mongoose models the routes use. It exists
// so the HTTP layer can be tested without a MongoDB server. It implements
// only the operations this codebase calls and throws on anything else, so a
// test can never pass by silently skipping a query.

function isObject(value) {
    return value !== null && typeof value === 'object';
}

// All values found at a dotted path. Arrays are traversed, which gives
// MongoDB-like semantics for queries such as { 'items.sourceDocType': 'X' }.
function getValues(doc, path) {
    let current = [doc];
    for (const part of path.split('.')) {
        const next = [];
        for (const item of current) {
            if (item === undefined || item === null) continue;
            if (Array.isArray(item)) {
                for (const element of item) {
                    if (isObject(element) && part in element) next.push(element[part]);
                }
            } else if (isObject(item) && part in item) {
                next.push(item[part]);
            }
        }
        current = next;
    }
    return current;
}

function valueEquals(a, b) {
    if (a instanceof Date || b instanceof Date) {
        return new Date(a).getTime() === new Date(b).getTime();
    }
    if (Array.isArray(a) && !Array.isArray(b)) return a.some(item => valueEquals(item, b));
    return a === b;
}

function matchCondition(values, condition) {
    const isOperatorObject = isObject(condition) && !(condition instanceof Date) && !Array.isArray(condition) &&
        Object.keys(condition).length > 0 && Object.keys(condition).every(key => key.startsWith('$'));

    if (!isOperatorObject) {
        return values.some(value => valueEquals(value, condition));
    }

    return Object.entries(condition).every(([op, operand]) => {
        switch (op) {
            case '$ne': return values.every(value => !valueEquals(value, operand));
            case '$in': return values.some(value => operand.some(item => valueEquals(value, item)));
            case '$nin': return values.every(value => !operand.some(item => valueEquals(value, item)));
            case '$gt': return values.some(value => value > operand);
            case '$gte': return values.some(value => value >= operand);
            case '$lt': return values.some(value => value < operand);
            case '$lte': return values.some(value => value <= operand);
            case '$exists': return operand ? values.length > 0 : values.length === 0;
            case '$elemMatch':
                return values.some(value => Array.isArray(value) && value.some(element => matches(element, operand)));
            default:
                throw new Error(`memoryModels: unsupported operator ${op}`);
        }
    });
}

function matches(doc, filter = {}) {
    return Object.entries(filter).every(([key, condition]) => {
        if (key === '$or') return condition.some(sub => matches(doc, sub));
        if (key === '$and') return condition.every(sub => matches(doc, sub));
        if (key === '$nor') return !condition.some(sub => matches(doc, sub));
        if (key.startsWith('$')) throw new Error(`memoryModels: unsupported top-level operator ${key}`);
        return matchCondition(getValues(doc, key), condition);
    });
}

function compareValues(a, b) {
    const aMissing = a === undefined || a === null;
    const bMissing = b === undefined || b === null;
    if (aMissing && bMissing) return 0;
    if (aMissing) return -1;
    if (bMissing) return 1;
    if (a instanceof Date || b instanceof Date) return new Date(a).getTime() - new Date(b).getTime();
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b));
}

function applySort(docs, spec) {
    if (!spec) return docs;
    const entries = Object.entries(spec);
    return docs.slice().sort((x, y) => {
        for (const [path, direction] of entries) {
            const cmp = compareValues(getValues(x, path)[0], getValues(y, path)[0]);
            if (cmp !== 0) return direction < 0 ? -cmp : cmp;
        }
        return 0;
    });
}

function applySelect(doc, select) {
    if (!select) return { ...doc };
    const fields = select.split(/\s+/).filter(Boolean);
    const include = fields.filter(field => !field.startsWith('-') && !field.startsWith('+'));
    const exclude = fields.filter(field => field.startsWith('-')).map(field => field.slice(1));

    const out = { ...doc };
    if (include.length > 0) {
        for (const key of Object.keys(out)) {
            if (key !== '_id' && !include.includes(key)) delete out[key];
        }
    }
    for (const field of exclude) delete out[field];
    return out;
}

function applyUpdate(doc, update) {
    for (const [key, value] of Object.entries(update)) {
        if (key === '$set') {
            Object.assign(doc, value);
        } else if (key === '$inc') {
            for (const [field, delta] of Object.entries(value)) doc[field] = (Number(doc[field]) || 0) + delta;
        } else if (key === '$max') {
            for (const [field, max] of Object.entries(value)) {
                if (doc[field] === undefined || max > doc[field]) doc[field] = max;
            }
        } else if (key === '$unset') {
            for (const field of Object.keys(value)) delete doc[field];
        } else if (!key.startsWith('$')) {
            doc[key] = value;
        } else {
            throw new Error(`memoryModels: unsupported update operator ${key}`);
        }
    }
}

function formatDateInZone(value, timezone) {
    const match = /^([+-])(\d{2}):(\d{2})$/.exec(timezone || '+00:00');
    if (!match) throw new Error(`memoryModels: unsupported timezone ${timezone}`);
    const sign = match[1] === '-' ? -1 : 1;
    const offsetMs = sign * (Number(match[2]) * 60 + Number(match[3])) * 60 * 1000;
    return new Date(new Date(value).getTime() + offsetMs).toISOString().slice(0, 10);
}

function evalExpression(expr, doc) {
    if (typeof expr === 'number') return expr;
    if (typeof expr === 'string') {
        if (!expr.startsWith('$')) return expr;
        const [value] = getValues(doc, expr.slice(1));
        return value === undefined ? null : value;
    }
    if (isObject(expr)) {
        const [op] = Object.keys(expr);
        const args = expr[op];
        switch (op) {
            case '$ifNull': {
                for (const arg of args) {
                    const value = evalExpression(arg, doc);
                    if (value !== undefined && value !== null) return value;
                }
                return null;
            }
            case '$dateToString':
                return formatDateInZone(evalExpression(args.date, doc), args.timezone);
            default:
                throw new Error(`memoryModels: unsupported aggregation expression ${op}`);
        }
    }
    throw new Error('memoryModels: unsupported aggregation expression');
}

function aggregate(docs, pipeline) {
    let rows = docs.slice();
    for (const stage of pipeline) {
        const [op] = Object.keys(stage);
        if (op === '$match') {
            rows = rows.filter(doc => matches(doc, stage.$match));
        } else if (op === '$unwind') {
            const path = stage.$unwind.replace(/^\$/, '');
            rows = rows.flatMap(doc => {
                const value = getValues(doc, path)[0];
                if (!Array.isArray(value)) return [doc];
                return value.map(element => ({ ...doc, [path]: element }));
            });
        } else if (op === '$group') {
            const groups = new Map();
            for (const doc of rows) {
                const id = evalExpression(stage.$group._id, doc);
                const key = String(id);
                if (!groups.has(key)) groups.set(key, { _id: id });
                const group = groups.get(key);
                for (const [field, accumulator] of Object.entries(stage.$group)) {
                    if (field === '_id') continue;
                    const [accOp] = Object.keys(accumulator);
                    if (accOp !== '$sum') throw new Error(`memoryModels: unsupported accumulator ${accOp}`);
                    group[field] = (group[field] || 0) + (Number(evalExpression(accumulator.$sum, doc)) || 0);
                }
            }
            rows = [...groups.values()];
        } else if (op === '$sort') {
            rows = applySort(rows, stage.$sort);
        } else {
            throw new Error(`memoryModels: unsupported aggregation stage ${op}`);
        }
    }
    return rows;
}

class MemoryDoc {
    constructor(model, obj) {
        Object.assign(this, obj);
        Object.defineProperty(this, '_model', { value: model, enumerable: false });
    }

    async save() {
        return this._model._save(this);
    }

    toObject() {
        return { ...this };
    }

    toJSON() {
        return this.toObject();
    }
}

class Query {
    constructor(model, filter, { single = false } = {}) {
        this.model = model;
        this.filter = filter || {};
        this.single = single;
        this._lean = false;
    }

    sort(spec) { this._sort = spec; return this; }
    select(spec) { this._select = spec; return this; }
    limit(n) { this._limit = n; return this; }
    lean() { this._lean = true; return this; }

    async exec() {
        let result = this.model.docs.filter(doc => matches(doc, this.filter));
        result = applySort(result, this._sort);
        if (this._limit !== undefined) result = result.slice(0, this._limit);

        const revealed = new Set(
            (this._select || '').split(/\s+/).filter(f => f.startsWith('+')).map(f => f.slice(1))
        );
        const hide = this.model.hidden.filter(field => !revealed.has(field));

        const project = (doc) => {
            if (!this._lean) return doc;
            const out = applySelect(doc, this._select);
            for (const field of hide) delete out[field];
            return out;
        };

        if (this.single) {
            const doc = result[0];
            return doc ? project(doc) : null;
        }
        return result.map(project);
    }

    then(onFulfilled, onRejected) {
        return this.exec().then(onFulfilled, onRejected);
    }

    catch(onRejected) {
        return this.exec().catch(onRejected);
    }
}

/**
 * @param {string} name
 * @param {object} [options]
 * @param {string[]} [options.unique]  fields with a unique index
 * @param {string[]} [options.hidden]  fields excluded unless selected with +field
 */
function createModel(name, { unique = [], hidden = [] } = {}) {
    const docs = [];
    let nextId = 1;

    const model = function (obj = {}) {
        return new MemoryDoc(model, { ...obj });
    };
    model.modelName = name;
    model.docs = docs;
    model.hidden = hidden;
    model.reset = () => { docs.length = 0; nextId = 1; };

    model._save = async (doc) => {
        if (doc._id === undefined) doc._id = String(nextId++);
        for (const field of unique) {
            const clash = docs.find(other => other !== doc && other[field] === doc[field]);
            if (clash) {
                const err = new Error(`E11000 duplicate key error collection: ${name} index: ${field}`);
                err.code = 11000;
                err.keyPattern = { [field]: 1 };
                throw err;
            }
        }
        if (!docs.includes(doc)) docs.push(doc);
        return doc;
    };

    model.find = (filter = {}) => new Query(model, filter);
    model.findOne = (filter = {}) => new Query(model, filter, { single: true });
    model.findById = (id) => new Query(model, { _id: id }, { single: true });

    model.findByIdAndUpdate = async (id, update, options = {}) => {
        let doc = docs.find(item => item._id === id);
        if (!doc) {
            if (!options.upsert) return null;
            doc = new MemoryDoc(model, { _id: id });
            applyUpdate(doc, update);
            docs.push(doc);
            return options.new === false ? null : doc;
        }
        applyUpdate(doc, update);
        return options.new === false ? null : doc;
    };

    model.findOneAndUpdate = async (filter, update, options = {}) => {
        const doc = docs.find(item => matches(item, filter));
        if (!doc) {
            if (!options.upsert) return null;
            const created = new MemoryDoc(model, {});
            applyUpdate(created, update);
            docs.push(created);
            return options.new === false ? null : created;
        }
        applyUpdate(doc, update);
        return options.new === false ? null : doc;
    };

    model.countDocuments = async (filter = {}) => docs.filter(doc => matches(doc, filter)).length;

    model.updateOne = async (filter, update) => {
        const doc = docs.find(item => matches(item, filter));
        if (!doc) return { matchedCount: 0, modifiedCount: 0 };
        applyUpdate(doc, update);
        return { matchedCount: 1, modifiedCount: 1 };
    };

    model.insertMany = async (items) => {
        const saved = [];
        for (const item of items) saved.push(await model._save(new MemoryDoc(model, { ...item })));
        return saved;
    };

    model.aggregate = async (pipeline) => aggregate(docs, pipeline);

    return model;
}

module.exports = { createModel, matches, getValues };
