// src/components/Complaints/ComplaintForm.jsx
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaSave, FaTimes } from 'react-icons/fa';
import { COMPLAINT_STATUSES, STATIONS } from '../../data/preDefinedLists';
import { api } from '../../services/api';
import { useApiResource } from '../../hooks/useApiResource';
import { todayInputDate, toInputDate } from '../../utils/format';

const ComplaintForm = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const isEdit = !!id;

    const [formData, setFormData] = useState({
        complaintDate: todayInputDate(),
        description: '',
        complainant: '',
        station: STATIONS[0] || 'Head Office Lahore',
        location: '',
        status: 'Open',
        remarks: ''
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const { data: complaint, loading: loadingComplaint, error: loadError } = useApiResource(
        () => (isEdit ? api.getComplaint(id) : Promise.resolve(null)),
        [id]
    );

    useEffect(() => {
        if (!complaint) return;
        setFormData({
            complaintDate: toInputDate(complaint.complaintDate),
            description: complaint.description || '',
            complainant: complaint.complainant || '',
            station: complaint.station || STATIONS[0],
            location: complaint.location || '',
            status: complaint.status || 'Open',
            remarks: complaint.remarks || ''
        });
    }, [complaint]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (!formData.description.trim()) {
            setError('Description is required.');
            return;
        }
        if (!formData.complainant.trim()) {
            setError('Complainant is required.');
            return;
        }

        setLoading(true);
        try {
            if (isEdit) {
                await api.updateComplaint(id, formData);
            } else {
                await api.createComplaint(formData);
            }
            navigate('/complaints');
        } catch (err) {
            setError(err.message || 'Failed to save complaint. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    if (loadingComplaint) {
        return <div className="loading">Loading complaint...</div>;
    }

    return (
        <div className="page-container">
            <div className="page-header">
                <h1 className="page-title">{isEdit ? 'Edit Complaint' : 'New Complaint'}</h1>
                <div className="page-actions">
                    <button type="button" onClick={() => navigate('/complaints')} className="btn btn-outline">
                        <FaTimes /> Cancel
                    </button>
                </div>
            </div>

            {loadError && <div className="alert alert-danger">{loadError}</div>}
            {error && <div className="alert alert-danger">{error}</div>}

            <form onSubmit={handleSubmit} className="card">
                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Complaint Date *</label>
                        <input
                            type="date"
                            name="complaintDate"
                            value={formData.complaintDate}
                            onChange={handleChange}
                            className="form-control"
                            required
                        />
                    </div>
                    <div className="form-group">
                        <label className="form-label">Complainant *</label>
                        <input
                            type="text"
                            name="complainant"
                            value={formData.complainant}
                            onChange={handleChange}
                            className="form-control"
                            placeholder="Name of person / department"
                            required
                        />
                    </div>
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label className="form-label">Station *</label>
                        <select
                            name="station"
                            value={formData.station}
                            onChange={handleChange}
                            className="form-control"
                            required
                        >
                            {STATIONS.map(st => (
                                <option key={st} value={st}>{st}</option>
                            ))}
                        </select>
                    </div>
                    <div className="form-group">
                        <label className="form-label">Location *</label>
                        <input
                            type="text"
                            name="location"
                            value={formData.location}
                            onChange={handleChange}
                            className="form-control"
                            placeholder="e.g. Executive Block, Room 204"
                            required
                        />
                    </div>
                    {isEdit && (
                        <div className="form-group">
                            <label className="form-label">Status</label>
                            <select
                                name="status"
                                value={formData.status}
                                onChange={handleChange}
                                className="form-control"
                            >
                                {COMPLAINT_STATUSES.map(s => (
                                    <option key={s.value} value={s.value}>{s.label}</option>
                                ))}
                            </select>
                        </div>
                    )}
                </div>

                <div className="form-group">
                    <label className="form-label">Description *</label>
                    <textarea
                        name="description"
                        value={formData.description}
                        onChange={handleChange}
                        className="form-control"
                        rows="4"
                        placeholder="Describe the complaint in detail..."
                        required
                    />
                </div>

                <div className="form-group">
                    <label className="form-label">Remarks</label>
                    <textarea
                        name="remarks"
                        value={formData.remarks}
                        onChange={handleChange}
                        className="form-control"
                        rows="2"
                        placeholder="Optional additional notes..."
                    />
                </div>

                <div className="form-actions">
                    <button type="submit" className="btn btn-primary" disabled={loading}>
                        <FaSave /> {loading ? 'Saving...' : (isEdit ? 'Update Complaint' : 'Create Complaint')}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default ComplaintForm;
