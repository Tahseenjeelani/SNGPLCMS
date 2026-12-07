// src/components/Layout/Header.jsx
import React from 'react';
import { FaSignOutAlt, FaUser } from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import './Header.css';

const Header = () => {
    const { user, logout } = useAuth();

    return (
        <header className="header">
            <div className="header-left"></div>

            <div className="header-right">
                <div className="user-info">
                    <FaUser className="user-icon" />
                    <span className="user-name">{user?.name || 'Signed in'}</span>
                    {user?.role && <span className="user-role">{user.role}</span>}
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={logout} title="Sign out">
                    <FaSignOutAlt /> Sign out
                </button>
            </div>
        </header>
    );
};

export default Header;
