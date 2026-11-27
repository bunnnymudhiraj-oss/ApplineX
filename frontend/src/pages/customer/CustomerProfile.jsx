import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import {
  User as UserIcon,
  Mail,
  Phone,
  MapPin,
  Building,
  Check,
  Camera,
  UploadCloud,
  Sparkles,
  Trash2,
  ExternalLink,
  Edit3,
  Calendar,
  Shield,
  ShieldCheck,
  Clock,
  Lock,
  ArrowLeft,
  X,
  Save,
  CheckCircle,
  AlertCircle,
  Hash
} from 'lucide-react';

const PRESET_AVATARS = [
  { id: 'av1', label: 'Priya (Tech)', url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=240&auto=format&fit=crop&q=80' },
  { id: 'av2', label: 'Rahul (Exec)', url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=240&auto=format&fit=crop&q=80' },
  { id: 'av3', label: 'Ananya (Design)', url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=240&auto=format&fit=crop&q=80' },
  { id: 'av4', label: 'Arjun (Engineer)', url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=240&auto=format&fit=crop&q=80' },
  { id: 'av5', label: 'Neha (Creative)', url: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=240&auto=format&fit=crop&q=80' },
  { id: 'av6', label: 'Vikram (Analyst)', url: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=240&auto=format&fit=crop&q=80' },
  { id: 'av7', label: 'Sneha (Leader)', url: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=240&auto=format&fit=crop&q=80' },
  { id: 'av8', label: 'Kabir (Finance)', url: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=240&auto=format&fit=crop&q=80' },
];

const formatDate = (dateString, includeTime = false) => {
  if (!dateString) return 'Active Member';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    const options = {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {})
    };
    return d.toLocaleDateString('en-US', options);
  } catch {
    return dateString;
  }
};

const CustomerProfile = () => {
  const { user, updateProfile, uploadAvatar, refreshUser } = useAuth();
  const { addToast } = useNotification();
  const fileInputRef = useRef(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // Mode state: false = View Profile mode, true = Edit Profile mode
  const [isEditing, setIsEditing] = useState(() => searchParams.get('edit') === 'true');
  const [fetchingFresh, setFetchingFresh] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingPic, setUploadingPic] = useState(false);
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [validationErrors, setValidationErrors] = useState({});

  // Editable Form Data State
  const [formData, setFormData] = useState({
    first_name: user?.first_name || '',
    last_name: user?.last_name || '',
    phone: user?.phone || '',
    address: user?.address || '',
    city: user?.city || '',
    postal_code: user?.postal_code || '',
    profile_image: user?.profile_image || '',
  });

  // Fetch freshest profile from backend database on mount
  useEffect(() => {
    let isMounted = true;
    if (refreshUser) {
      setFetchingFresh(true);
      refreshUser()
        .then((freshUser) => {
          if (isMounted && freshUser) {
            setFormData({
              first_name: freshUser.first_name || '',
              last_name: freshUser.last_name || '',
              phone: freshUser.phone || '',
              address: freshUser.address || '',
              city: freshUser.city || '',
              postal_code: freshUser.postal_code || '',
              profile_image: freshUser.profile_image || '',
            });
          }
        })
        .finally(() => {
          if (isMounted) setFetchingFresh(false);
        });
    }
    return () => {
      isMounted = false;
    };
  }, []);

  // Sync formData whenever user object updates from outside
  useEffect(() => {
    if (user && !isEditing) {
      setFormData({
        first_name: user.first_name || '',
        last_name: user.last_name || '',
        phone: user.phone || '',
        address: user.address || '',
        city: user.city || '',
        postal_code: user.postal_code || '',
        profile_image: user.profile_image || '',
      });
    }
  }, [user, isEditing]);

  const toggleEditMode = (enable) => {
    setIsEditing(enable);
    setValidationErrors({});
    if (enable) {
      setSearchParams({ edit: 'true' });
    } else {
      setSearchParams({});
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (validationErrors[name]) {
      setValidationErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const handleSelectPreset = (url) => {
    setFormData((prev) => ({ ...prev, profile_image: url }));
    addToast('Preset avatar selected. Click "Save Changes" to apply.', 'info');
  };

  const handleClearPhoto = () => {
    setFormData((prev) => ({ ...prev, profile_image: '' }));
    addToast('Profile photo cleared. Default monogram initials will be used.', 'info');
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      addToast('Please select a valid image file (JPG, PNG, WEBP).', 'error');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      addToast('Image file size exceeds the 5MB limit.', 'error');
      return;
    }

    setUploadingPic(true);
    try {
      const res = await uploadAvatar(file);
      if (res.success) {
        setFormData((prev) => ({ ...prev, profile_image: res.profile_image }));
        addToast('Profile picture uploaded successfully!', 'success');
      } else {
        addToast(res.error || 'Failed to upload photo.', 'error');
      }
    } catch {
      addToast('An error occurred during picture upload.', 'error');
    } finally {
      setUploadingPic(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCancel = () => {
    // Revert form data cleanly to current user data
    setFormData({
      first_name: user?.first_name || '',
      last_name: user?.last_name || '',
      phone: user?.phone || '',
      address: user?.address || '',
      city: user?.city || '',
      postal_code: user?.postal_code || '',
      profile_image: user?.profile_image || '',
    });
    setValidationErrors({});
    setShowUrlInput(false);
    toggleEditMode(false);
    addToast('Changes discarded.', 'info');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Client-side field validations
    const errors = {};
    if (!formData.first_name?.trim()) {
      errors.first_name = 'First name is required.';
    }
    if (!formData.last_name?.trim()) {
      errors.last_name = 'Last name is required.';
    }
    if (formData.phone && formData.phone.trim().length > 0 && formData.phone.trim().length < 8) {
      errors.phone = 'Please provide a valid contact phone number (at least 8 digits).';
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      addToast('Please correct the highlighted errors before saving.', 'error');
      return;
    }

    setSaving(true);
    try {
      const res = await updateProfile(formData);
      if (res.success) {
        addToast('Profile updated successfully!', 'success');
        toggleEditMode(false);
      } else {
        addToast(res.error || 'Failed to update profile.', 'error');
      }
    } catch {
      addToast('An unexpected error occurred while saving profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const activePhoto = isEditing ? (formData.profile_image || user?.profile_image) : user?.profile_image;
  const fullName = `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || user?.username || 'User';

  const getRoleBadge = (role) => {
    switch (role) {
      case 'admin':
        return {
          label: 'System Administrator',
          color: '#4F46E5',
          bg: '#EEF2FF',
          border: '#C7D2FE',
          icon: <Shield size={14} color="#4F46E5" />
        };
      case 'support':
        return {
          label: 'Support Specialist',
          color: '#059669',
          bg: '#ECFDF5',
          border: '#A7F3D0',
          icon: <ShieldCheck size={14} color="#059669" />
        };
      case 'technician':
        return {
          label: 'Field Technician',
          color: '#EA580C',
          bg: '#FFF7ED',
          border: '#FED7AA',
          icon: <ShieldCheck size={14} color="#EA580C" />
        };
      default:
        return {
          label: 'Verified Customer Account',
          color: '#1E60D5',
          bg: '#EEF4FF',
          border: '#C7DCFF',
          icon: <CheckCircle size={14} color="#1E60D5" />
        };
    }
  };

  const roleInfo = getRoleBadge(user?.role);

  return (
    <div style={{ backgroundColor: 'var(--bg-main)', minHeight: '82vh', padding: '2rem 0 4rem' }}>
      <div className="container-custom" style={{ maxWidth: '880px' }}>
        
        {/* Top Header & Breadcrumb */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.75rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <UserIcon size={14} />
              {user?.role === 'admin' ? 'ADMIN WORKSPACE' : user?.role === 'support' ? 'SUPPORT DESK' : user?.role === 'technician' ? 'TECHNICIAN PORTAL' : 'CUSTOMER ACCOUNT'}
            </div>
            <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--navy-primary)', marginTop: '4px', marginBottom: '4px' }}>
              {isEditing ? 'Edit Profile & Settings' : 'User Profile'}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
              {isEditing
                ? 'Update your personal name, contact telephone, delivery address, and profile picture.'
                : 'View your account credentials, verified contact details, delivery address, and account standing.'}
            </p>
          </div>

          {/* Action Button: Edit Profile vs Back to View */}
          <div>
            {isEditing ? (
              <button
                type="button"
                onClick={handleCancel}
                className="btn btn-outline"
                style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.88rem', fontWeight: 600 }}
              >
                <ArrowLeft size={16} /> Back to View Profile
              </button>
            ) : (
              <button
                type="button"
                onClick={() => toggleEditMode(true)}
                className="btn btn-primary"
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.92rem', fontWeight: 700, padding: '0.65rem 1.4rem', boxShadow: '0 4px 14px rgba(30, 96, 213, 0.28)' }}
              >
                <Edit3 size={17} /> Edit Profile
              </button>
            )}
          </div>
        </div>

        {/* Main Card */}
        <div className="app-card" style={{ padding: '2.25rem', borderRadius: '16px', boxShadow: '0 8px 30px rgba(11, 25, 44, 0.06)', border: '1px solid var(--border-light)' }}>
          
          {/* Header Banner & Avatar Hero */}
          <div style={{
            background: 'linear-gradient(135deg, #0B192C 0%, #142C4E 50%, #1E3A63 100%)',
            borderRadius: '12px',
            padding: '1.75rem',
            color: '#FFFFFF',
            position: 'relative',
            marginBottom: '2rem',
            boxShadow: '0 8px 24px rgba(11, 25, 44, 0.12)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
              
              {/* Avatar Frame with Fallback Monogram */}
              <div style={{ position: 'relative' }}>
                <div style={{
                  width: '96px',
                  height: '96px',
                  borderRadius: '50%',
                  background: activePhoto ? '#FFFFFF' : 'linear-gradient(135deg, #1E60D5 0%, #00C4FF 100%)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '2.4rem',
                  fontWeight: 800,
                  overflow: 'hidden',
                  border: '3px solid #FFFFFF',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
                }}>
                  {activePhoto ? (
                    <img
                      src={activePhoto}
                      alt={fullName}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      onError={(e) => {
                        e.target.style.display = 'none';
                      }}
                    />
                  ) : (
                    user?.first_name ? user.first_name[0].toUpperCase() : (user?.username ? user.username[0].toUpperCase() : 'U')
                  )}
                </div>

                {isEditing && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Change Photo"
                    style={{
                      position: 'absolute',
                      bottom: '0px',
                      right: '0px',
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--blue-primary)',
                      color: '#FFFFFF',
                      border: '2px solid #FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
                      transition: 'transform 150ms ease',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.transform = 'scale(1.1)'}
                    onMouseLeave={(e) => e.currentTarget.style.transform = 'scale(1)'}
                  >
                    <Camera size={16} />
                  </button>
                )}
              </div>

              {/* Identity Summary */}
              <div style={{ flex: 1, minWidth: '240px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                  <h2 style={{ fontSize: '1.65rem', fontWeight: 800, color: '#FFFFFF', margin: 0 }}>
                    {fullName}
                  </h2>
                  <span style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.2rem 0.65rem',
                    borderRadius: '20px',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    backgroundColor: roleInfo.bg,
                    color: roleInfo.color,
                    border: `1px solid ${roleInfo.border}`
                  }}>
                    {roleInfo.icon}
                    {roleInfo.label}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.88rem', color: '#CBD5E1', marginTop: '6px' }}>
                  <Mail size={14} color="#00C4FF" />
                  <span>{user?.email}</span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginTop: '10px', fontSize: '0.8rem', color: '#94A3B8', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Calendar size={13} color="#CBD5E1" />
                    <span>Member since <strong>{formatDate(user?.created_at)}</strong></span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Clock size={13} color="#CBD5E1" />
                    <span>Status: <strong style={{ color: '#10B981' }}>Active Account</strong></span>
                  </div>
                </div>
              </div>

              {/* View Mode Edit Quick Button */}
              {!isEditing && (
                <div>
                  <button
                    type="button"
                    onClick={() => toggleEditMode(true)}
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.15)',
                      backdropFilter: 'blur(8px)',
                      color: '#FFFFFF',
                      border: '1px solid rgba(255, 255, 255, 0.25)',
                      borderRadius: '8px',
                      padding: '0.55rem 1rem',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.45rem',
                      cursor: 'pointer',
                      transition: 'background-color 150ms ease',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.25)'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.15)'}
                  >
                    <Edit3 size={15} /> Edit Details
                  </button>
                </div>
              )}

            </div>
          </div>

          {/* ========================================================================= */}
          {/* VIEW PROFILE MODE                                                        */}
          {/* ========================================================================= */}
          {!isEditing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.75rem' }}>
              
              {/* Section 1: Personal & Contact Information */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-light)' }}>
                  <UserIcon size={18} color="var(--blue-primary)" />
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy-primary)', margin: 0 }}>
                    Personal & Contact Information
                  </h3>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
                  
                  {/* Full Name */}
                  <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Full Name
                    </div>
                    <div style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--navy-primary)', marginTop: '4px' }}>
                      {fullName}
                    </div>
                  </div>

                  {/* Email Address */}
                  <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Email Address
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.7rem', color: '#059669', fontWeight: 600 }}>
                        <Lock size={11} /> Primary ID
                      </span>
                    </div>
                    <div style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--navy-primary)', marginTop: '4px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {user?.email || 'N/A'}
                    </div>
                  </div>

                  {/* Phone Number */}
                  <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Contact Phone
                    </div>
                    <div style={{ fontSize: '0.98rem', fontWeight: 700, color: user?.phone ? 'var(--navy-primary)' : '#94A3B8', marginTop: '4px' }}>
                      {user?.phone ? (
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Phone size={14} color="var(--blue-primary)" /> {user.phone}
                        </span>
                      ) : (
                        <em>Not provided yet</em>
                      )}
                    </div>
                  </div>

                  {/* Account Role */}
                  <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Account Role
                    </div>
                    <div style={{ fontSize: '0.98rem', fontWeight: 700, color: roleInfo.color, marginTop: '4px', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      {roleInfo.icon} {roleInfo.label}
                    </div>
                  </div>

                </div>
              </div>

              {/* Section 2: Address & Location Details */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-light)' }}>
                  <MapPin size={18} color="var(--blue-primary)" />
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy-primary)', margin: 0 }}>
                    {user?.role === 'customer' ? 'Default Appliance Delivery Address' : 'Official Registered Address'}
                  </h3>
                </div>

                <div style={{ backgroundColor: '#F8FAFC', padding: '1.25rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.25rem' }}>
                    
                    <div style={{ gridColumn: 'span 2' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Street Address / Premises
                      </div>
                      <div style={{ fontSize: '0.95rem', color: user?.address ? 'var(--navy-primary)' : '#94A3B8', marginTop: '4px', lineHeight: 1.5, fontWeight: user?.address ? 600 : 400 }}>
                        {user?.address || <em>No street address saved yet. Click "Edit Profile" to add your address.</em>}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        City / Region
                      </div>
                      <div style={{ fontSize: '0.95rem', fontWeight: 700, color: user?.city ? 'var(--navy-primary)' : '#94A3B8', marginTop: '4px' }}>
                        {user?.city || <em>Not specified</em>}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Postal / PIN Code
                      </div>
                      <div style={{ fontSize: '0.95rem', fontWeight: 700, color: user?.postal_code ? 'var(--navy-primary)' : '#94A3B8', marginTop: '4px' }}>
                        {user?.postal_code || <em>Not specified</em>}
                      </div>
                    </div>

                  </div>
                </div>
              </div>

              {/* Section 3: Account Security & Verification Summary */}
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-light)' }}>
                  <ShieldCheck size={18} color="var(--blue-primary)" />
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy-primary)', margin: 0 }}>
                    Account Security & Verification
                  </h3>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
                  
                  {/* Account Creation Date */}
                  <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Account Created
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-primary)', marginTop: '4px' }}>
                      {formatDate(user?.created_at, true)}
                    </div>
                  </div>

                  {/* KYC Verification Status */}
                  <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      KYC Verification
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 700, marginTop: '4px' }}>
                      {user?.kyc_status === 'verified' ? (
                        <span style={{ color: '#059669', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <CheckCircle size={15} /> Verified Customer
                        </span>
                      ) : user?.kyc_status === 'pending' ? (
                        <span style={{ color: '#D97706', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Clock size={15} /> Verification Pending
                        </span>
                      ) : user?.kyc_status === 'rejected' ? (
                        <span style={{ color: '#DC2626', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <AlertCircle size={15} /> Action Required
                        </span>
                      ) : (
                        <span style={{ color: '#64748B', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Shield size={15} /> Standard Profile
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Authentication Mode */}
                  <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Security Protocol
                    </div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-primary)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Lock size={14} color="#059669" /> SimpleJWT Encrypted
                    </div>
                  </div>

                </div>
              </div>

              {/* Bottom Quick Edit Trigger */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '1rem', borderTop: '1px solid var(--border-light)' }}>
                <button
                  type="button"
                  onClick={() => toggleEditMode(true)}
                  className="btn btn-primary"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, padding: '0.7rem 1.75rem' }}
                >
                  <Edit3 size={16} /> Edit Profile
                </button>
              </div>

            </div>
          ) : (
            /* ========================================================================= */
            /* EDIT PROFILE MODE                                                         */
            /* ========================================================================= */
            <form onSubmit={handleSubmit}>
              
              {/* Avatar Modification Panel */}
              <div style={{
                backgroundColor: '#F8FAFC',
                borderRadius: '12px',
                padding: '1.5rem',
                marginBottom: '2rem',
                border: '1px solid var(--border-light)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.92rem', fontWeight: 700, color: 'var(--navy-primary)' }}>
                      <Camera size={16} color="var(--blue-primary)" />
                      Change Profile Picture
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '2px' }}>
                      Upload an image file from your computer, choose a preset avatar, or provide an image link.
                    </div>
                  </div>

                  {/* Upload and Clear Buttons */}
                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept="image/*"
                      style={{ display: 'none' }}
                    />
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingPic}
                      style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: 600 }}
                    >
                      <UploadCloud size={15} />
                      {uploadingPic ? 'Uploading...' : 'Upload Image File'}
                    </button>

                    {formData.profile_image && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={handleClearPhoto}
                        style={{ color: '#EF4444', borderColor: '#FCA5A5', display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem' }}
                        title="Remove custom photo and use initials monogram"
                      >
                        <Trash2 size={14} /> Remove Photo
                      </button>
                    )}
                  </div>
                </div>

                {/* Preset Avatars Gallery */}
                <div style={{ marginTop: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#475569', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Sparkles size={14} color="#7C3AED" /> Or Select From Popular Presets:
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowUrlInput(!showUrlInput)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--blue-primary)',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.3rem'
                      }}
                    >
                      <ExternalLink size={12} />
                      {showUrlInput ? 'Hide URL input' : 'Paste custom image URL'}
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: '0.75rem' }}>
                    {PRESET_AVATARS.map((av) => {
                      const isSelected = formData.profile_image === av.url;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => handleSelectPreset(av.url)}
                          style={{
                            background: 'none',
                            border: isSelected ? '3px solid var(--blue-primary)' : '2px solid #E2E8F0',
                            borderRadius: '50%',
                            padding: '2px',
                            cursor: 'pointer',
                            transition: 'all 150ms ease',
                            width: '64px',
                            height: '64px',
                            margin: '0 auto',
                            display: 'block',
                            boxShadow: isSelected ? '0 0 12px rgba(30, 96, 213, 0.45)' : 'none',
                            transform: isSelected ? 'scale(1.08)' : 'scale(1)',
                            position: 'relative'
                          }}
                          title={av.label}
                        >
                          <img
                            src={av.url}
                            alt={av.label}
                            style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
                          />
                          {isSelected && (
                            <span style={{
                              position: 'absolute',
                              bottom: '-2px',
                              right: '-2px',
                              backgroundColor: 'var(--blue-primary)',
                              color: '#FFFFFF',
                              borderRadius: '50%',
                              width: '18px',
                              height: '18px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '10px'
                            }}>
                              ✓
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Expandable Direct Image URL Input */}
                  {showUrlInput && (
                    <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px dashed #CBD5E1' }}>
                      <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        Direct Image URL (HTTPS)
                      </label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <input
                          type="url"
                          name="profile_image"
                          className="form-control"
                          placeholder="https://example.com/my-photo.jpg"
                          value={formData.profile_image}
                          onChange={handleChange}
                          style={{ fontSize: '0.85rem' }}
                        />
                        {formData.profile_image && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setFormData({ ...formData, profile_image: '' })}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Form Input Fields */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                
                {/* First and Last Name */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600, color: 'var(--navy-primary)' }}>
                      First Name <span style={{ color: '#EF4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      name="first_name"
                      className={`form-control ${validationErrors.first_name ? 'is-invalid' : ''}`}
                      value={formData.first_name}
                      onChange={handleChange}
                      placeholder="e.g. John"
                      required
                      style={{
                        borderColor: validationErrors.first_name ? '#EF4444' : undefined,
                        backgroundColor: '#FFFFFF'
                      }}
                    />
                    {validationErrors.first_name && (
                      <div style={{ color: '#EF4444', fontSize: '0.78rem', marginTop: '4px' }}>
                        {validationErrors.first_name}
                      </div>
                    )}
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600, color: 'var(--navy-primary)' }}>
                      Last Name <span style={{ color: '#EF4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      name="last_name"
                      className={`form-control ${validationErrors.last_name ? 'is-invalid' : ''}`}
                      value={formData.last_name}
                      onChange={handleChange}
                      placeholder="e.g. Doe"
                      required
                      style={{
                        borderColor: validationErrors.last_name ? '#EF4444' : undefined,
                        backgroundColor: '#FFFFFF'
                      }}
                    />
                    {validationErrors.last_name && (
                      <div style={{ color: '#EF4444', fontSize: '0.78rem', marginTop: '4px' }}>
                        {validationErrors.last_name}
                      </div>
                    )}
                  </div>
                </div>

                {/* Email (Read-Only) & Phone */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
                  
                  {/* Read-only Email Field */}
                  <div className="form-group" style={{ margin: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                      <label className="form-label" style={{ margin: 0, fontWeight: 600, color: 'var(--navy-primary)' }}>
                        Email Address
                      </label>
                      <span style={{ fontSize: '0.72rem', color: '#64748B', display: 'flex', alignItems: 'center', gap: '3px' }}>
                        <Lock size={11} /> Read-only
                      </span>
                    </div>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="email"
                        className="form-control"
                        value={user?.email || ''}
                        readOnly
                        disabled
                        style={{
                          backgroundColor: '#F1F5F9',
                          color: '#475569',
                          cursor: 'not-allowed',
                          paddingRight: '2rem'
                        }}
                      />
                      <Lock size={15} color="#94A3B8" style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '4px' }}>
                      Email is tied to your account login and cannot be altered directly.
                    </div>
                  </div>

                  {/* Contact Phone */}
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600, color: 'var(--navy-primary)' }}>
                      Contact Phone Number
                    </label>
                    <input
                      type="tel"
                      name="phone"
                      className={`form-control ${validationErrors.phone ? 'is-invalid' : ''}`}
                      value={formData.phone}
                      onChange={handleChange}
                      placeholder="+91 98765 43210"
                      style={{
                        borderColor: validationErrors.phone ? '#EF4444' : undefined,
                        backgroundColor: '#FFFFFF'
                      }}
                    />
                    {validationErrors.phone ? (
                      <div style={{ color: '#EF4444', fontSize: '0.78rem', marginTop: '4px' }}>
                        {validationErrors.phone}
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '4px' }}>
                        Used for delivery updates, service visits, and billing alerts.
                      </div>
                    )}
                  </div>

                </div>

                {/* Street Address */}
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontWeight: 600, color: 'var(--navy-primary)' }}>
                    {user?.role === 'customer' ? 'Default Delivery Street Address' : 'Office / Contact Street Address'}
                  </label>
                  <textarea
                    name="address"
                    rows="3"
                    className="form-control"
                    value={formData.address}
                    onChange={handleChange}
                    placeholder="Flat / House Number, Apartment Complex / Building Name, Street / Locality, Landmark"
                    style={{ backgroundColor: '#FFFFFF', resize: 'vertical' }}
                  />
                  <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '4px' }}>
                    Complete delivery address ensures timely dispatch and technician installations.
                  </div>
                </div>

                {/* City and Postal Code */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600, color: 'var(--navy-primary)' }}>
                      City / Metropolitan Area
                    </label>
                    <input
                      type="text"
                      name="city"
                      className="form-control"
                      value={formData.city}
                      onChange={handleChange}
                      placeholder="e.g. Bangalore"
                      style={{ backgroundColor: '#FFFFFF' }}
                    />
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" style={{ fontWeight: 600, color: 'var(--navy-primary)' }}>
                      Postal / PIN Code
                    </label>
                    <input
                      type="text"
                      name="postal_code"
                      className="form-control"
                      value={formData.postal_code}
                      onChange={handleChange}
                      placeholder="e.g. 560038"
                      style={{ backgroundColor: '#FFFFFF' }}
                    />
                  </div>
                </div>

              </div>

              {/* Action Buttons: Cancel and Save Changes */}
              <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: '0.85rem',
                marginTop: '2rem',
                paddingTop: '1.5rem',
                borderTop: '1px solid var(--border-light)',
                flexWrap: 'wrap'
              }}>
                <button
                  type="button"
                  onClick={handleCancel}
                  disabled={saving || uploadingPic}
                  className="btn btn-outline btn-lg"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: '120px' }}
                >
                  <X size={17} /> Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving || uploadingPic}
                  className="btn btn-primary btn-lg"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    minWidth: '160px',
                    boxShadow: '0 4px 14px rgba(30, 96, 213, 0.3)'
                  }}
                >
                  <Save size={18} />
                  {saving ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>

            </form>
          )}

        </div>

      </div>
    </div>
  );
};

export default CustomerProfile;
