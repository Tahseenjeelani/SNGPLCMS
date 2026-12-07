// src/components/Dashboard/Dashboard.jsx
import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
    FaClipboardList,
    FaExchangeAlt,
    FaShoppingCart,
    FaTrash,
    FaBoxes
} from 'react-icons/fa';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    PieChart,
    Pie,
    Cell,
    AreaChart,
    Area,
    ResponsiveContainer
} from 'recharts';
import { api } from '../../services/api';
import { useApiResource } from '../../hooks/useApiResource';
import { formatDate } from '../../utils/format';
import './Dashboard.css';

const TRADE_COLORS = {
    MASONRY: '#8B6914',
    PLUMBING: '#2563EB',
    CARPENTRY: '#D97706',
    PAINTING: '#059669'
};

const STATUS_COLORS = { Completed: '#059669', Open: '#DC2626' };

const ACTIVITY_COLORS = {
    COMPLAINT: '#DC2626',
    ISSUE: '#2563EB',
    PURCHASE: '#059669',
    SCRAP: '#D97706'
};

const EMPTY_STATS = {
    totalComplaints: 0,
    pendingComplaints: 0,
    completedComplaints: 0,
    totalIssues: 0,
    totalPurchases: 0,
    totalScraps: 0,
    stockItems: 0,
    outOfStockItems: 0,
    totalStockValue: 0,
    complaintStatus: [],
    tradeDistribution: [],
    stockTrend: []
};

const tradeLabel = (section) => section.charAt(0) + section.slice(1).toLowerCase();

const Dashboard = () => {
    const navigate = useNavigate();
    // The 7-day chart is grouped in the viewer's timezone.
    const tzOffset = new Date().getTimezoneOffset();

    const { data, loading, error, reload } = useApiResource(() => api.getStats(tzOffset), []);
    const { data: activitiesData } = useApiResource(() => api.getRecentActivities(), []);

    const stats = data || EMPTY_STATS;
    const recentActivities = activitiesData || [];

    const complaintStatusData = stats.complaintStatus.map(entry => ({
        ...entry,
        color: STATUS_COLORS[entry.name] || '#6B7280'
    }));
    const tradeSectionData = stats.tradeDistribution.map(entry => ({
        name: tradeLabel(entry.tradeSection),
        value: entry.value,
        color: TRADE_COLORS[entry.tradeSection] || '#6B7280'
    }));

    if (loading) {
        return <div className="dashboard-loading">Loading dashboard...</div>;
    }

    if (error) {
        return (
            <div className="page-container">
                <div className="alert alert-danger">
                    {error}{' '}
                    <button type="button" className="btn btn-outline btn-sm" onClick={reload} style={{ marginLeft: '12px' }}>
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    const navCards = [
        { path: '/complaints', icon: <FaClipboardList />, tone: 'blue', label: 'Complaints', sub: `${stats.pendingComplaints} open of ${stats.totalComplaints}` },
        { path: '/issues', icon: <FaExchangeAlt />, tone: 'green', label: 'Issue Register', sub: `${stats.totalIssues} entries` },
        { path: '/purchases', icon: <FaShoppingCart />, tone: 'orange', label: 'Cash Purchase', sub: `${stats.totalPurchases} bills` },
        { path: '/scraps', icon: <FaTrash />, tone: 'red', label: 'Scrap Return', sub: `${stats.totalScraps} entries` },
        { path: '/stock', icon: <FaBoxes />, tone: 'purple', label: 'Stock Register', sub: `${stats.stockItems} items, ${stats.outOfStockItems} out of stock` }
    ];

    return (
        <div className="dashboard">
            <div className="page-header">
                <h1 className="page-title">Dashboard</h1>
            </div>

            {/* Main Navigation */}
            <div className="stats-grid">
                {navCards.map(card => (
                    <div
                        key={card.path}
                        className="stat-card"
                        style={{ cursor: 'pointer' }}
                        onClick={() => navigate(card.path)}
                    >
                        <div className={`stat-icon ${card.tone}`}>
                            {card.icon}
                        </div>
                        <div className="stat-content">
                            <div className="stat-label" style={{ fontSize: '1.15rem', fontWeight: 'bold', color: '#1f2937' }}>{card.label}</div>
                            <div className="stat-sub text-gray">{card.sub}</div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Charts - 3 graphs aligned side-by-side in one row */}
            <div className="charts-grid-three">
                <div className="chart-card">
                    <h3>Complaint Status Distribution</h3>
                    <div className="chart-container pie-center">
                        <ResponsiveContainer width="100%" height={240}>
                            <PieChart>
                                <Pie
                                    data={complaintStatusData}
                                    cx="50%"
                                    cy="50%"
                                    innerRadius={50}
                                    outerRadius={85}
                                    paddingAngle={3}
                                    dataKey="value"
                                >
                                    {complaintStatusData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                </Pie>
                                <Tooltip />
                                <Legend verticalAlign="bottom" height={36} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="chart-card">
                    <h3>Work Distribution by Trade</h3>
                    <div className="chart-container">
                        <ResponsiveContainer width="100%" height={240}>
                            <BarChart
                                data={tradeSectionData}
                                layout="vertical"
                                margin={{ top: 5, right: 20, left: 10, bottom: 5 }}
                            >
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis type="number" allowDecimals={false} />
                                <YAxis type="category" dataKey="name" width={75} />
                                <Tooltip />
                                <Bar dataKey="value" fill="#2563EB">
                                    {tradeSectionData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="chart-card">
                    <h3>Stock Activity (Last 7 Days)</h3>
                    <div className="chart-container">
                        <ResponsiveContainer width="100%" height={240}>
                            <AreaChart
                                data={stats.stockTrend}
                                margin={{ top: 10, right: 15, left: -20, bottom: 0 }}
                            >
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="date" />
                                <YAxis />
                                <Tooltip />
                                <Legend />
                                <Area type="monotone" dataKey="issued" stackId="1" stroke="#DC2626" fill="#DC2626" fillOpacity={0.3} />
                                <Area type="monotone" dataKey="purchased" stackId="1" stroke="#059669" fill="#059669" fillOpacity={0.3} />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Recent Activities */}
            <div className="activities-section">
                <h3>Recent Activities</h3>
                <div className="activities-list">
                    {recentActivities.length === 0 ? (
                        <div className="empty-state">
                            <p>No recent activities</p>
                        </div>
                    ) : (
                        recentActivities.map((activity, index) => {
                            const color = activity.type === 'COMPLAINT' && activity.status === 'Completed'
                                ? '#059669'
                                : (ACTIVITY_COLORS[activity.type] || '#6B7280');
                            return (
                                <div key={`${activity.type}-${activity.id}-${index}`} className="activity-item">
                                    <div className="activity-dot" style={{ background: color }}></div>
                                    <div className="activity-content">
                                        <div className="activity-header">
                                            <span className="activity-title">{activity.title}</span>
                                            <span className="activity-time">
                                                {formatDate(activity.timestamp)}
                                            </span>
                                        </div>
                                        <div className="activity-description">{activity.description}</div>
                                        <span className="activity-badge" style={{ background: color }}>
                                            {activity.status}
                                        </span>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
