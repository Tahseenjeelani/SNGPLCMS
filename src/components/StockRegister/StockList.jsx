// src/components/StockRegister/StockList.jsx
// Read-only view of the computed Stock Register. All numbers come from
// GET /api/stock; nothing is calculated in the browser.
import React, { useMemo, useState } from 'react';
import { FaSync, FaSearch, FaChevronDown, FaChevronRight, FaPlus, FaCalendarCheck, FaTimes, FaCheckCircle } from 'react-icons/fa';
import { TRADE_SECTIONS, UNITS } from '../../data/preDefinedLists';
import { api } from '../../services/api';
import { useApiResource } from '../../hooks/useApiResource';
import { formatDate, todayInputDate } from '../../utils/format';

const EMPTY_ADJUSTMENT = {
    docType: 'MR_DA',
    tradeSection: 'MASONRY',
    itemName: '',
    quantity: 1,
    unit: 'Pieces',
    docRef: '',
    remarks: ''
};

const TX_BADGES = {
    PURCHASE: { bg: '#dcfce7', color: '#166534', icon: '▲', text: 'Cash Purchase' },
    ADJUSTMENT: { bg: '#dcfce7', color: '#166534', icon: '▲', text: 'Manual Addition' },
    ISSUE: { bg: '#fef2f2', color: '#991b1b', icon: '▼', text: 'Issue Out' },
    SITE_RETURN: { bg: '#dbeafe', color: '#1e40af', icon: '↩', text: 'Site Return' },
    SCRAP_RETURN: { bg: '#fef3c7', color: '#92400e', icon: '♻', text: 'Scrap Return' }
};

const txBadge = (tx) => {
    const badge = TX_BADGES[tx.type] || { bg: '#f1f5f9', color: '#334155', icon: '•', text: tx.type };
    if (tx.type === 'ADJUSTMENT' && tx.docType === 'MR_DA') return { ...badge, text: 'MR/D.A. Stock' };
    return badge;
};

