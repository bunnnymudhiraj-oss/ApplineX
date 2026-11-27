import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { Wrench, Mail, Lock, Eye, EyeOff, ArrowLeft, CheckCircle2, ShieldCheck, UserCheck } from 'lucide-react';

const TechnicianLogin = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { user, isAuthenticated, login, logout } = useAuth();
  const { addToast } = useNotification();
  const navigate = useNavigate();

  // If already logged in as technician
  if (isAuthenticated && user?.role === 'technician') {
    return (
      <div style={{
        minHeight: '80vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '3rem 1.5rem',
        backgroundColor: 'var(--bg-main)'
      }}>
        <div style={{ width: '100%', maxWidth: '440px', textAlign: 'center' }} className="app-card">
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            backgroundColor: '#FFEDD5',
            color: '#EA580C',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 1.25rem'
          }}>
            <Wrench size={32} />
          </div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0F172A', marginBottom: '0.4rem' }}>
            Technician Active Session
          </h2>
          <p style={{ fontSize: '0.86rem', color: '#64748B', marginBottom: '1.5rem' }}>
            You are signed in as Certified Field Technician <strong>{user.first_name || user.username}</strong> ({user.email}).
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <button
              onClick={() => navigate('/technician/dashboard')}
              className="btn btn-primary btn-block btn-lg"
              style={{ justifyContent: 'center', backgroundColor: '#EA580C', borderColor: '#EA580C' }}
            >
              Go to Technician Workspace
            </button>
            <button
              onClick={() => {
                logout();
                addToast('Logged out from Technician session.', 'info');
              }}
              className="btn btn-secondary btn-block"
              style={{ justifyContent: 'center' }}
            >
              Sign Out / Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    const result = await login(email, password);
    setIsSubmitting(false);

    if (result.success) {
      if (result.user.role !== 'technician' && result.user.role !== 'admin' && !result.user.is_superuser) {
        logout();
        addToast('Access denied: This portal is exclusively for field technicians.', 'error');
        return;
      }
      addToast(`Welcome, Technician ${result.user.first_name || result.user.username}!`, 'success');
      navigate('/technician/dashboard');
    } else {
      addToast(result.error || 'Invalid credentials or technician access revoked.', 'error');
    }
  };

  const handleQuickFill = (techEmail) => {
    setEmail(techEmail);
    setPassword('Technician@123');
    addToast(`Filled demo technician credentials for ${techEmail}`, 'info');
  };

  return (
    <div style={{
      minHeight: '85vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '3rem 1.5rem',
      backgroundColor: 'var(--bg-main)'
    }}>
      <div style={{ width: '100%', maxWidth: '440px' }}>
        
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '16px',
            background: 'linear-gradient(135deg, #EA580C 0%, #F97316 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 1rem',
            boxShadow: '0 8px 24px rgba(234, 88, 12, 0.25)'
          }}>
            <Wrench size={28} />
          </div>
          <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--navy-primary)', letterSpacing: '0.04em' }}>
            APPLINEX TECHNICIAN
          </h1>
          <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
            Field Service & Work Orders Gateway
          </div>
        </div>

        {/* Card */}
        <div className="app-card" style={{ padding: '2.25rem', borderTop: '4px solid #EA580C' }}>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Technician Email or Username</label>
              <div style={{ position: 'relative' }}>
                <Mail size={17} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  className="form-control"
                  placeholder="tech.ramesh@applinex.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ paddingLeft: '2.4rem' }}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Password</label>
              <div style={{ position: 'relative' }}>
                <Lock size={17} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="form-control"
                  placeholder="Enter Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ paddingLeft: '2.4rem', paddingRight: '2.4rem' }}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: '#94A3B8',
                    cursor: 'pointer'
                  }}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary btn-block btn-lg"
              style={{ marginTop: '1rem', marginBottom: '0.75rem', backgroundColor: '#EA580C', borderColor: '#EA580C' }}
            >
              {isSubmitting ? 'Authenticating...' : 'Technician Login'}
            </button>

            <div style={{ marginBottom: '1.25rem' }}>
              <div style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 600, textTransform: 'uppercase', marginBottom: '6px', textAlign: 'center' }}>
                Quick Fill Certified Field Technicians
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => handleQuickFill('tech.ramesh@applinex.com')}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.76rem', padding: '0.45rem', backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', color: '#1E293B', justifyContent: 'center' }}
                >
                  Tech A (Ramesh)
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickFill('tech.suresh@applinex.com')}
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.76rem', padding: '0.45rem', backgroundColor: '#F8FAFC', border: '1px solid #CBD5E1', color: '#1E293B', justifyContent: 'center' }}
                >
                  Tech B (Suresh)
                </button>
              </div>
            </div>
          </form>

          <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '1rem', textAlign: 'center', fontSize: '0.82rem', color: '#64748B' }}>
            Looking for customer rental portal?{' '}
            <Link to="/login" style={{ fontWeight: 600, color: 'var(--blue-primary)' }}>
              Customer Login
            </Link>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginTop: '1.5rem' }}>
          <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', color: '#64748B' }}>
            <ArrowLeft size={16} /> Back to Home
          </Link>
        </div>

      </div>
    </div>
  );
};

export default TechnicianLogin;
