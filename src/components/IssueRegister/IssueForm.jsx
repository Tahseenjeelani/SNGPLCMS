// src/components/IssueRegister/IssueForm.jsx
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaSave, FaTimes, FaInfoCircle, FaSync } from 'react-icons/fa';
import { TRADE_SECTIONS, SOURCE_DOC_TYPES, STATIONS, getSourceDocConfig } from '../../data/preDefinedLists';
import { api } from '../../services/api';
import { useApiResource } from '../../hooks/useApiResource';
import { todayInputDate, toInputDate } from '../../utils/format';
import { issuedQuantityOf } from '../../utils/registerFields';
import { stockKey } from '../../utils/stockKey';

const emptyForm = () => ({
    issueDate: todayInputDate(),
    tradeSection: TRADE_SECTIONS[0].value,
    itemKey: '',
    itemName: '',
    unit: 'Pieces',
    issuedQuantity: 1,
    returnQuantity: 0,
    vehicleNo: '',
    description: '',
    issuedTo: '',
    issuedBy: 'Store Keeper',
    station: STATIONS[0] || 'Wah Terminal',
    location: '',
    sourceDocType: 'COMPLAINT',
    sourceReference: '',
    remarks: ''
});

const IssueForm = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const isEdit = !!id;

    const [formData, setFormData] = useState(emptyForm);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    // The item list is the Stock Register itself, so the balance shown here is
    // exactly the balance the API will check against.
    const {
        data: stockData,
        loading: stockLoading,
        error: stockError,
        reload: reloadStock
    } = useApiResource(() => api.getStock(), []);
    const {
        data: complaintsData,
        error: complaintsError,
        reload: reloadComplaints
    } = useApiResource(() => api.getOpenComplaints(), []);
    const {
        data: issue,
        loading: issueLoading,
        error: issueError
    } = useApiResource(() => (isEdit ? api.getIssue(id) : Promise.resolve(null)), [id]);

    const stockRows = useMemo(() => stockData || [], [stockData]);
    const openComplaints = useMemo(() => complaintsData || [], [complaintsData]);

    useEffect(() => {
        if (!issue) return;
        setFormData({
            issueDate: toInputDate(issue.issueDate),
            tradeSection: issue.tradeSection || TRADE_SECTIONS[0].value,
            // Always the register's own key, so entries saved with the old
            // "TRADE_name" id still select the right row.
            itemKey: stockKey(issue.tradeSection, issue.itemName, issue.unit),
            itemName: issue.itemName || '',
            unit: issue.unit || 'Pieces',
            issuedQuantity: issuedQuantityOf(issue),
            returnQuantity: Number(issue.returnQuantity) || 0,
            vehicleNo: issue.vehicleNo || '',
            description: issue.description || '',
            issuedTo: issue.issuedTo || '',
            issuedBy: issue.issuedBy || 'Store Keeper',
            station: issue.station || STATIONS[0],
            location: issue.location || '',
            sourceDocType: issue.sourceDocType || 'ROUTINE_WORK',
            sourceReference: issue.sourceReference || '',
            remarks: issue.remarks || ''
        });
    }, [issue]);

    const itemOptions = useMemo(() => {
        const rows = stockRows.filter(row => row.tradeSection === formData.tradeSection);
        if (formData.itemKey && !rows.some(row => row.key === formData.itemKey)) {
            // The stored entry names an item that is not in the register.
            return [{
                key: formData.itemKey,
                itemName: formData.itemName,
                unit: formData.unit,
                currentBalance: 0,
                missing: true
            }, ...rows];
        }
        return rows;
    }, [stockRows, formData.tradeSection, formData.itemKey, formData.itemName, formData.unit]);

    const selectedRow = useMemo(
        () => itemOptions.find(row => row.key === formData.itemKey) || null,
        [itemOptions, formData.itemKey]
    );

    // What the API will allow: the register balance, plus this entry's own
    // issued quantity when editing (the API excludes the entry being edited).
    const available = useMemo(() => {
        if (!selectedRow) return 0;
        let balance = selectedRow.currentBalance;
        if (isEdit && issue && stockKey(issue.tradeSection, issue.itemName, issue.unit) === selectedRow.key) {
            balance += issuedQuantityOf(issue);
        }
        return balance;
    }, [selectedRow, isEdit, issue]);

    // Keep a reference to a complaint that is no longer Open selectable while
    // editing; the API allows an existing link to be kept.
    const complaintOptions = useMemo(() => {
        if (
            formData.sourceDocType !== 'COMPLAINT' ||
            !formData.sourceReference ||
            openComplaints.some(c => c.id === formData.sourceReference)
        ) {
            return openComplaints;
        }
        return [{ id: formData.sourceReference, complainant: 'no longer open', description: '' }, ...openComplaints];
    }, [openComplaints, formData.sourceDocType, formData.sourceReference]);

    const sourceConfig = getSourceDocConfig(formData.sourceDocType);

    const handleChange = (e) => {
        const { name, value } = e.target;

        if (name === 'tradeSection') {
            setFormData(prev => ({
                ...prev,
                tradeSection: value,
                itemKey: '',
                itemName: '',
                unit: 'Pieces'
            }));
            return;
        }

        if (name === 'itemKey') {
            const row = itemOptions.find(item => item.key === value);
            setFormData(prev => ({
                ...prev,
                itemKey: value,
                itemName: row ? row.itemName : '',
                unit: row ? row.unit : prev.unit
            }));
            return;
        }

        if (name === 'sourceDocType') {
            // A reference of one document type is meaningless for another.
            setFormData(prev => ({ ...prev, sourceDocType: value, sourceReference: '' }));
            return;
        }

        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const validate = () => {
        if (!formData.itemKey) return 'Please select an item.';

        const issued = Number(formData.issuedQuantity);
        const returned = Number(formData.returnQuantity);
        if (!Number.isFinite(issued) || issued < 0) return 'Issued quantity must be 0 or greater.';
        if (!Number.isFinite(returned) || returned < 0) return 'Return quantity must be 0 or greater.';
        if (issued <= 0 && returned <= 0) {
            return 'Either Issued Quantity or Return Quantity must be greater than 0.';
        }
        if (issued > available) {
            return `Insufficient stock for ${formData.itemName}: ${available} ${formData.unit} available, ` +
                `${issued} ${formData.unit} requested.`;
        }
        if (!formData.issuedTo.trim()) return '"Issued To / Handed To" is required.';
        if (!formData.location.trim()) return 'Location is required.';
        if (sourceConfig.requiresRef && !formData.sourceReference.trim()) {
            return sourceConfig.refIsDropdown
                ? 'Please select an Open Complaint as the source.'
                : `A reference number is required for ${sourceConfig.label}.`;
        }
        return null;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        const validationError = validate();
        if (validationError) {
            setError(validationError);
            return;
        }

        const issued = Number(formData.issuedQuantity) || 0;
        const returned = Number(formData.returnQuantity) || 0;

        const payload = {
            issueDate: formData.issueDate,
            tradeSection: formData.tradeSection,
            itemId: formData.itemKey,
            itemName: formData.itemName.trim(),
            issuedQuantity: issued,
            returnQuantity: returned,
            unit: formData.unit,
            // The API requires the return to be in the issued unit.
            returnUnit: formData.unit,
            vehicleNo: formData.vehicleNo.trim(),
            description: formData.description,
            issuedTo: formData.issuedTo.trim(),
            issuedBy: formData.issuedBy.trim(),
            station: formData.station,
            location: formData.location.trim(),
            sourceDocType: formData.sourceDocType,
            sourceReference: formData.sourceDocType === 'ROUTINE_WORK' ? '' : formData.sourceReference.trim(),
            remarks: formData.remarks
        };

        setSaving(true);
        try {
            if (isEdit) {
                await api.updateIssue(id, payload);
            } else {
                await api.createIssue(payload);
            }
            navigate('/issues');
        } catch (err) {
            setError(err.message || 'Failed to save the issue entry.');
        } finally {
            setSaving(false);
        }
    };

    if (stockLoading || (isEdit && issueLoading)) {
        return <div className="loading">Loading issue form...</div>;
    }

    if (stockError || issueError) {
        return (
            <div className="page-container">
                <div className="alert alert-danger">
                    {stockError || issueError}{' '}
                    {stockError && (
                        <button type="button" className="btn btn-outline btn-sm" onClick={reloadStock} style={{ marginLeft: '12px' }}>
                            <FaSync /> Retry
                        </button>
                    )}
                </div>
                <button type="button" onClick={() => navigate('/issues')} className="btn btn-outline">
                    <FaArrowLeft /> Back to Issue Register
                </button>
            </div>
        );
    }

    return (
        <div className="page-container">
            <div className="page-header">
                <h1 className="page-title">{isEdit ? 'Edit Issue Entry' : 'New Issue Entry'}</h1>
                <div className="page-actions">
                    <button type="button" onClick={() => navigate('/issues')} className="btn btn-outline">
                        <FaTimes /> Cancel
                    </button>
                </div>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}
            {complaintsError && <div className="alert alert-warning">{complaintsError}</div>}

            <form onSubmit={handleSubmit} className="card">
                {/* Basic Header Fields */}
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Issue Date *</label>
                        <input type="date" name="issueDate" value={formData.issueDate}
                            onChange={handleChange} className="form-control" required />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Trade Section *</label>
                        <select name="tradeSection" value={formData.tradeSection}
                            onChange={handleChange} className="form-control" required>
                            {TRADE_SECTIONS.map(s => (
                                <option key={s.value} value={s.value}>{s.label}</option>
                            ))}
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Vehicle No. (Issued/Returned via)</label>
                        <input
                            type="text"
                            name="vehicleNo"
                            value={formData.vehicleNo}
                            onChange={handleChange}
                            className="form-control"
                            placeholder="e.g. LES-1234 or PickUp 02"
                        />
                    </div>
                </div>

                {/* Item & Quantities Section */}
                <div className="items-section" style={{ background: '#f8fafc', borderRadius: '8px', padding: '16px', marginBottom: '16px', border: '1px solid #e2e8f0' }}>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: '600', marginBottom: '12px', color: '#1e293b' }}>
                        Item & Stock Quantities
                    </h3>
                    <div className="form-row">
                        <div className="form-group" style={{ flex: 2 }}>
                            <label className="form-label">Item Name *</label>
                            <select name="itemKey" value={formData.itemKey}
                                onChange={handleChange} className="form-control" required>
                                <option value="">— Select Trade Item —</option>
                                {itemOptions.map(item => (
                                    <option key={item.key} value={item.key}>
                                        {item.itemName} ({item.unit}) — Stock: {item.currentBalance}
                                        {item.missing ? ' — not in register' : ''}
                                    </option>
                                ))}
                            </select>
                            {selectedRow && (
                                <p style={{ marginTop: '6px', fontSize: '0.8rem', color: available > 0 ? '#166534' : '#b45309', fontWeight: '500' }}>
                                    Available to issue: <strong>{available} {selectedRow.unit}</strong>
                                    {selectedRow.missing && ' (this item is not in the Stock Register)'}
                                </p>
                            )}
                            {itemOptions.length === 0 && (
                                <p className="form-error" style={{ marginTop: '6px' }}>
                                    No items in this trade yet. Receive material through Cash Purchase or Manual Stock first.
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="form-row" style={{ marginTop: '12px' }}>
                        <div className="form-group">
                            <label className="form-label" style={{ color: '#dc2626', fontWeight: '600' }}>
                                Issued Quantity (Decreases Stock)
                            </label>
                            <input type="number" name="issuedQuantity" value={formData.issuedQuantity}
                                onChange={handleChange} className="form-control" min="0" step="any" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Issued Unit</label>
                            <input type="text" name="unit" value={formData.unit} className="form-control" disabled />
                        </div>
                        <div className="form-group">
                            <label className="form-label" style={{ color: '#059669', fontWeight: '600' }}>
                                Return Quantity (Increases Stock)
                            </label>
                            <input type="number" name="returnQuantity" value={formData.returnQuantity}
                                onChange={handleChange} className="form-control" min="0" step="any" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Return Unit</label>
                            <input type="text" value={formData.unit} className="form-control" disabled />
                        </div>
                    </div>
                    <p style={{ margin: '8px 0 0', fontSize: '0.8rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <FaInfoCircle /> A return is recorded in the issued unit. To return material in another unit, create a separate entry.
                    </p>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Station *</label>
                        <select
                            name="station"
                            value={formData.station}
                            onChange={handleChange}
                            className="form-control"
                            required
                        >
                            {STATIONS.map(st => (
                                <option key={st} value={st}>{st}</option>
                            ))}
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Location *</label>
                        <input
                            type="text"
                            name="location"
                            value={formData.location}
                            onChange={handleChange}
                            className="form-control"
                            placeholder="e.g. Block C, Compressor Room"
                            required
                        />
                    </div>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Issued To / Handed To *</label>
                        <input type="text" name="issuedTo" value={formData.issuedTo}
                            onChange={handleChange} className="form-control"
                            placeholder="Worker / Person name" required />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Store Keeper / In-Charge</label>
                        <input type="text" name="issuedBy" value={formData.issuedBy}
                            onChange={handleChange} className="form-control"
                            placeholder="Store Keeper name" />
                    </div>
                </div>

                <div className="form-group">
                    <label className="form-label">Description</label>
                    <textarea name="description" value={formData.description}
                        onChange={handleChange} className="form-control" rows="2"
                        placeholder="Optional details about work..." />
                </div>

                {/* Source Document Section */}
                <div className="items-section" style={{ background: '#f8fafc', borderRadius: '8px', padding: '16px', marginBottom: '16px', border: '1px solid #e2e8f0' }}>
                    <h3 style={{ fontSize: '0.95rem', fontWeight: '600', marginBottom: '12px', color: '#1e293b' }}>
                        Source Document <span style={{ color: '#dc2626' }}>*</span>
                    </h3>

                    <div className="form-group">
                        <label className="form-label">Document Type</label>
                        <select
                            name="sourceDocType"
                            value={formData.sourceDocType}
                            onChange={handleChange}
                            className="form-control"
                            style={{ maxWidth: '300px' }}
                        >
                            {SOURCE_DOC_TYPES.map(t => (
                                <option key={t.value} value={t.value}>{t.label}</option>
                            ))}
                        </select>
                    </div>

                    {formData.sourceDocType === 'COMPLAINT' && (
                        <div className="form-group">
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', maxWidth: '400px' }}>
                                <label className="form-label">Select Open Complaint *</label>
                                <button type="button" className="btn btn-outline btn-sm" onClick={reloadComplaints} title="Reload open complaints">
                                    <FaSync /> Refresh
                                </button>
                            </div>
                            <select
                                name="sourceReference"
                                value={formData.sourceReference}
                                onChange={handleChange}
                                className="form-control"
                                style={{ maxWidth: '400px' }}
                                required
                            >
                                <option value="">— Select a Complaint —</option>
                                {complaintOptions.length === 0 ? (
                                    <option value="" disabled>No Open complaints available</option>
                                ) : (
                                    complaintOptions.map(c => (
                                        <option key={c.id} value={c.id}>
                                            {c.id} — {c.complainant} ({c.description?.slice(0, 50)}{c.description?.length > 50 ? '…' : ''})
                                        </option>
                                    ))
                                )}
                            </select>
                        </div>
                    )}

                    {formData.sourceDocType !== 'COMPLAINT' && formData.sourceDocType !== 'ROUTINE_WORK' && (
                        <div className="form-group">
                            <label className="form-label">{sourceConfig.label} Reference Number *</label>
                            <input
                                type="text"
                                name="sourceReference"
                                value={formData.sourceReference}
                                onChange={handleChange}
                                className="form-control"
                                placeholder={`Enter ${sourceConfig.label} reference number...`}
                                required
                                style={{ maxWidth: '400px' }}
                            />
                        </div>
                    )}

                    {formData.sourceDocType === 'ROUTINE_WORK' && (
                        <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <FaInfoCircle />
                            Routine Work does not require a reference document.
                        </p>
                    )}
                </div>

                <div className="form-group">
                    <label className="form-label">Remarks</label>
                    <textarea name="remarks" value={formData.remarks}
                        onChange={handleChange} className="form-control" rows="2"
                        placeholder="Optional remarks..." />
                </div>

                <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={saving}>
                        <FaSave /> {saving ? 'Saving...' : (isEdit ? 'Update Issue' : 'Create Issue Entry')}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default IssueForm;