const StockList = () => {
    const { data, loading, error, reload } = useApiResource(() => api.getStock(), []);
    const stockItems = useMemo(() => data || [], [data]);

    const [searchTerm, setSearchTerm] = useState('');
    const [activeTradeTab, setActiveTradeTab] = useState('ALL');
    const [expandedKey, setExpandedKey] = useState(null);
    const [actionError, setActionError] = useState('');

    // Manual stock modal
    const [showManualModal, setShowManualModal] = useState(false);
    const [manualForm, setManualForm] = useState(EMPTY_ADJUSTMENT);
    const [savingManual, setSavingManual] = useState(false);

    // Audit verification modal
    const [auditItem, setAuditItem] = useState(null);
    const [auditDateInput, setAuditDateInput] = useState(todayInputDate());
    const [savingAudit, setSavingAudit] = useState(false);

    const filteredItems = useMemo(() => {
        let items = stockItems;
        if (activeTradeTab !== 'ALL') {
            items = items.filter(item => item.tradeSection === activeTradeTab);
        }
        if (searchTerm.trim()) {
            const term = searchTerm.toLowerCase();
            items = items.filter(item =>
                item.itemName.toLowerCase().includes(term) ||
                item.tradeSection.toLowerCase().includes(term)
            );
        }
        return items;
    }, [stockItems, searchTerm, activeTradeTab]);

    const toggleRow = (key) => setExpandedKey(current => (current === key ? null : key));

    const handleSaveManualStock = async (e) => {
        e.preventDefault();
        setActionError('');
        setSavingManual(true);
        try {
            await api.createStockAdjustment({
                ...manualForm,
                quantity: Number(manualForm.quantity)
            });
            setShowManualModal(false);
            setManualForm(EMPTY_ADJUSTMENT);
            reload();
        } catch (err) {
            setActionError(err.message || 'Failed to save manual stock.');
        } finally {
            setSavingManual(false);
        }
    };

    const handleSaveAuditDate = async () => {
        if (!auditItem) return;
        setActionError('');
        setSavingAudit(true);
        try {
            await api.setStockVerification(auditItem.key, {
                itemName: auditItem.itemName,
                tradeSection: auditItem.tradeSection,
                unit: auditItem.unit,
                verifiedDate: auditDateInput
            });
            setAuditItem(null);
            reload();
        } catch (err) {
            setActionError(err.message || 'Failed to save verification date.');
        } finally {
            setSavingAudit(false);
        }
    };

    if (loading) {
        return (
            <div className="page-container">
                <div style={{ textAlign: 'center', padding: '60px', color: '#6b7280' }}>
                    <div style={{ fontSize: '2rem', marginBottom: '12px' }}>⏳</div>
                    <p>Computing Stock Register...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="page-container">
            {/* Header */}
            <div className="page-header">
                <div>
                    <h1 className="page-title">Stock Register</h1>
                    <p style={{ fontSize: '0.8rem', color: '#6b7280', marginTop: '4px' }}>
                        Physical Stock Balances · Auto-computed from Cash Purchases, Issues, Returns & Manual Entries
                    </p>
                </div>
                <div className="page-actions" style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" onClick={() => setShowManualModal(true)} className="btn btn-primary">
                        <FaPlus /> Manual Stock / MR/D.A.
                    </button>
                    <button type="button" onClick={reload} className="btn btn-outline">
                        <FaSync /> Refresh
                    </button>
                </div>
            </div>

            {error && (
                <div className="alert alert-danger">
                    {error}{' '}
                    <button type="button" className="btn btn-outline btn-sm" onClick={reload} style={{ marginLeft: '12px' }}>
                        Retry
                    </button>
                </div>
            )}
            {actionError && <div className="alert alert-danger">{actionError}</div>}

            {/* Trade Section Tabs */}
            <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap', borderBottom: '2px solid #e5e7eb', paddingBottom: '10px' }}>
                <button
                    type="button"
                    onClick={() => setActiveTradeTab('ALL')}
                    className={`btn ${activeTradeTab === 'ALL' ? 'btn-primary' : 'btn-outline'}`}
                    style={{ borderRadius: '20px', padding: '8px 18px', fontSize: '0.875rem' }}
                >
                    All Trades ({stockItems.length})
                </button>
                {TRADE_SECTIONS.map(ts => {
                    const count = stockItems.filter(item => item.tradeSection === ts.value).length;
                    return (
                        <button
                            type="button"
                            key={ts.value}
                            onClick={() => setActiveTradeTab(ts.value)}
                            className={`btn ${activeTradeTab === ts.value ? 'btn-primary' : 'btn-outline'}`}
                            style={{
                                borderRadius: '20px', padding: '8px 18px', fontSize: '0.875rem',
                                borderColor: activeTradeTab === ts.value ? ts.color : undefined,
                                background: activeTradeTab === ts.value ? ts.color : undefined,
                                color: activeTradeTab === ts.value ? '#ffffff' : undefined
                            }}
                        >
                            {ts.label} ({count})
                        </button>
                    );
                })}
            </div>

            {/* Summary Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                <div style={{ padding: '18px', background: '#fff', borderRadius: '10px', borderLeft: '4px solid #2563eb', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                    <div style={{ fontSize: '0.75rem', color: '#6b7280', textTransform: 'uppercase', fontWeight: '600' }}>Filtered Line Items</div>
                    <div style={{ fontSize: '1.6rem', fontWeight: '700', color: '#1e293b', marginTop: '4px' }}>{filteredItems.length}</div>
                </div>
                <div style={{ padding: '18px', background: '#fff', borderRadius: '10px', borderLeft: '4px solid #059669', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                    <div style={{ fontSize: '0.75rem', color: '#6b7280', textTransform: 'uppercase', fontWeight: '600' }}>In-Stock Items</div>
                    <div style={{ fontSize: '1.6rem', fontWeight: '700', color: '#059669', marginTop: '4px' }}>
                        {filteredItems.filter(item => item.currentBalance > 0).length}
                    </div>
                </div>
                <div style={{ padding: '18px', background: '#fff', borderRadius: '10px', borderLeft: '4px solid #dc2626', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
                    <div style={{ fontSize: '0.75rem', color: '#6b7280', textTransform: 'uppercase', fontWeight: '600' }}>Out of Stock (Zero or less)</div>
                    <div style={{ fontSize: '1.6rem', fontWeight: '700', color: '#dc2626', marginTop: '4px' }}>
                        {filteredItems.filter(item => item.currentBalance <= 0).length}
                    </div>
                </div>
            </div>

            <div className="card">
                {/* Search */}
                <div className="search-bar" style={{ marginBottom: '16px' }}>
                    <div className="search-input-wrapper">
                        <FaSearch className="search-icon" />
                        <input
                            type="text"
                            placeholder="Search by item name or trade..."
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="search-input"
                        />
                    </div>
                </div>

                {/* Table */}
                <div className="table-responsive">
                    <table>
                        <thead>
                            <tr>
                                <th style={{ width: '32px' }}></th>
                                <th>Item Name</th>
                                <th>Trade</th>
                                <th>Unit</th>
                                <th style={{ textAlign: 'right', color: '#059669' }}>Total In</th>
                                <th style={{ textAlign: 'right', color: '#dc2626' }}>Total Out</th>
                                <th style={{ textAlign: 'right', color: '#2563eb' }}>Returns</th>
                                <th style={{ textAlign: 'right' }}>Current Balance</th>
                                <th style={{ textAlign: 'center' }}>Last Verified Date</th>
                                <th style={{ textAlign: 'center' }}>Audit Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredItems.length === 0 ? (
                                <tr>
                                    <td colSpan="10" className="empty-state">
                                        No stock items found for the selected filter.
                                    </td>
                                </tr>
                            ) : (
                                filteredItems.map((item) => {
                                    const isExpanded = expandedKey === item.key;
                                    return (
                                        <React.Fragment key={item.key}>
                                            <tr style={{ background: isExpanded ? '#f0f9ff' : undefined }}>
                                                <td
                                                    onClick={() => toggleRow(item.key)}
                                                    style={{ cursor: 'pointer', color: '#9ca3af' }}
                                                >
                                                    {isExpanded ? <FaChevronDown size={12} /> : <FaChevronRight size={12} />}
                                                </td>
                                                <td onClick={() => toggleRow(item.key)} style={{ cursor: 'pointer' }}>
                                                    <strong>{item.itemName}</strong>
                                                </td>
                                                <td>
                                                    <span className="badge badge-info" style={{ fontSize: '0.75rem' }}>
                                                        {item.tradeSection}
                                                    </span>
                                                </td>
                                                <td>{item.unit}</td>
                                                <td style={{ textAlign: 'right', color: '#059669', fontWeight: '600' }}>
                                                    +{item.totalPurchased + item.totalAdjusted}
                                                </td>
                                                <td style={{ textAlign: 'right', color: '#dc2626', fontWeight: '600' }}>
                                                    -{item.totalIssued}
                                                </td>
                                                <td style={{ textAlign: 'right', color: '#2563eb', fontWeight: '600' }}>
                                                    +{item.totalReturn}
                                                </td>
                                                <td style={{ textAlign: 'right' }}>
                                                    <strong style={{
                                                        fontSize: '1.05rem',
                                                        color: item.currentBalance > 0 ? '#059669' : (item.currentBalance === 0 ? '#f59e0b' : '#dc2626')
                                                    }}>
                                                        {item.currentBalance}
                                                    </strong>
                                                </td>
                                                <td style={{ textAlign: 'center', fontSize: '0.85rem', color: item.lastVerifiedDate ? '#166534' : '#9ca3af' }}>
                                                    {item.lastVerifiedDate ? (
                                                        <span
                                                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: '#dcfce7', padding: '2px 8px', borderRadius: '12px', fontWeight: '500' }}
                                                            title={item.verifiedBy ? `Verified by ${item.verifiedBy}` : undefined}
                                                        >
                                                            <FaCheckCircle size={11} /> {formatDate(item.lastVerifiedDate)}
                                                        </span>
                                                    ) : (
                                                        'Not verified'
                                                    )}
                                                </td>
                                                <td style={{ textAlign: 'center' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => { setAuditItem(item); setAuditDateInput(todayInputDate()); }}
                                                        className="btn btn-outline btn-sm"
                                                        style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                                                    >
                                                        <FaCalendarCheck /> Verify
                                                    </button>
                                                </td>
                                            </tr>
                                            {isExpanded && (
                                                <tr>
                                                    <td colSpan="10" style={{ background: '#f8fafc', padding: '0' }}>
                                                        <div style={{ padding: '12px 18px' }}>
                                                            <div style={{ fontSize: '0.8rem', color: '#475569', marginBottom: '8px' }}>
                                                                Ledger for <strong>{item.itemName}</strong> ({item.unit}) — newest first
                                                            </div>
                                                            <div className="table-responsive">
                                                                <table>
                                                                    <thead>
                                                                        <tr>
                                                                            <th>Date</th>
                                                                            <th>Type</th>
                                                                            <th>Document</th>
                                                                            <th style={{ textAlign: 'right' }}>Quantity</th>
                                                                            <th style={{ textAlign: 'right' }}>Balance</th>
                                                                            <th>Source Document</th>
                                                                        </tr>
                                                                    </thead>
                                                                    <tbody>
                                                                        {item.transactions.length === 0 ? (
                                                                            <tr>
                                                                                <td colSpan="6" className="empty-state">No transactions</td>
                                                                            </tr>
                                                                        ) : (
                                                                            item.transactions.map((tx, index) => {
                                                                                const badge = txBadge(tx);
                                                                                return (
                                                                                    <tr key={`${tx.docNo}-${index}`}>
                                                                                        <td>{formatDate(tx.date)}</td>
                                                                                        <td>
                                                                                            <span style={{ background: badge.bg, color: badge.color, padding: '2px 8px', borderRadius: '12px', fontSize: '0.75rem', fontWeight: '600' }}>
                                                                                                {badge.icon} {badge.text}
                                                                                            </span>
                                                                                        </td>
                                                                                        <td><strong>{tx.docNo || '—'}</strong></td>
                                                                                        <td style={{ textAlign: 'right', fontWeight: '600', color: tx.quantity < 0 ? '#dc2626' : '#059669' }}>
                                                                                            {tx.quantity > 0 ? `+${tx.quantity}` : tx.quantity}
                                                                                        </td>
                                                                                        <td style={{ textAlign: 'right' }}><strong>{tx.balance}</strong></td>
                                                                                        <td style={{ fontSize: '0.75rem', color: '#475569' }}>
                                                                                            {tx.sourceDocType
                                                                                                ? `${tx.sourceDocType}${tx.sourceReference ? `: ${tx.sourceReference}` : ''}`
                                                                                                : (tx.remarks || '—')}
                                                                                        </td>
                                                                                    </tr>
                                                                                );
                                                                            })
                                                                        )}
                                                                    </tbody>
                                                                </table>
                                                            </div>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <div className="table-footer">
                    <span>Showing {filteredItems.length} of {stockItems.length} items</span>
                </div>
            </div>

            {/* Manual Stock Entry Modal */}
            {showManualModal && (
                <div className="modal-overlay">
                    <div className="modal" style={{ maxWidth: '500px', padding: 0 }}>
                        <div className="modal-header">
                            <h3>Add Manual Stock / Initial Stock</h3>
                            <button type="button" onClick={() => setShowManualModal(false)} className="modal-close" aria-label="Close">
                                <FaTimes />
                            </button>
                        </div>
                        <form onSubmit={handleSaveManualStock}>
                            <div className="form-group" style={{ marginBottom: '14px' }}>
                                <label className="form-label">Document Type *</label>
                                <select
                                    value={manualForm.docType}
                                    onChange={e => setManualForm(prev => ({ ...prev, docType: e.target.value }))}
                                    className="form-control"
                                    required
                                >
                                    <option value="MR_DA">MR / D.A. (Material Receipt / Store Addition)</option>
                                    <option value="CASH_PURCHASE">Cash Purchase (Direct Addition)</option>
                                </select>
                            </div>

                            <div className="form-row" style={{ marginBottom: '14px' }}>
                                <div className="form-group">
                                    <label className="form-label">Trade Section *</label>
                                    <select
                                        value={manualForm.tradeSection}
                                        onChange={e => setManualForm(prev => ({ ...prev, tradeSection: e.target.value }))}
                                        className="form-control"
                                        required
                                    >
                                        {TRADE_SECTIONS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                                    </select>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Doc / MR/D.A. Reference</label>
                                    <input
                                        type="text"
                                        value={manualForm.docRef}
                                        onChange={e => setManualForm(prev => ({ ...prev, docRef: e.target.value }))}
                                        className="form-control"
                                        placeholder="e.g. MR-2026-088"
                                    />
                                </div>
                            </div>

                            <div className="form-group" style={{ marginBottom: '14px' }}>
                                <label className="form-label">Item Name *</label>
                                <input
                                    type="text"
                                    value={manualForm.itemName}
                                    onChange={e => setManualForm(prev => ({ ...prev, itemName: e.target.value }))}
                                    className="form-control"
                                    placeholder="e.g. Cement (Maple Leaf)"
                                    required
                                />
                            </div>

                            <div className="form-row" style={{ marginBottom: '14px' }}>
                                <div className="form-group">
                                    <label className="form-label">Quantity *</label>
                                    <input
                                        type="number"
                                        min="0.01"
                                        step="any"
                                        value={manualForm.quantity}
                                        onChange={e => setManualForm(prev => ({ ...prev, quantity: e.target.value }))}
                                        className="form-control"
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Unit *</label>
                                    <select
                                        value={manualForm.unit}
                                        onChange={e => setManualForm(prev => ({ ...prev, unit: e.target.value }))}
                                        className="form-control"
                                    >
                                        {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="form-group" style={{ marginBottom: '20px' }}>
                                <label className="form-label">Remarks / Audit Note</label>
                                <textarea
                                    value={manualForm.remarks}
                                    onChange={e => setManualForm(prev => ({ ...prev, remarks: e.target.value }))}
                                    className="form-control"
                                    rows="2"
                                    placeholder="Reason for manual entry..."
                                />
                            </div>

                            <div className="modal-footer">
                                <button type="button" onClick={() => setShowManualModal(false)} className="btn btn-outline">Cancel</button>
                                <button type="submit" className="btn btn-primary" disabled={savingManual}>
                                    <FaPlus /> {savingManual ? 'Saving...' : 'Add Stock'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Audit Verification Date Modal */}
            {auditItem && (
                <div className="modal-overlay">
                    <div className="modal" style={{ maxWidth: '420px', padding: 0 }}>
                        <div className="modal-header">
                            <h3>Log Audit Verification Date</h3>
                            <button type="button" onClick={() => setAuditItem(null)} className="modal-close" aria-label="Close">
                                <FaTimes />
                            </button>
                        </div>
                        <p style={{ fontSize: '0.85rem', color: '#4b5563', marginBottom: '16px' }}>
                            Update manual physical count verification date for: <strong>{auditItem.itemName}</strong> ({auditItem.tradeSection})
                        </p>
                        <div className="form-group" style={{ marginBottom: '20px' }}>
                            <label className="form-label">Verified Date *</label>
                            <input
                                type="date"
                                value={auditDateInput}
                                onChange={e => setAuditDateInput(e.target.value)}
                                className="form-control"
                                required
                            />
                        </div>
                        <div className="modal-footer">
                            <button type="button" onClick={() => setAuditItem(null)} className="btn btn-outline">Cancel</button>
                            <button type="button" onClick={handleSaveAuditDate} className="btn btn-primary" disabled={savingAudit || !auditDateInput}>
                                <FaCalendarCheck /> {savingAudit ? 'Saving...' : 'Save Verified Date'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default StockList;
