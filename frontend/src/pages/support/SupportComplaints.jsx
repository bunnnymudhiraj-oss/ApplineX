import React, { useState, useEffect, useMemo } from 'react';
import { supportApi } from '../../services/api';
import { useNotification } from '../../context/NotificationContext';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import SkeletonLoader from '../../components/common/SkeletonLoader';
import { AlertTriangle, Search, CheckCircle2, ShieldAlert, Filter, X } from 'lucide-react';

const SupportComplaints = () => {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [status, setStatus] = useState('investigating');
  const [actionNotes, setActionNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { addToast } = useNotification();

  const fetchComplaints = () => {
    setLoading(true);
    supportApi.getComplaints()
      .then((res) => {
        setComplaints(res.data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchComplaints();
  }, []);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      if (statusFilter !== 'all' && c.status?.toLowerCase() !== statusFilter.toLowerCase()) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const cId = c.complaint_id?.toLowerCase() || '';
      const name = c.customer_name?.toLowerCase() || '';
      const email = c.customer_email?.toLowerCase() || '';
      const rCode = c.rental_code?.toLowerCase() || '';
      const appName = c.appliance_name?.toLowerCase() || '';
      const issue = (c.issue || c.subject || '')?.toLowerCase();
      const desc = (c.description || '')?.toLowerCase();
      return (
        cId.includes(q) ||
        name.includes(q) ||
        email.includes(q) ||
        rCode.includes(q) ||
        appName.includes(q) ||
        issue.includes(q) ||
        desc.includes(q)
      );
    });
  }, [complaints, searchQuery, statusFilter]);

  const handleOpenAction = (c) => {
    setSelectedComplaint(c);
    setStatus(c.status === 'logged' ? 'investigating' : c.status);
    setActionNotes(c.action_taken || '');
    setModalOpen(true);
  };

  const handleResolveSubmit = async (e) => {
    e.preventDefault();
    if (!selectedComplaint) return;

    setSubmitting(true);
    try {
      await supportApi.resolveComplaint(selectedComplaint.id, {
        status,
        action_taken: actionNotes,
      });
      setSubmitting(false);
      setModalOpen(false);
      addToast('Complaint resolution updated.', 'success');
      fetchComplaints();
    } catch (err) {
      setSubmitting(false);
      const errMsg = err.response?.data?.error || err.response?.data?.detail || 'Failed to update complaint.';
      addToast(errMsg, 'error');
    }
  };

  return (
    <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* Header */}
      <div>
        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          SERVICE ESCALATIONS
        </div>
        <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--navy-primary)', marginTop: '2px' }}>
          Customer Complaints Desk
        </h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '2px' }}>
          Investigate delivery discrepancies, technician delays, or equipment faults reported by customers.
        </p>
      </div>

      {/* Search & Filter Bar */}
      {complaints.length > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          backgroundColor: '#FFFFFF',
          padding: '0.85rem 1.25rem',
          borderRadius: '12px',
          border: '1px solid var(--border-light)',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
          flexWrap: 'wrap'
        }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search by Complaint ID, Customer name, Email, Rental Code, or Issue..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-control"
              style={{
                paddingLeft: '2.4rem',
                fontSize: '0.88rem',
                backgroundColor: '#F8FAFC'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#94A3B8',
                  cursor: 'pointer',
                  padding: 0
                }}
                title="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Filter size={15} color="#64748B" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-control"
              style={{ fontSize: '0.85rem', width: 'auto', minWidth: '150px' }}
            >
              <option value="all">All Statuses</option>
              <option value="logged">Logged</option>
              <option value="investigating">Investigating</option>
              <option value="resolved">Resolved</option>
              <option value="escalated">Escalated</option>
            </select>
          </div>

          <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>
            Showing {filteredComplaints.length} of {complaints.length} complaints
          </div>
        </div>
      )}

      {/* Table Card */}
      <div className="app-card" style={{ padding: '1.5rem' }}>
        {loading ? (
          <SkeletonLoader count={4} height="80px" />
        ) : complaints.length === 0 ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94A3B8' }}>
            No complaints logged in the system.
          </div>
        ) : filteredComplaints.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center' }}>
            <div style={{ width: '50px', height: '50px', borderRadius: '50%', backgroundColor: '#FEF2F2', color: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
              <Search size={24} />
            </div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.25rem' }}>
              No Complaints Match Search
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1rem' }}>
              No complaints found for "{searchQuery}" under the selected status filter.
            </p>
            <button
              type="button"
              onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}
              className="btn btn-outline btn-sm"
            >
              Reset Search Filters
            </button>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Complaint ID</th>
                  <th>Customer</th>
                  <th>Rental / Appliance</th>
                  <th>Issue / Subject</th>
                  <th>Status</th>
                  <th>Date Logged</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredComplaints.map((c) => (
                  <tr key={c.id}>
                    <td><strong style={{ color: 'var(--navy-primary)' }}>{c.complaint_id}</strong></td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.customer_name || 'Customer'}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{c.customer_email}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--blue-primary)', fontSize: '0.82rem' }}>{c.rental_code || 'N/A'}</div>
                      <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{c.appliance_name}</div>
                    </td>
                    <td style={{ fontWeight: 600, color: 'var(--navy-primary)', fontSize: '0.85rem' }}>{c.issue || c.subject}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td style={{ fontSize: '0.8rem', color: '#64748B' }}>{new Date(c.created_at).toLocaleDateString()}</td>
                    <td>
                      <button
                        onClick={() => handleOpenAction(c)}
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '0.3rem 0.65rem', fontSize: '0.75rem' }}
                      >
                        Action
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      {selectedComplaint && (
        <Modal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={`Escalation Action: ${selectedComplaint.complaint_id}`}
          subtitle={`Issue: ${selectedComplaint.issue || selectedComplaint.subject}`}
          maxWidth="600px"
        >
          <div style={{ fontSize: '0.88rem' }}>
            <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-light)', marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.75rem', color: '#64748B', marginBottom: '4px' }}>
                Customer Statement:
              </div>
              <p style={{ color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                {selectedComplaint.description || 'No additional statement provided.'}
              </p>
            </div>

            <form onSubmit={handleResolveSubmit}>
              <div className="form-group">
                <label className="form-label">Escalation Status</label>
                <select
                  className="form-control"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="logged">Logged</option>
                  <option value="investigating">Investigating</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Action Taken / Resolution Summary</label>
                <textarea
                  className="form-control"
                  rows="4"
                  value={actionNotes}
                  onChange={(e) => setActionNotes(e.target.value)}
                  placeholder="e.g. Technician dispatched for inspection and refund issued..."
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button type="button" onClick={() => setModalOpen(false)} className="btn btn-secondary">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btn btn-primary">
                  {submitting ? 'Saving...' : 'Update Escalation'}
                </button>
              </div>
            </form>
          </div>
        </Modal>
      )}

    </div>
  );
};

export default SupportComplaints;
