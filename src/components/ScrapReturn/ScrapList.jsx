// src/components/ScrapReturn/ScrapList.jsx
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaPlus, FaEdit, FaEye, FaTrash, FaSearch, FaSync, FaListAlt, FaTable, FaTimes } from 'react-icons/fa';
import { api } from '../../services/api';
import { useApiResource } from '../../hooks/useApiResource';
import { useAuth } from '../../context/AuthContext';
import { formatDate } from '../../utils/format';
import { scrapLines } from '../../utils/registerFields';
import { stockKey } from '../../utils/stockKey';

const ScrapList = () => {
    const { user } = useAuth();
    const { data, loading, error, reload } = useApiResource(() => api.getScraps(), []);
    const scraps = useMemo(() => data || [], [data]);

    // Filters
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [actionError, setActionError] = useState('');

    // View state: 'SUMMARY' (Item Summary Table) vs 'ALL_ENTRIES' (Full Register List)
    const [viewMode, setViewMode] = useState('SUMMARY');

    // Selected item modal state
    const [selectedItemDetail, setSelectedItemDetail] = useState(null);

    const handleDelete = async (srNo) => {
        if (!window.confirm('Delete this scrap return record? Its quantities will be removed from the Stock Register.')) return;
        setActionError('');
        try {
            await api.deleteScrap(srNo);
            reload();
        } catch (err) {
            setActionError(err.message || 'Could not delete the scrap return.');
        }
    };

    // Filter raw scrap entries by date range & search (any line's item name matches)
    const filteredScrapEntries = useMemo(() => {
        let list = scraps;

        if (startDate) {
            list = list.filter(s => new Date(s.date) >= new Date(startDate));
        }
        if (endDate) {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            list = list.filter(s => new Date(s.date) <= end);
        }
        if (searchTerm.trim()) {
            const term = searchTerm.toLowerCase();
            list = list.filter(s =>
                (s.srNo || '').toLowerCase().includes(term) ||
                (s.returnedBy || '').toLowerCase().includes(term) ||
                (s.sourceOfShifting || '').toLowerCase().includes(term) ||
                (s.location || '').toLowerCase().includes(term) ||
                scrapLines(s).some(line => (line.itemName || '').toLowerCase().includes(term))
            );
        }
        return list;
    }, [scraps, startDate, endDate, searchTerm]);

    // Aggregated scrap by item. Quantities in different trades or units are
    // never added together.
    const itemSummaryList = useMemo(() => {
        const itemMap = new Map();

        filteredScrapEntries.forEach(scrap => {
            scrapLines(scrap).forEach(line => {
                if (!line.itemName.trim()) return;
                const key = stockKey(line.tradeSection, line.itemName, line.unit);
                if (!itemMap.has(key)) {
                    itemMap.set(key, {
                        key,
                        itemName: line.itemName,
                        totalQuantity: 0,
                        unit: line.unit,
                        tradeSection: line.tradeSection,
                        entries: []
                    });
                }
                const summary = itemMap.get(key);
                summary.totalQuantity += line.quantity;
                summary.entries.push({
                    srNo: scrap.srNo,
                    date: scrap.date,
                    location: scrap.location,
                    returnedBy: scrap.returnedBy,
                    sourceOfShifting: scrap.sourceOfShifting,
                    quantity: line.quantity,
                    unit: line.unit,
                    sourceDocType: line.sourceDocType,
                    sourceReference: line.sourceReference
                });
            });
        });

        return Array.from(itemMap.values()).sort((a, b) =>
            a.itemName.localeCompare(b.itemName) ||
            a.tradeSection.localeCompare(b.tradeSection) ||
            a.unit.localeCompare(b.unit)
        );
    }, [filteredScrapEntries]);

    const canDelete = user?.role === 'admin';

    if (loading) {
        return <div className="loading">Loading scrap register...</div>;
    }

    return (
        <div className="page-container">
            {/* Page Header */}
            <div className="page-header">
                <div>
                    <h1 className="page-title">Scrap Register</h1>
                    <p style={{ fontSize: '0.8rem', color: '#6b7280', marginTop: '4px' }}>
                        {viewMode === 'SUMMARY' ? 'Aggregated Scrap Summary by Item Name' : 'Full Register of All Scrap Return Entries'}
                    </p>
                </div>
                <div className="page-actions" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={() => setViewMode(viewMode === 'SUMMARY' ? 'ALL_ENTRIES' : 'SUMMARY')}
                        className="btn btn-outline"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                        {viewMode === 'SUMMARY' ? <FaTable /> : <FaListAlt />}
                        {viewMode === 'SUMMARY' ? 'View Entire Scrap Register Entries' : 'View Item Scrap Summary Table'}
                    </button>
                    <Link to="/scraps/new" className="btn btn-primary">
                        <FaPlus /> New Scrap
                    </Link>
                    <button type="button" onClick={reload} className="btn btn-outline" title="Refresh">
                        <FaSync />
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

            {/* Filter Section */}
            <div className="card" style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                    <div style={{ flex: '1 1 200px' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: '600', color: '#4b5563', display: 'block', marginBottom: '4px' }}>
                            Search Item / Location / Return By
                        </label>
                        <div className="search-input-wrapper">
                            <FaSearch className="search-icon" />
                            <input
                                type="text"
                                placeholder="Search scrap records..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="search-input"
                            />
                        </div>
                    </div>

                    <div style={{ flex: '0 1 180px' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: '600', color: '#4b5563', display: 'block', marginBottom: '4px' }}>
                            Start Date
                        </label>
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="form-control"
                        />
                    </div>

                    <div style={{ flex: '0 1 180px' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: '600', color: '#4b5563', display: 'block', marginBottom: '4px' }}>
                            End Date
                        </label>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="form-control"
                        />
                    </div>

                    {(startDate || endDate || searchTerm) && (
                        <div>
                            <button
                                type="button"
                                onClick={() => { setStartDate(''); setEndDate(''); setSearchTerm(''); }}
                                className="btn btn-outline btn-sm"
                            >
                                Reset Filter
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* ─── SUMMARY TABLE VIEW (ONLY: Sr. No., Item Name, Scrap Quantity Till Date) ─── */}
            {viewMode === 'SUMMARY' ? (
                <div className="card">
                    <div className="table-responsive">
                        <table>
                            <thead>
                                <tr>
                                    <th style={{ width: '80px', textAlign: 'center' }}>Sr. No.</th>
                                    <th>Item Name</th>
                                    <th style={{ textAlign: 'right', color: '#d97706', fontWeight: '700' }}>
                                        Scrap Quantity Till Date
                                    </th>
                                    <th style={{ width: '140px', textAlign: 'center' }}>Details</th>
                                </tr>
                            </thead>
                            <tbody>
                                {itemSummaryList.length === 0 ? (
                                    <tr>
                                        <td colSpan="4" className="empty-state">
                                            No scrap items found for the selected date range.
                                        </td>
                                    </tr>
                                ) : (
                                    itemSummaryList.map((item, idx) => (
                                        <tr
                                            key={item.key}
                                            onClick={() => setSelectedItemDetail(item)}
                                            style={{ cursor: 'pointer', transition: 'background 0.15s' }}
                                        >
                                            <td style={{ textAlign: 'center', fontWeight: '600', color: '#6b7280' }}>
                                                {idx + 1}
                                            </td>
                                            <td>
                                                <strong style={{ fontSize: '0.95rem', color: '#1e293b' }}>
                                                    {item.itemName}
                                                </strong>
                                                <span className="badge badge-info" style={{ marginLeft: '8px', fontSize: '0.7rem' }}>
                                                    {item.tradeSection}
                                                </span>
                                            </td>
                                            <td style={{ textAlign: 'right', fontWeight: '700', color: '#d97706', fontSize: '1.05rem' }}>
                                                {item.totalQuantity} {item.unit}
                                            </td>
                                            <td style={{ textAlign: 'center' }}>
                                                <button
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); setSelectedItemDetail(item); }}
                                                    className="btn btn-outline btn-sm"
                                                    style={{ fontSize: '0.75rem', padding: '4px 10px' }}
                                                >
                                                    <FaEye /> View ({item.entries.length})
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                    <div className="table-footer">
                        <span>Total Items: {itemSummaryList.length} line items</span>
                    </div>
                </div>
            ) : (
                /* ─── FULL REGISTER ENTRIES VIEW (one row per item line) ─── */
                <div className="card">
                    <div className="table-responsive">
                        <table>
                            <thead>
                                <tr>
                                    <th>SR #</th>
                                    <th>Date</th>
                                    <th>Trade</th>
                                    <th>Item Name</th>
                                    <th>Location</th>
                                    <th>Quantity</th>
                                    <th>Returned By</th>
                                    <th>Source of Shifting</th>
                                    <th>Source Document</th>
                                    <th style={{ textAlign: 'center' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredScrapEntries.length === 0 ? (
                                    <tr>
                                        <td colSpan="10" className="empty-state">No scrap records found</td>
                                    </tr>
                                ) : (
                                    filteredScrapEntries.map((scrap) => {
                                        const lines = scrapLines(scrap);
                                        return lines.map((line, index) => (
                                            <tr key={`${scrap.srNo}-${index}`}>
                                                {index === 0 && (
                                                    <>
                                                        <td rowSpan={lines.length}><strong>{scrap.srNo}</strong></td>
                                                        <td rowSpan={lines.length}>{formatDate(scrap.date)}</td>
                                                    </>
                                                )}
                                                <td>
                                                    <span className="badge badge-info" style={{ fontSize: '0.75rem' }}>
                                                        {line.tradeSection}
                                                    </span>
                                                </td>
                                                <td><strong>{line.itemName || '—'}</strong></td>
                                                {index === 0 && (
                                                    <td rowSpan={lines.length}>{scrap.location || '—'}</td>
                                                )}
                                                <td style={{ fontWeight: '600', color: '#d97706' }}>
                                                    {line.quantity} {line.unit}
                                                </td>
                                                {index === 0 && (
                                                    <>
                                                        <td rowSpan={lines.length}>{scrap.returnedBy}</td>
                                                        <td rowSpan={lines.length}>{scrap.sourceOfShifting || '—'}</td>
                                                    </>
                                                )}
                                                <td>
                                                    <span className="badge badge-secondary" style={{ fontSize: '0.7rem' }}>
                                                        {line.sourceDocType || '—'}: {line.sourceReference || 'None'}
                                                    </span>
                                                </td>
                                                {index === 0 && (
                                                    <td rowSpan={lines.length} style={{ textAlign: 'center' }}>
                                                        <div className="action-buttons" style={{ justifyContent: 'center' }}>
                                                            <Link to={`/scraps/view/${encodeURIComponent(scrap.srNo)}`} className="btn btn-outline btn-sm" title="View">
                                                                <FaEye />
                                                            </Link>
                                                            <Link to={`/scraps/edit/${encodeURIComponent(scrap.srNo)}`} className="btn btn-outline btn-sm" title="Edit">
                                                                <FaEdit />
                                                            </Link>
                                                            {canDelete && (
                                                                <button type="button" onClick={() => handleDelete(scrap.srNo)} className="btn btn-danger btn-sm" title="Delete">
                                                                    <FaTrash />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                )}
                                            </tr>
                                        ));
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* ─── MODAL: Item Detailed Entries (Opened when clicking item row in Summary) ─── */}
            {selectedItemDetail && (
                <div className="modal-overlay">
                    <div className="modal" style={{ maxWidth: '800px', padding: 0 }}>
                        <div className="modal-header">
                            <div>
                                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700', color: '#0f172a' }}>
                                    Scrap Entries for: {selectedItemDetail.itemName}
                                </h3>
                                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '2px' }}>
                                    Total Accumulated Scrap: <strong style={{ color: '#d97706' }}>{selectedItemDetail.totalQuantity} {selectedItemDetail.unit}</strong>
                                </div>
                            </div>
                            <button type="button" onClick={() => setSelectedItemDetail(null)} className="modal-close" aria-label="Close">
                                <FaTimes />
                            </button>
                        </div>
                        <div style={{ padding: '20px' }}>
                            <div className="table-responsive">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>SR #</th>
                                            <th>Date</th>
                                            <th>Returned By</th>
                                            <th>Source of Shifting</th>
                                            <th>Location</th>
                                            <th style={{ textAlign: 'right' }}>Qty</th>
                                            <th>Source Doc</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {selectedItemDetail.entries.map((entry, i) => (
                                            <tr key={`${entry.srNo}-${i}`}>
                                                <td><strong>{entry.srNo}</strong></td>
                                                <td>{formatDate(entry.date)}</td>
                                                <td>{entry.returnedBy}</td>
                                                <td>{entry.sourceOfShifting || '—'}</td>
                                                <td>{entry.location || '—'}</td>
                                                <td style={{ textAlign: 'right', fontWeight: '700', color: '#d97706' }}>
                                                    {entry.quantity} {entry.unit}
                                                </td>
                                                <td>
                                                    <span className="badge badge-secondary" style={{ fontSize: '0.7rem' }}>
                                                        {entry.sourceDocType || '—'}: {entry.sourceReference || '—'}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                        <div className="modal-footer">
                            <button type="button" onClick={() => setSelectedItemDetail(null)} className="btn btn-primary btn-sm">
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ScrapList;
