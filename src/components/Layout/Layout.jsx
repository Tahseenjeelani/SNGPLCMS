// src/components/Layout/Layout.jsx
import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import './Layout.css';

function Layout() {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const location = useLocation();
    const isDashboard = location.pathname === '/dashboard' || location.pathname === '/';

    useEffect(() => {
        setSidebarOpen(false);
    }, [location.pathname]);

    return (
        <div className={`layout ${isDashboard ? 'no-sidebar' : ''}`}>
            {!isDashboard && <Sidebar isOpen={sidebarOpen} setIsOpen={setSidebarOpen} />}
            <div className={`main-content ${isDashboard ? 'full-width' : (sidebarOpen ? 'sidebar-open' : 'sidebar-closed')}`}>
                <Header />
                <main className="content">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}

export default Layout;
