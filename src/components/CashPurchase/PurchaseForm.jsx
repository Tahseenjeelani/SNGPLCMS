// src/components/CashPurchase/PurchaseForm.jsx
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaPlus, FaTrash, FaSave, FaTimes, FaBoxes, FaEdit, FaSync } from 'react-icons/fa';
import { TRADE_SECTIONS, UNITS, SOURCE_DOC_TYPES, EXPENSE_HEADS, getSourceDocConfig } from '../../data/preDefinedLists';
import { api } from '../../services/api';
import { useApiResource } from '../../hooks/useApiResource';
import { todayInputDate, toInputDate, formatCurrency } from '../../utils/format';

const emptyItem = (tradeSection) => ({
    tradeSection,
    selectedStockKey: '',
    itemName: '',
    quantity: 1,
    unit: 'Pieces',
    unitPrice: 0,
    location: '',
    isStoreStockItem: true,
    sourceDocType: 'COMPLAINT',
    sourceReference: '',
    description: ''
});

const lineTotal = (item) => (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);

const PurchaseForm = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const isEdit = !!id;

    const [formData, setFormData] = useState({
        purchaseDate: todayInputDate(),
        registerDate: todayInputDate(),
        pageNo: '',
        srNo: '',
        billInvoiceNo: '',
        purchasedBy: '',
        employeeSnNo: '',
        jobNo: '',
        expenseHead: EXPENSE_HEADS[0] || '561',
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
        data: purchase,
        loading: purchaseLoading,
        error: purchaseError
    } = useApiResource(() => (isEdit ? api.getPurchase(id) : Promise.resolve(null)), [id]);

    const stockRows = useMemo(() => stockData || [], [stockData]);
    const openComplaints = useMemo(() => complaintsData || [], [complaintsData]);

    useEffect(() => {
        if (!purchase) return;
        setFormData({
            purchaseDate: toInputDate(purchase.purchaseDate),
            registerDate: toInputDate(purchase.registerDate),
            pageNo: purchase.pageNo || '',
            srNo: purchase.srNo || '',
            billInvoiceNo: purchase.billInvoiceNo || '',
            purchasedBy: purchase.purchasedBy || '',
            employeeSnNo: purchase.employeeSnNo || '',
            jobNo: purchase.jobNo || '',
            expenseHead: purchase.expenseHead || EXPENSE_HEADS[0] || '561',
            remarks: purchase.remarks || ''
        });
        setItems((purchase.items || []).map(item => ({
            tradeSection: item.tradeSection || purchase.tradeSection || TRADE_SECTIONS[0].value,
            itemName: item.itemName || '',
            quantity: Number(item.quantity) || 0,
            unit: item.unit || 'Pieces',
            unitPrice: Number(item.unitPrice) || 0,
            location: item.location || '',
            isStoreStockItem: !!item.isStoreStockItem,
            // Matches the API default for lines saved without a source type.
            sourceDocType: item.sourceDocType || purchase.sourceDocType || 'ROUTINE_WORK',
            sourceReference: item.sourceReference || '',
            description: item.description || ''
        })));
    }, [purchase]);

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
    const grandTotal = items.reduce((sum, item) => sum + lineTotal(item), 0);

    const handleHeaderChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleNewItemChange = (e) => {
        const { name, value, type, checked } = e.target;
        const val = type === 'checkbox' ? checked : value;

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

        setNewItem(prev => ({ ...prev, [name]: val }));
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
        if (!newItem.itemName.trim()) return 'Item name is required for the item line.';
        if (!Number.isFinite(Number(newItem.quantity)) || Number(newItem.quantity) <= 0) {
            return 'Item Quantity must be greater than 0.';
        }
        if (!Number.isFinite(Number(newItem.unitPrice)) || Number(newItem.unitPrice) < 0) {
            return 'Unit Price must be 0 or greater.';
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
            unitPrice: Number(newItem.unitPrice),
            location: newItem.location.trim(),
            isStoreStockItem: newItem.isStoreStockItem,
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
        const item = items[index];
        setEditingIndex(index);
        setNewItem({ ...item, selectedStockKey: '' });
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

        if (!formData.purchasedBy.trim()) {
            setError('"Purchased By" is required.');
            return;
        }
        if (items.length === 0) {
            setError('Please add at least one item.');
            return;
        }

        // Line totals and the bill total are recomputed by the API.
        const payload = {
            ...formData,
            purchasedBy: formData.purchasedBy.trim(),
            items: items.map(item => ({
                tradeSection: item.tradeSection,
                itemName: item.itemName,
                quantity: Number(item.quantity),
                unit: item.unit,
                unitPrice: Number(item.unitPrice),
                location: item.location,
                isStoreStockItem: item.isStoreStockItem,
                sourceDocType: item.sourceDocType,
                sourceReference: item.sourceReference,
                description: item.description
            }))
        };

        setSaving(true);
        try {
            if (isEdit) {
                await api.updatePurchase(id, payload);
            } else {
                await api.createPurchase(payload);
            }
            navigate('/purchases');
        } catch (err) {
            setError(err.message || 'Failed to save the cash purchase.');
        } finally {
            setSaving(false);
        }
    };

    if (isEdit && purchaseLoading) {
        return <div className="loading">Loading cash purchase...</div>;
    }

    if (purchaseError) {
        return (
            <div className="page-container">
                <div className="alert alert-danger">{purchaseError}</div>
                <button type="button" onClick={() => navigate('/purchases')} className="btn btn-outline">
                    <FaTimes /> Back to Cash Purchases
                </button>
            </div>
        );
    }

    return (
        <div className="page-container">
            <div className="page-header">
                <h1 className="page-title">{isEdit ? 'Edit Cash Purchase Entry' : 'New Cash Purchase Entry'}</h1>
                <div className="page-actions">
                    <button type="button" onClick={() => navigate('/purchases')} className="btn btn-outline">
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
                            <label className="form-label">Purchase Date *</label>
                            <input type="date" name="purchaseDate" value={formData.purchaseDate}
                                onChange={handleHeaderChange} className="form-control" required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Register Date *</label>
                            <input type="date" name="registerDate" value={formData.registerDate}
                                onChange={handleHeaderChange} className="form-control" required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Page No.</label>
                            <input type="text" name="pageNo" value={formData.pageNo}
                                onChange={handleHeaderChange} className="form-control" placeholder="e.g. PG-42" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Sr. No.</label>
                            <input type="text" name="srNo" value={formData.srNo}
                                onChange={handleHeaderChange} className="form-control" placeholder="e.g. SR-15" />
                        </div>
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Bill / Invoice No.</label>
                            <input type="text" name="billInvoiceNo" value={formData.billInvoiceNo}
                                onChange={handleHeaderChange} className="form-control" placeholder="Vendor Bill/Invoice #" />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Purchased By *</label>
                            <input type="text" name="purchasedBy" value={formData.purchasedBy}
                                onChange={handleHeaderChange} className="form-control" placeholder="Buyer Name / Officer" required />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Employee / SN No.</label>
                            <input type="text" name="employeeSnNo" value={formData.employeeSnNo}
                                onChange={handleHeaderChange} className="form-control" placeholder="e.g. SN-8842" />
                        </div>
                    </div>

                    <div className="form-row">
                        <div className="form-group">
                            <label className="form-label">Job No.</label>
                            <input type="text" name="jobNo" value={formData.jobNo}
                                onChange={handleHeaderChange} className="form-control" placeholder="Job number if applicable..." />
                        </div>
                        <div className="form-group">
                            <label className="form-label">Expense Head *</label>
                            <select name="expenseHead" value={formData.expenseHead}
                                onChange={handleHeaderChange} className="form-control" required>
                                {EXPENSE_HEADS.map(eh => (
                                    <option key={eh} value={eh}>{eh}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {/* ─── SECTION 2: ITEM DETAILS (PER ITEM SEPARATELY) ───────────── */}
                <div className="card" style={{ marginBottom: '24px' }}>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '8px', color: '#1e293b', borderBottom: '2px solid #e2e8f0', paddingBottom: '8px' }}>
                        Section 2: Item Details (Per Item Separately)
                    </h2>
                    <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '16px' }}>
                        Each item can be assigned to its respective Trade, Location, and Complaint/Source document independently.
                    </p>

                    {/* Add / Edit Item Form */}
                    <div style={{ background: '#f8fafc', padding: '16px', borderRadius: '8px', border: '1px solid #cbd5e1', marginBottom: '20px' }}>
                        <h4 style={{ margin: '0 0 12px 0', fontSize: '0.9rem', color: '#0f172a', fontWeight: '600' }}>
                            {editingIndex === null ? 'Add Item Entry' : `Editing Item ${editingIndex + 1}`}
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
                                <label className="form-label">Unit Price (PKR) *</label>
                                <input type="number" name="unitPrice" value={newItem.unitPrice} onChange={handleNewItemChange}
                                    className="form-control" min="0" step="any" />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Total Price</label>
                                <input type="text" value={formatCurrency(lineTotal(newItem))}
                                    className="form-control" disabled style={{ fontWeight: '700', color: '#059669' }} />
                            </div>
                        </div>

                        <div className="form-row">
                            <div className="form-group">
                                <label className="form-label">Location / Site</label>
                                <input type="text" name="location" value={newItem.location} onChange={handleNewItemChange}
                                    className="form-control" placeholder="e.g. Wah Terminal Block B" />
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

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', flexWrap: 'wrap', gap: '8px' }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: '600', color: newItem.isStoreStockItem ? '#059669' : '#475569' }}>
                                <input type="checkbox" name="isStoreStockItem" checked={newItem.isStoreStockItem} onChange={handleNewItemChange}
                                    style={{ width: '18px', height: '18px', accentColor: '#059669' }} />
                                Add to Store Stock Register?
                            </label>

                            <div style={{ display: 'flex', gap: '8px' }}>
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
                    </div>

                    {/* Table of Added Items */}
                    <div className="table-responsive">
                        <table>
                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Trade</th>
                                    <th>Item Name</th>
                                    <th>Qty & Unit</th>
                                    <th>Unit Price</th>
                                    <th>Total Amount</th>
                                    <th>Location</th>
                                    <th>Source Doc</th>
                                    <th>Stock?</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.length === 0 ? (
                                    <tr>
                                        <td colSpan="10" className="empty-state">No items added to this purchase yet.</td>
                                    </tr>
                                ) : (
                                    items.map((item, idx) => (
                                        <tr key={idx} style={editingIndex === idx ? { background: '#eff6ff' } : undefined}>
                                            <td>{idx + 1}</td>
                                            <td><span className="badge badge-info">{item.tradeSection}</span></td>
                                            <td><strong>{item.itemName}</strong></td>
                                            <td>{item.quantity} {item.unit}</td>
                                            <td>{formatCurrency(item.unitPrice)}</td>
                                            <td style={{ fontWeight: '700', color: '#059669' }}>{formatCurrency(lineTotal(item))}</td>
                                            <td>{item.location || '—'}</td>
                                            <td>
                                                <span className="badge badge-secondary" style={{ fontSize: '0.7rem' }}>
                                                    {item.sourceDocType}: {item.sourceReference || 'None'}
                                                </span>
                                            </td>
                                            <td>
                                                {item.isStoreStockItem ? (
                                                    <span className="badge badge-success"><FaBoxes /> Yes</span>
                                                ) : (
                                                    <span className="badge badge-secondary">Direct Expense</span>
                                                )}
                                            </td>
                                            <td>
                                                <div className="action-buttons">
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
                    {items.length > 0 && (
                        <div className="table-footer" style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>{items.length} item(s)</span>
                            <strong>Bill Total: {formatCurrency(grandTotal)}</strong>
                        </div>
                    )}
                </div>

                {/* ─── SECTION 3: ADDITIONAL INFO ─────────────────────────────── */}
                <div className="card" style={{ marginBottom: '24px' }}>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '16px', color: '#1e293b', borderBottom: '2px solid #e2e8f0', paddingBottom: '8px' }}>
                        Section 3: Additional Info
                    </h2>
                    <div className="form-group">
                        <label className="form-label">Remarks</label>
                        <textarea name="remarks" value={formData.remarks} onChange={handleHeaderChange}
                            className="form-control" rows="3" placeholder="Enter optional remarks or additional info..." />
                    </div>
                </div>

                <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={saving}>
                        <FaSave /> {saving ? 'Saving...' : (isEdit ? 'Update Cash Purchase' : 'Create Cash Purchase Entry')}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default PurchaseForm;
