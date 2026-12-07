// src/components/ErrorBoundary.jsx
// Prevents a rendering error in one screen from blanking the whole app.
import React from 'react';

class ErrorBoundary extends React.Component {
    constructor(props) {
        super(props);
        this.state = { error: null };
    }

    static getDerivedStateFromError(error) {
        return { error };
    }

    componentDidCatch(error, info) {
        // Keep the details in the console for debugging; the UI stays generic.
        console.error('Unhandled UI error:', error, info);
    }

    handleReload = () => {
        this.setState({ error: null });
        window.location.assign('/dashboard');
    };

    render() {
        if (!this.state.error) return this.props.children;

        return (
            <div className="page-container">
                <div className="card text-center" style={{ padding: '40px', maxWidth: '520px', margin: '60px auto' }}>
                    <h2>Something went wrong</h2>
                    <p style={{ color: '#6b7280', margin: '12px 0 24px' }}>
                        The page could not be displayed. Reloading usually fixes it.
                    </p>
                    <button type="button" className="btn btn-primary" onClick={this.handleReload}>
                        Reload
                    </button>
                </div>
            </div>
        );
    }
}

export default ErrorBoundary;
