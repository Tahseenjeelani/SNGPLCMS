// src/components/CashPurchase/PurchaseDetail.jsx
import React from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { FaArrowLeft, FaEdit, FaBoxes } from 'react-icons/fa';
import { api } from '../../services/api';
import { useApiResource } from '../../hooks/useApiResource';
import { formatDate, formatCurrency } from '../../utils/format';
import { resolveItemSource } from '../../utils/registerFields';

const lineTotal = (item) => {
    if (item.total !== undefined && item.total !== null) return Number(item.total) || 0;
    return (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
};

const PurchaseDetail = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const { data: purchase, loading, error } = useApiResource(() => api.getPurchase(id), [id]);

    if (loading) {
        return <div className="loading">Loading cash purchase details...</div>;
    }

    if (error || !purchase) {
        return (
            <div className="page-container">
                <div className="card text-center" style={{ padding: '40px' }}>
                    <h2>Cash Purchase Not Found</h2>
                    <p style={{ margin: '16px 0', color: '#6b7280' }}>
                        {error || `Purchase number "${id}" could not be found.`}
                    </p>
                    <button type="button" onClick={() => navigate('/purchases')} className="btn btn-primary">
                        <FaArrowLeft /> Back to Cash Purchases
                    </button>
                </div>
            </div>
        );
    }

    const items = purchase.items || [];
    const storeStockCount = items.filter(item => item.isStoreStockItem).length;

    return (
        <div className="page-container">
            <div className="page-header">
                <div>
                    <h1 className="page-title">Cash Purchase: {purchase.cpNo}</h1>
                    <span className="badge badge-secondary" style={{ marginTop: '8px' }}>
                        {storeStockCount} of {items.length} line(s) in Store Stock
                    </span>
                </div>
                <div className="page-actions">
                    <button type="button" onClick={() => navigate('/purchases')} className="btn btn-outline">
                        <FaArrowLeft /> Back
                    </button>
                    <Link to={`/purchases/edit/${encodeURIComponent(purchase.cpNo)}`} className="btn btn-primary">
                        <FaEdit /> Edit Purchase
                    </Link>
                </div>
            </div>

            <div className="card" style={{ marginBottom: '24px' }}>
                <h3 style={{ fontSize: '1.1rem', fontWeight: '600', marginBottom: '16px', color: '#1f2937' }}>
                    Section 1: Header Information
                </h3>
                <div className="detail-grid">
                    <div>
                        <span className="label">CP Number</span>
                        <span className="value">{purchase.cpNo}</span>
                    </div>
                    <div>
                        <span className="label">Purchase Date</span>
                        <span className="value">{formatDate(purchase.purchaseDate)}</span>
                    </div>
                    <div>
                        <span className="label">Register Date</span>
                        <span className="value">{formatDate(purchase.registerDate)}</span>
                    </div>
                    <div>
                        <span className="label">Page No.</span>
                        <span className="value">{purchase.pageNo || '—'}</span>
                    </div>
                    <div>
                        <span className="label">Sr. No.</span>
                        <span className="value">{purchase.srNo || '—'}</span>
                    </div>
                    <div>
                        <span className="label">Bill / Invoice No</span>
                        <span className="value">{purchase.billInvoiceNo || '—'}</span>
                    </div>
                    <div>
                        <span className="label">Purchased By</span>
                        <span className="value">{purchase.purchasedBy}</span>
                    </div>
                    <div>
                        <span className="label">Employee / SN No.</span>
                        <span className="value">{purchase.employeeSnNo || '—'}</span>
                    </div>
                    <div>
                        <span className="label">Job No</span>
                        <span className="value">{purchase.jobNo || '—'}</span>
                    </div>
                    <div>
                        <span className="label">Expense Head</span>
                        <span className="value">{purchase.expenseHead || '—'}</span>
                    </div>
                    <div>
                        <span className="label">Total Amount</span>
                        <span className="value" style={{ color: '#059669', fontWeight: '700' }}>
                            {formatCurrency(purchase.totalAmount)}
                        </span>
                    </div>
                </div>

                {purchase.remarks && (
                    <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #f3f4f6' }}>
                        <span className="label" style={{ display: 'block', fontSize: '0.75rem', color: '#6b7280', marginBottom: '4px' }}>
                            Remarks (Section 3)
                        </span>
                        <p style={{ margin: 0, color: '#374151' }}>{purchase.remarks}</p>
                    </div>
                )}
            </div>

            {/* Purchase Items */}
            <div className="card">
                <h3 style={{ fontSize: '1rem', fontWeight: '600', marginBottom: '16px', color: '#1f2937' }}>
                    Section 2: Purchased Items ({items.length})
                </h3>
                <div className="table-responsive">
                    <table>
                        <thead>
                            <tr>
                                <th>Trade</th>
                                <th>Item Name</th>
                                <th>Quantity</th>
                                <th>Unit Price</th>
                                <th>Total Price</th>
                                <th>Location</th>
                                <th>Source Document</th>
                                <th>Stock Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.length === 0 ? (
                                <tr>
                                    <td colSpan="8" className="empty-state">No items recorded.</td>
                                </tr>
                            ) : (
                                items.map((item, idx) => {
                                    // Lines saved before per-item sources fall back to the bill's.
                                    const { sourceDocType, sourceReference } = resolveItemSource(item, purchase);
                                    return (
                                        <tr key={idx}>
                                            <td><span className="badge badge-info" style={{ fontSize: '0.7rem' }}>{item.tradeSection || purchase.tradeSection}</span></td>
                                            <td><strong>{item.itemName}</strong></td>
                                            <td>{item.quantity} {item.unit}</td>
                                            <td>{formatCurrency(item.unitPrice)}</td>
                                            <td style={{ fontWeight: '700', color: '#059669' }}>{formatCurrency(lineTotal(item))}</td>
                                            <td>{item.location || '—'}</td>
                                            <td>
                                                <span className="badge badge-secondary" style={{ fontSize: '0.7rem' }}>
                                                    {sourceDocType || '—'}
                                                </span>{' '}
                                                {sourceDocType === 'COMPLAINT' && sourceReference ? (
                                                    <Link
                                                        to={`/complaints/view/${encodeURIComponent(sourceReference)}`}
                                                        style={{ color: '#2563eb', fontWeight: '600', textDecoration: 'underline', fontSize: '0.8rem' }}
                                                    >
                                                        {sourceReference}
                                                    </Link>
                                                ) : (
                                                    <span style={{ fontSize: '0.8rem', color: '#4b5563' }}>{sourceReference || 'None'}</span>
                                                )}
                                            </td>
                                            <td>
                                                {item.isStoreStockItem ? (
                                                    <span className="badge badge-success"><FaBoxes /> Store Stock Item</span>
                                                ) : (
                                                    <span className="badge badge-secondary">Direct Expense</span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default PurchaseDetail;
