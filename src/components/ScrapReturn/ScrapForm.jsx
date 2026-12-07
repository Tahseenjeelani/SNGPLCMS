// src/components/ScrapReturn/ScrapForm.jsx
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaPlus, FaTrash, FaSave, FaTimes, FaEdit, FaSync } from 'react-icons/fa';
import { TRADE_SECTIONS, UNITS, SOURCE_DOC_TYPES, getSourceDocConfig } from '../../data/preDefinedLists';
import { api } from '../../services/api';
import { useApiResource } from '../../hooks/useApiResource';
import { todayInputDate, toInputDate } from '../../utils/format';
import { resolveItemSource } from '../../utils/registerFields';

const emptyItem = (tradeSection) => ({
    tradeSection,
    selectedStockKey: '',
    itemName: '',
    quantity: 1,
    unit: 'Pieces',
    sourceDocType: 'COMPLAINT',
    sourceReference: '',
    description: ''
});

const ScrapForm = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const isEdit = !!id;

    const [formData, setFormData] = useState({
        date: todayInputDate(),
        location: '',
        returnedBy: '',
        sourceOfShifting: '',
        receivedBy: 'Store Keeper',
        remarks: ''
    });
    const [items, setItems] = useState([]);
    const [newItem, setNewItem] = useState(() => emptyItem(TRADE_SECTIONS[0].value));
    const [editingIndex, setEditingIndex] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const {
        data: stockData,
        error: stockError,
        reload: reloadStock
    } = useApiResource(() => api.getStock(), []);
    const {
        data: complaintsData,
        error: complaintsError,
        reload: reloadComplaints
    } = useApiResource(() => api.getOpenComplaints(), []);
    const {
        data: scrap,
        loading: scrapLoading,
        error: scrapError
    } = useApiResource(() => (isEdit ? api.getScrap(id) : Promise.resolve(null)), [id]);

    const stockRows = useMemo(() => stockData || [], [stockData]);
    const openComplaints = useMemo(() => complaintsData || [], [complaintsData]);

    useEffect(() => {
        if (!scrap) return;
        setFormData({
            date: toInputDate(scrap.date),
            location: scrap.location || '',
            returnedBy: scrap.returnedBy || '',
            sourceOfShifting: scrap.sourceOfShifting || '',
            receivedBy: scrap.receivedBy || 'Store Keeper',
            remarks: scrap.remarks || ''
        });

        const storedItems = Array.isArray(scrap.items) && scrap.items.length > 0 ? scrap.items : [scrap];
        setItems(storedItems.map(item => {
            const source = resolveItemSource(item, scrap);
            return {
                tradeSection: item.tradeSection || scrap.tradeSection || TRADE_SECTIONS[0].value,
                itemName: item.itemName || '',
                quantity: Number(item.quantity) || 0,
                unit: item.unit || scrap.unit || 'Pieces',
                // Matches the API default for lines saved without a source type.
                sourceDocType: source.sourceDocType || 'ROUTINE_WORK',
                sourceReference: source.sourceReference,
                description: item.description || ''
            };
        }));
    }, [scrap]);

    const tradeStockItems = useMemo(
        () => stockRows.filter(row => row.tradeSection === newItem.tradeSection),
        [stockRows, newItem.tradeSection]
    );

    // A line that already points at a complaint which is no longer Open stays
    // selectable; the API permits keeping an existing link.
    const complaintOptions = useMemo(() => {
        if (
            newItem.sourceDocType !== 'COMPLAINT' ||
            !newItem.sourceReference ||
            openComplaints.some(c => c.id === newItem.sourceReference)
        ) {
            return openComplaints;
        }
        return [{ id: newItem.sourceReference, complainant: 'no longer open', description: '' }, ...openComplaints];
    }, [openComplaints, newItem.sourceDocType, newItem.sourceReference]);

    const itemSourceConfig = getSourceDocConfig(newItem.sourceDocType);

    const handleHeaderChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleNewItemChange = (e) => {
        const { name, value } = e.target;

        if (name === 'sourceDocType') {
            setNewItem(prev => ({ ...prev, sourceDocType: value, sourceReference: '' }));
            return;
        }

        if (name === 'tradeSection') {
            setNewItem(prev => ({
                ...prev,
                tradeSection: value,
                selectedStockKey: '',
                itemName: '',
                unit: 'Pieces'
            }));
            return;
        }

        if (name === 'itemName') {
            // Typing a name detaches the line from the picked register row.
            setNewItem(prev => ({ ...prev, itemName: value, selectedStockKey: '' }));
            return;
        }

        setNewItem(prev => ({ ...prev, [name]: value }));
    };

    const handleStockSelect = (e) => {
        const val = e.target.value;
        if (val === '__NEW__') {
            setNewItem(prev => ({ ...prev, selectedStockKey: '__NEW__', itemName: '' }));
            return;
        }
        const found = stockRows.find(row => row.key === val);
        setNewItem(prev => ({
            ...prev,
            selectedStockKey: val,
            itemName: found ? found.itemName : prev.itemName,
            unit: found ? found.unit : prev.unit
        }));
    };

    const validateLine = () => {
        if (!newItem.itemName.trim()) return 'Item name is required for the scrap line.';
        if (!Number.isFinite(Number(newItem.quantity)) || Number(newItem.quantity) <= 0) {
            return 'Item Quantity must be greater than 0.';
        }
        if (itemSourceConfig.requiresRef && !newItem.sourceReference.trim()) {
            return itemSourceConfig.refIsDropdown
                ? 'Please select a Complaint reference for the item.'
                : `Reference document number is required for ${itemSourceConfig.label}.`;
        }
        return null;
    };

    const handleSaveItem = () => {
        const validationError = validateLine();
        if (validationError) {
            setError(validationError);
            return;
        }
        setError('');

        const line = {
            tradeSection: newItem.tradeSection,
            itemName: newItem.itemName.trim(),
            quantity: Number(newItem.quantity),
            unit: newItem.unit,
            sourceDocType: newItem.sourceDocType,
            sourceReference: newItem.sourceDocType === 'ROUTINE_WORK' ? '' : newItem.sourceReference.trim(),
            description: newItem.description || ''
        };

        setItems(prev => {
            if (editingIndex === null) return [...prev, line];
            return prev.map((item, index) => (index === editingIndex ? line : item));
        });
        setEditingIndex(null);
        setNewItem(emptyItem(newItem.tradeSection));
    };

    const handleEditItem = (index) => {
        setEditingIndex(index);
        setNewItem({ ...items[index], selectedStockKey: '' });
        setError('');
    };

    const handleCancelEdit = () => {
        setEditingIndex(null);
        setNewItem(emptyItem(newItem.tradeSection));
    };

    const handleRemoveItem = (index) => {
        setItems(prev => prev.filter((_, i) => i !== index));
        if (editingIndex === index) {
            handleCancelEdit();
        } else if (editingIndex !== null && index < editingIndex) {
            setEditingIndex(editingIndex - 1);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (!formData.returnedBy.trim()) {
            setError('"Return By" is required.');
            return;
        }
        if (items.length === 0) {
            setError('Please add at least one item.');
            return;
        }

        // Every line is sent; the API derives the single-item mirror fields.
        const payload = {
            date: formData.date,
            location: formData.location.trim(),
            returnedBy: formData.returnedBy.trim(),
            sourceOfShifting: formData.sourceOfShifting.trim(),
            receivedBy: formData.receivedBy.trim(),
            remarks: formData.remarks,
            items: items.map(item => ({
                tradeSection: item.tradeSection,
                itemName: item.itemName,
                quantity: Number(item.quantity),
                unit: item.unit,
                sourceDocType: item.sourceDocType,
                sourceReference: item.sourceReference,
                description: item.description
            }))
        };

        setSaving(true);
        try {
            if (isEdit) {
                await api.updateScrap(id, payload);
            } else {
                await api.createScrap(payload);
            }
            navigate('/scraps');
        } catch (err) {
            setError(err.message || 'Failed to save the scrap return entry.');
        } finally {
            setSaving(false);
        }
    };

    if (isEdit && scrapLoading) {
        return <div className="loading">Loading scrap return...</div>;
    }

    if (scrapError) {
        return (
            <div className="page-container">
                <div className="alert alert-danger">{scrapError}</div>
                <button type="button" onClick={() => navigate('/scraps')} className="btn btn-outline">
                    <FaTimes /> Back to Scrap Returns
                </button>
            </div>
        );
    }

    return (
        <div className="page-container">
            <div className="page-header">
                <h1 className="page-title">{isEdit ? 'Edit Scrap Return Entry' : 'New Scrap Return Entry'}</h1>
                <div className="page-actions">
                    <button type="button" onClick={() => navigate('/scraps')} className="btn btn-outline">
                        <FaTimes /> Cancel
                    </button>
                </div>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}
            {stockError && (
                <div className="alert alert-warning">
                    {stockError}{' '}
                    <button type="button" className="btn btn-outline btn-sm" onClick={reloadStock} style={{ marginLeft: '12px' }}>
                        <FaSync /> Retry
                    </button>
                </div>
            )}
            {complaintsError && <div className="alert alert-warning">{complaintsError}</div>}

            <form onSubmit={handleSubmit}>
                {/* ─── SECTION 1: HEADER INFORMATION ─────────────────────────── */}
                <div className="card" style={{ marginBottom: '24px' }}>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '16px', color: '#1e293b', borderBottom: '2px solid #e2e8f0', paddingBottom: '8px' }}>
                        Section 1: Header Information
                    </h2>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Date *</label>
                            <input type="date" name="date" value={formData.date}
                                onChange={handleHeaderChange} className="form-control" required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Location / Site *</label>
                            <input type="text" name="location" value={formData.location}
                                onChange={handleHeaderChange} className="form-control" placeholder="e.g. Wah Terminal" required />
                        </div>
                    </div>
                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Return By *</label>
                            <input type="text" name="returnedBy" value={formData.returnedBy}
                                onChange={handleHeaderChange} className="form-control" placeholder="Person / Supervisor name" required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Source of Shifting</label>
                            <input type="text" name="sourceOfShifting" value={formData.sourceOfShifting}
                                onChange={handleHeaderChange} className="form-control" placeholder="Manual text entry (e.g. Dismantled structure, Site transfer)" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Received By</label>
                            <input type="text" name="receivedBy" value={formData.receivedBy}
                                onChange={handleHeaderChange} className="form-control" placeholder="Store Keeper name" />
                        </div>
                    </div>
                </div>

                {/* ─── SECTION 2: ITEM DETAILS (PER ITEM SEPARATELY) ───────────── */}
                <div className="card" style={{ marginBottom: '24px' }}>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '8px', color: '#1e293b', borderBottom: '2px solid #e2e8f0', paddingBottom: '8px' }}>
                        Section 2: Item Details (Per Item Separately)
                    </h2>
                    <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '16px' }}>
                        Each item can be assigned to its respective Trade Section and Complaint/Source document independently.
                    </p>

                    <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #cbd5e1', marginBottom: '20px' }}>
                        <h4 style={{ margin: '0 0 12px 0', fontSize: '0.9rem', color: '#0f172a', fontWeight: '600' }}>
                            {editingIndex === null ? 'Add Scrap Item' : `Editing Item ${editingIndex + 1}`}
                        </h4>
                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label">Trade Section *</label>
                                <select name="tradeSection" value={newItem.tradeSection} onChange={handleNewItemChange} className="form-control">
                                    {TRADE_SECTIONS.map(ts => (
                                        <option key={ts.value} value={ts.value}>{ts.label}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label">Item Selection</label>
                                <select value={newItem.selectedStockKey} onChange={handleStockSelect} className="form-control">
                                    <option value="">— Select Existing Item —</option>
                                    {tradeStockItems.map(row => (
                                        <option key={row.key} value={row.key}>{row.itemName} ({row.unit})</option>
                                    ))}
                                    <option value="__NEW__">+ Type New Item Name</option>
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label">Item Name *</label>
                                <input type="text" name="itemName" value={newItem.itemName} onChange={handleNewItemChange}
                                    className="form-control" placeholder="Item Name..." />
                            </div>
                        </div>

                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label">Quantity *</label>
                                <input type="number" name="quantity" value={newItem.quantity} onChange={handleNewItemChange}
                                    className="form-control" min="0.01" step="any" />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Unit *</label>
                                <select name="unit" value={newItem.unit} onChange={handleNewItemChange} className="form-control">
                                    {UNITS.map(u => (
                                        <option key={u} value={u}>{u}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="form-label">Source Doc Type *</label>
                                <select name="sourceDocType" value={newItem.sourceDocType} onChange={handleNewItemChange} className="form-control">
                                    {SOURCE_DOC_TYPES.map(t => (
                                        <option key={t.value} value={t.value}>{t.label}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="form-group" style={{ flex: 1.5 }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                    <label className="form-label">Source Document No. *</label>
                                    {newItem.sourceDocType === 'COMPLAINT' && (
                                        <button type="button" className="btn btn-outline btn-sm" onClick={reloadComplaints} title="Reload open complaints">
                                            <FaSync /> Refresh
                                        </button>
                                    )}
                                </div>
                                {newItem.sourceDocType === 'COMPLAINT' ? (
                                    <select name="sourceReference" value={newItem.sourceReference} onChange={handleNewItemChange} className="form-control">
                                        <option value="">— Select Open Complaint —</option>
                                        {complaintOptions.map(c => (
                                            <option key={c.id} value={c.id}>
                                                {c.id} — {c.complainant} ({c.description?.slice(0, 30)}{c.description?.length > 30 ? '…' : ''})
                                            </option>
                                        ))}
                                    </select>
                                ) : newItem.sourceDocType === 'ROUTINE_WORK' ? (
                                    <input type="text" value="No Reference Needed" className="form-control" disabled />
                                ) : (
                                    <input type="text" name="sourceReference" value={newItem.sourceReference} onChange={handleNewItemChange}
                                        className="form-control" placeholder={`Enter ${itemSourceConfig.label} #...`} />
                                )}
                            </div>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
                            {editingIndex !== null && (
                                <button type="button" onClick={handleCancelEdit} className="btn btn-outline">
                                    Cancel Edit
                                </button>
                            )}
                            <button type="button" onClick={handleSaveItem} className="btn btn-primary">
                                {editingIndex === null ? <><FaPlus /> Add Item to Entry</> : <><FaSave /> Update Item</>}
                            </button>
                        </div>
                    </div>

                    {/* Table of Added Scrap Items */}
                    <div className="table-responsive">
                        <table>
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Trade</th>
                                    <th>Item Name</th>
                                    <th>Qty & Unit</th>
                                    <th>Source Document</th>
                                    <th style={{ textAlign: 'center' }}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.length === 0 ? (
                                    <tr>
                                        <td colSpan="6" className="empty-state">No scrap items added to this entry yet.</td>
                                    </tr>
                                ) : (
                                    items.map((item, idx) => (
                                        <tr key={idx} style={editingIndex === idx ? { background: '#eff6ff' } : undefined}>
                                            <td>{idx + 1}</td>
                                            <td><span className="badge badge-info">{item.tradeSection}</span></td>
                                            <td><strong>{item.itemName}</strong></td>
                                            <td style={{ fontWeight: '700', color: '#d97706' }}>{item.quantity} {item.unit}</td>
                                            <td>
                                                <span className="badge badge-secondary" style={{ fontSize: '0.7rem' }}>
                                                    {item.sourceDocType}: {item.sourceReference || 'None'}
                                                </span>
                                            </td>
                                            <td style={{ textAlign: 'center' }}>
                                                <div className="action-buttons" style={{ justifyContent: 'center' }}>
                                                    <button type="button" onClick={() => handleEditItem(idx)} className="btn btn-outline btn-sm" title="Edit item">
                                                        <FaEdit />
                                                    </button>
                                                    <button type="button" onClick={() => handleRemoveItem(idx)} className="btn btn-danger btn-sm" title="Remove item">
                                                        <FaTrash />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* ─── SECTION 3: ADDITIONAL INFO ─────────────────────────────── */}
                <div className="card" style={{ marginBottom: '24px' }}>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '16px', color: '#1e293b', borderBottom: '2px solid #e2e8f0', paddingBottom: '8px' }}>
                        Section 3: Additional Info
                    </h2>
                    <div className="form-group">
                        <label className="form-label">Remarks</label>
                        <textarea name="remarks" value={formData.remarks} onChange={handleHeaderChange}
                            className="form-control" rows="3" placeholder="Enter optional remarks..." />
                    </div>
                </div>

                <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={saving}>
                        <FaSave /> {saving ? 'Saving...' : (isEdit ? 'Update Scrap Entry' : 'Create Scrap Return Entry')}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default ScrapForm;
