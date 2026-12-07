// src/App.js
import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import Layout from './components/Layout/Layout';
import './App.css';
import Login from './components/Auth/Login';

// Complaints
import ComplaintList from './components/Complaints/ComplaintList';
import ComplaintForm from './components/Complaints/ComplaintForm';
import ComplaintDetail from './components/Complaints/ComplaintDetail';

// Issue Register
import IssueList from './components/IssueRegister/IssueList';
import IssueForm from './components/IssueRegister/IssueForm';
import IssueDetail from './components/IssueRegister/IssueDetail';

// Cash Purchase Register
import PurchaseList from './components/CashPurchase/PurchaseList';
import PurchaseForm from './components/CashPurchase/PurchaseForm';
import PurchaseDetail from './components/CashPurchase/PurchaseDetail';

// Scrap / Return Register
import ScrapList from './components/ScrapReturn/ScrapList';
import ScrapForm from './components/ScrapReturn/ScrapForm';
import ScrapDetail from './components/ScrapReturn/ScrapDetail';

// Stock Register (read-only aggregated view — no form)
import StockList from './components/StockRegister/StockList';

// The dashboard pulls in the charting library; keep it out of the main bundle.
const Dashboard = lazy(() => import('./components/Dashboard/Dashboard'));

function RequireAuth({ children }) {
    const { user, loading } = useAuth();
    const location = useLocation();

    if (loading) return <div className="loading">Checking session...</div>;
    if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
    return children;
}

function App() {
    return (
        <ErrorBoundary>
            <AuthProvider>
                <Router>
                    <Routes>
                        <Route path="/login" element={<Login />} />

                        <Route element={<RequireAuth><Layout /></RequireAuth>}>
                            <Route path="/" element={<Navigate to="/dashboard" replace />} />
                            <Route
                                path="/dashboard"
                                element={(
                                    <Suspense fallback={<div className="loading">Loading dashboard...</div>}>
                                        <Dashboard />
                                    </Suspense>
                                )}
                            />

                            {/* Complaints — Parent Hub */}
                            <Route path="/complaints" element={<ComplaintList />} />
                            <Route path="/complaints/new" element={<ComplaintForm />} />
                            <Route path="/complaints/view/:id" element={<ComplaintDetail />} />
                            <Route path="/complaints/edit/:id" element={<ComplaintForm />} />

                            {/* Issue Register */}
                            <Route path="/issues" element={<IssueList />} />
                            <Route path="/issues/new" element={<IssueForm />} />
                            <Route path="/issues/view/:id" element={<IssueDetail />} />
                            <Route path="/issues/edit/:id" element={<IssueForm />} />

                            {/* Cash Purchase Register */}
                            <Route path="/purchases" element={<PurchaseList />} />
                            <Route path="/purchases/new" element={<PurchaseForm />} />
                            <Route path="/purchases/view/:id" element={<PurchaseDetail />} />
                            <Route path="/purchases/edit/:id" element={<PurchaseForm />} />

                            {/* Scrap / Return Register */}
                            <Route path="/scraps" element={<ScrapList />} />
                            <Route path="/scraps/new" element={<ScrapForm />} />
                            <Route path="/scraps/view/:id" element={<ScrapDetail />} />
                            <Route path="/scraps/edit/:id" element={<ScrapForm />} />

                            {/* Stock Register — read-only, no /new or /edit routes */}
                            <Route path="/stock" element={<StockList />} />

                            {/* Catch-all */}
                            <Route path="*" element={<Navigate to="/dashboard" replace />} />
                        </Route>
                    </Routes>
                </Router>
            </AuthProvider>
        </ErrorBoundary>
    );
}

export default App;
