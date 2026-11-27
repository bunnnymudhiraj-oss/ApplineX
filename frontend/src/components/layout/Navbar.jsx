import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useNotification } from '../../context/NotificationContext';
import { useWishlist } from '../../context/WishlistContext';
import { appliancesApi } from '../../services/api';
import { 
  ShieldCheck, 
  Bell, 
  User as UserIcon, 
  LogOut, 
  Menu, 
  X, 
  Package, 
  LayoutDashboard, 
  CreditCard, 
  Sparkles, 
  Headphones, 
  ChevronDown,
  Search,
  TrendingUp,
  Heart,
  Layers,
  Bot,
  ArrowRight,
  Trash2,
  Wrench,
  Home,
  Boxes,
  Warehouse,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';

const ALL_PROJECT_MODULES = [
  // Public & Catalog
  { name: 'Appliances Catalog', subtitle: 'Browse & rent premium appliances', path: '/appliances', icon: Package, category: 'Catalog', tags: ['fridge', 'ac', 'washer', 'dryer', 'cooler', 'purifier', 'rent', 'catalog', 'appliance'] },
  { name: 'AI Rental Concierge', subtitle: 'Live chat assistant for search & orders', path: '/ai-assistant', icon: Bot, category: 'Smart AI', tags: ['ai', 'chat', 'bot', 'assistant', 'concierge', 'help', 'ask'] },
  { name: 'AI Recommendation Advisor', subtitle: 'Personalized appliance finder questionnaire', path: '/recommendations', icon: Sparkles, category: 'Smart AI', tags: ['recommend', 'advisor', 'quiz', 'smart', 'ai', 'layout'] },
  
  // Customer Portal
  { name: 'Customer Dashboard', subtitle: 'My account overview & leases', path: '/dashboard', icon: LayoutDashboard, category: 'Customer Portal', tags: ['dashboard', 'home', 'account', 'customer', 'overview'] },
  { name: 'My Active Rentals', subtitle: 'Track deliveries, active leases & return requests', path: '/dashboard/rentals', icon: Layers, category: 'Customer Portal', tags: ['rentals', 'my rentals', 'active', 'orders', 'track', 'return', 'lease'] },
  { name: 'Billing & Invoices', subtitle: 'Payment history, invoices & official receipts', path: '/dashboard/payments', icon: CreditCard, category: 'Customer Portal', tags: ['payments', 'billing', 'invoices', 'receipts', 'statement', 'receipt', 'pay'] },
  { name: 'Customer Support Desk', subtitle: 'Submit tickets & track problem resolutions', path: '/dashboard/support', icon: Headphones, category: 'Customer Portal', tags: ['support', 'help', 'tickets', 'complaints', 'issue', 'technician', 'service'] },
  { name: 'Customer Profile', subtitle: 'View & update personal info, address & avatar', path: '/dashboard/profile', icon: UserIcon, category: 'Customer Portal', tags: ['profile', 'user', 'address', 'phone', 'avatar', 'settings'] },

  // Admin Portal
  { name: 'Admin Command Center', subtitle: 'High-level business metrics & health', path: '/admin/dashboard', icon: LayoutDashboard, category: 'Admin Portal', tags: ['admin', 'dashboard', 'command', 'center'] },
  { name: 'Admin Inventory & Warehouses', subtitle: 'Track warehouses, stock units & serials', path: '/admin/inventory', icon: Warehouse, category: 'Admin Portal', tags: ['inventory', 'warehouse', 'stock', 'units', 'serials', 'admin'] },
  { name: 'Admin Rentals Management', subtitle: 'Approve, dispatch & review leases', path: '/admin/rentals', icon: Layers, category: 'Admin Portal', tags: ['admin', 'rentals', 'orders', 'dispatch', 'approval'] },
  { name: 'Admin Overdue Accounts', subtitle: 'Overdue recovery & late payments', path: '/admin/overdue', icon: AlertTriangle, category: 'Admin Portal', tags: ['admin', 'overdue', 'late', 'recovery', 'unpaid', 'billing'] },
  { name: 'Admin Service Visits', subtitle: 'Technician dispatch & maintenance visits', path: '/admin/service-visits', icon: Wrench, category: 'Admin Portal', tags: ['admin', 'service', 'visits', 'technician', 'repairs'] },
  { name: 'Admin Revenue Analytics', subtitle: 'Monthly recurring revenue & churn', path: '/admin/analytics', icon: TrendingUp, category: 'Admin Portal', tags: ['admin', 'analytics', 'revenue', 'charts', 'reports'] },
  { name: 'Admin AI Insights', subtitle: 'Seasonal demand forecasting model', path: '/admin/ai-insights', icon: Sparkles, category: 'Admin Portal', tags: ['admin', 'ai', 'forecast', 'demand', 'machine learning'] },
  { name: 'Admin Users & KYC', subtitle: 'Customer database, roles & verification', path: '/admin/users', icon: UserIcon, category: 'Admin Portal', tags: ['admin', 'users', 'customers', 'kyc', 'accounts'] },

  // Staff & Technician
  { name: 'Support Tickets Queue', subtitle: 'Customer inquiries & responses', path: '/support/tickets', icon: Headphones, category: 'Support Portal', tags: ['support', 'tickets', 'desk'] },
  { name: 'Support Complaints Log', subtitle: 'Escalations & dispute investigations', path: '/support/complaints', icon: AlertTriangle, category: 'Support Portal', tags: ['support', 'complaints', 'escalate'] },
  { name: 'Review Moderation Desk', subtitle: 'Customer appliance ratings & reviews', path: '/support/reviews', icon: ShieldCheck, category: 'Support Portal', tags: ['support', 'reviews', 'moderate', 'feedback'] },
  { name: 'Technician Workspace', subtitle: 'Assigned visits, installations & repairs', path: '/technician/dashboard', icon: Wrench, category: 'Technician Portal', tags: ['technician', 'jobs', 'workspace', 'repairs', 'visits'] }
];

const Navbar = () => {
  const { user, isAuthenticated, role, logout } = useAuth();
  const { 
    notifications, 
    unreadCount, 
    markAllAsRead, 
    markNotificationAsRead, 
    deleteNotification, 
    clearAllNotifications,
    clearNotificationsOnLogout
  } = useNotification();
  const { wishlistCount, setIsWishlistOpen, compareCount, setIsAiConciergeOpen } = useWishlist();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [navSearchQuery, setNavSearchQuery] = useState('');
  const [navSearchOpen, setNavSearchOpen] = useState(false);
  const [navApplianceResults, setNavApplianceResults] = useState([]);
  const [navSearching, setNavSearching] = useState(false);
  const notifRef = useRef(null);
  const profileRef = useRef(null);
  const navSearchRef = useRef(null);
  const navSearchInputRef = useRef(null);
  const navigate = useNavigate();
  const location = useLocation();

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
      if (navSearchRef.current && !navSearchRef.current.contains(event.target)) {
        setNavSearchOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  // Close dropdowns on route changes
  useEffect(() => {
    setNotifOpen(false);
    setProfileOpen(false);
    setMobileMenuOpen(false);
    setNavSearchOpen(false);
  }, [location.pathname]);

  // Live query matching appliances
  useEffect(() => {
    if (!navSearchQuery.trim()) {
      setNavApplianceResults([]);
      setNavSearching(false);
      return;
    }
    const timer = setTimeout(() => {
      setNavSearching(true);
      appliancesApi.getAppliances({ search: navSearchQuery.trim(), limit: 5 })
        .then((res) => {
          const items = res.data.results || res.data || [];
          setNavApplianceResults(items.slice(0, 5));
        })
        .catch(() => setNavApplianceResults([]))
        .finally(() => setNavSearching(false));
    }, 200);

    return () => clearTimeout(timer);
  }, [navSearchQuery]);

  // Filter project modules
  const matchedNavModules = useMemo(() => {
    if (!navSearchQuery.trim()) return [];
    const q = navSearchQuery.toLowerCase().trim();
    return ALL_PROJECT_MODULES.filter((m) =>
      m.name.toLowerCase().includes(q) ||
      m.subtitle.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.tags.some((t) => t.toLowerCase().includes(q))
    ).slice(0, 5);
  }, [navSearchQuery]);

  const handleNavSearchSubmit = (e) => {
    e.preventDefault();
    if (navSearchQuery.trim()) {
      navigate(`/appliances?search=${encodeURIComponent(navSearchQuery.trim())}`);
      setNavSearchOpen(false);
      setMobileMenuOpen(false);
    }
  };

  const handleSelectModule = (path) => {
    navigate(path);
    setNavSearchOpen(false);
    setMobileMenuOpen(false);
    setNavSearchQuery('');
  };

  const handleSelectAppliance = (id) => {
    navigate(`/appliances/${id}`);
    setNavSearchOpen(false);
    setMobileMenuOpen(false);
    setNavSearchQuery('');
  };

  const handleLogout = () => {
    setNotifOpen(false);
    setProfileOpen(false);
    setMobileMenuOpen(false);
    if (clearNotificationsOnLogout) clearNotificationsOnLogout();
    logout();
    navigate('/login');
  };

  const openCommandPalette = () => {
    window.dispatchEvent(new CustomEvent('open-command-palette'));
  };

  const isActive = (path) => location.pathname === path;

  return (
    <header style={{
      backgroundColor: 'rgba(5, 11, 20, 0.92)',
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
      borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
      position: 'sticky',
      top: 0,
      zIndex: 1000,
      boxShadow: '0 4px 30px rgba(0, 0, 0, 0.35)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', height: '74px', width: '100%', maxWidth: '1440px', margin: '0 auto', padding: '0 1.5rem' }}>
        
        {/* Brand Logo */}
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', textDecoration: 'none' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #1E60D5 0%, #00C4FF 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 20px rgba(0, 196, 255, 0.5)',
            border: '1px solid rgba(255, 255, 255, 0.2)'
          }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M12 3L3 19H8.5L12 11.5L15.5 19H21L12 3Z" fill="white" />
              <circle cx="12" cy="11.5" r="2.2" fill="#00C4FF" />
            </svg>
          </div>
          <div>
            <div style={{ fontSize: '1.45rem', fontWeight: '800', letterSpacing: '0.04em', color: '#FFFFFF', lineHeight: 1 }}>
              APPLINEX
            </div>
            <div style={{ fontSize: '0.66rem', color: '#00C4FF', letterSpacing: '0.1em', textTransform: 'uppercase', marginTop: '3px', fontWeight: 600 }}>
              Smart Living Ecosystem
            </div>
          </div>
        </Link>

        {/* Desktop Navigation Capsule Bar (Matching Reference Design) */}
        <nav 
          className="desktop-nav"
          style={{ 
            display: 'none', 
            alignItems: 'center', 
            gap: '0.35rem',
            backgroundColor: 'rgba(16, 27, 53, 0.78)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '9999px',
            padding: '4px 6px',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.35)'
          }}
        >
          {role === 'admin' ? (
            <>
              <Link 
                to="/admin/dashboard" 
                style={{ 
                  color: isActive('/admin/dashboard') ? '#00C4FF' : '#E2E8F0', 
                  fontWeight: isActive('/admin/dashboard') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  backgroundColor: isActive('/admin/dashboard') ? 'rgba(0, 196, 255, 0.15)' : 'transparent',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                Dashboard
              </Link>
              <Link 
                to="/admin/appliances" 
                style={{ 
                  color: isActive('/admin/appliances') ? '#00C4FF' : '#E2E8F0', 
                  fontWeight: isActive('/admin/appliances') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  backgroundColor: isActive('/admin/appliances') ? 'rgba(0, 196, 255, 0.15)' : 'transparent',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                Appliances
              </Link>
              <Link 
                to="/admin/rentals" 
                style={{ 
                  color: isActive('/admin/rentals') ? '#00C4FF' : '#E2E8F0', 
                  fontWeight: isActive('/admin/rentals') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  backgroundColor: isActive('/admin/rentals') ? 'rgba(0, 196, 255, 0.15)' : 'transparent',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                Rentals
              </Link>
              <Link 
                to="/admin/ai-insights" 
                style={{ 
                  color: '#C084FC', 
                  fontWeight: 600, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                <Sparkles size={15} /> AI Forecast
              </Link>
              <Link 
                to="/admin/analytics" 
                style={{ 
                  color: isActive('/admin/analytics') ? '#00C4FF' : '#E2E8F0', 
                  fontWeight: isActive('/admin/analytics') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  backgroundColor: isActive('/admin/analytics') ? 'rgba(0, 196, 255, 0.15)' : 'transparent',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                Analytics
              </Link>
              <Link 
                to="/admin/reports" 
                style={{ 
                  color: isActive('/admin/reports') ? '#00C4FF' : '#E2E8F0', 
                  fontWeight: isActive('/admin/reports') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  backgroundColor: isActive('/admin/reports') ? 'rgba(0, 196, 255, 0.15)' : 'transparent',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                Reports
              </Link>
            </>
          ) : role === 'support' ? (
            <>
              <Link 
                to="/support/dashboard" 
                style={{ 
                  color: isActive('/support/dashboard') ? '#00C4FF' : '#E2E8F0', 
                  fontWeight: isActive('/support/dashboard') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                Support Desk
              </Link>
              <Link 
                to="/support/tickets" 
                style={{ 
                  color: isActive('/support/tickets') ? '#00C4FF' : '#E2E8F0', 
                  fontWeight: isActive('/support/tickets') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                Tickets
              </Link>
              <Link 
                to="/support/complaints" 
                style={{ 
                  color: isActive('/support/complaints') ? '#00C4FF' : '#E2E8F0', 
                  fontWeight: isActive('/support/complaints') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                Complaints
              </Link>
              <Link 
                to="/support/moderation" 
                style={{ 
                  color: isActive('/support/moderation') ? '#00C4FF' : '#E2E8F0', 
                  fontWeight: isActive('/support/moderation') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                Review Moderation
              </Link>
            </>
          ) : role === 'technician' ? (
            <>
              <Link 
                to="/technician/dashboard" 
                style={{ 
                  color: isActive('/technician/dashboard') ? '#00C4FF' : '#FFFFFF', 
                  fontWeight: 600, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 1rem',
                  borderRadius: '9999px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
              >
                <Wrench size={16} color="#EA580C" /> Technician Workspace
              </Link>
              <div style={{
                backgroundColor: 'rgba(234, 88, 12, 0.15)',
                border: '1px solid rgba(234, 88, 12, 0.4)',
                color: '#FB923C',
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '0.25rem 0.65rem',
                borderRadius: '9999px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}>
                <span className="pulse-dot pulse-dot-green" /> Certified Field Specialist
              </div>
            </>
          ) : (
            <>
              {/* 1. Home Active Pill */}
              <Link 
                to="/" 
                style={{ 
                  backgroundColor: isActive('/') ? '#168BFF' : 'transparent', 
                  color: '#FFFFFF', 
                  fontWeight: isActive('/') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 1.15rem',
                  borderRadius: '9999px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  textDecoration: 'none',
                  boxShadow: isActive('/') ? '0 0 16px rgba(22, 139, 255, 0.6)' : 'none',
                  transition: 'all 150ms ease'
                }}
              >
                <Home size={15} />
                <span>Home</span>
              </Link>

              {/* 2. Appliances Catalog */}
              <Link 
                to="/appliances" 
                style={{ 
                  backgroundColor: isActive('/appliances') ? '#168BFF' : 'transparent',
                  color: isActive('/appliances') ? '#FFFFFF' : '#CBD5E1', 
                  fontWeight: isActive('/appliances') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  textDecoration: 'none',
                  boxShadow: isActive('/appliances') ? '0 0 16px rgba(22, 139, 255, 0.6)' : 'none',
                  transition: 'all 150ms ease'
                }}
                onMouseEnter={(e) => { if (!isActive('/appliances')) e.currentTarget.style.color = '#00D9FF'; }}
                onMouseLeave={(e) => { if (!isActive('/appliances')) e.currentTarget.style.color = '#CBD5E1'; }}
              >
                Appliances Catalog
              </Link>

              {/* 3. Compare with scale/layers icon */}
              <Link 
                to="/appliances/compare" 
                style={{ 
                  backgroundColor: isActive('/appliances/compare') ? '#168BFF' : 'transparent',
                  color: isActive('/appliances/compare') ? '#FFFFFF' : '#CBD5E1', 
                  fontWeight: isActive('/appliances/compare') ? 700 : 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  textDecoration: 'none',
                  boxShadow: isActive('/appliances/compare') ? '0 0 16px rgba(22, 139, 255, 0.6)' : 'none',
                  transition: 'all 150ms ease'
                }}
                onMouseEnter={(e) => { if (!isActive('/appliances/compare')) e.currentTarget.style.color = '#00D9FF'; }}
                onMouseLeave={(e) => { if (!isActive('/appliances/compare')) e.currentTarget.style.color = '#CBD5E1'; }}
              >
                <Layers size={15} color={isActive('/appliances/compare') ? '#FFFFFF' : '#00D9FF'} />
                <span>Compare</span>
                {compareCount > 0 && (
                  <span style={{
                    backgroundColor: '#00D9FF',
                    color: '#050B1D',
                    fontSize: '0.65rem',
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: '8px',
                    lineHeight: 1
                  }}>
                    {compareCount}
                  </span>
                )}
              </Link>

              {/* 4. AI Advisor */}
              <Link 
                to="/recommendations" 
                style={{ 
                  color: (isActive('/recommendations') || isActive('/dashboard/recommendations')) ? '#00D9FF' : '#C084FC', 
                  fontWeight: 600, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  borderRadius: '9999px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
                onMouseEnter={(e) => e.currentTarget.style.color = '#FFFFFF'}
                onMouseLeave={(e) => e.currentTarget.style.color = (isActive('/recommendations') || isActive('/dashboard/recommendations')) ? '#00D9FF' : '#C084FC'}
              >
                <Sparkles size={15} color="#A855F7" />
                <span>AI Advisor</span>
              </Link>

              {/* 5. Ask AI [NEW] pill */}
              <Link 
                to="/ai-assistant" 
                style={{ 
                  backgroundColor: 'rgba(168, 85, 247, 0.2)',
                  border: '1px solid rgba(168, 85, 247, 0.6)',
                  color: '#F3E8FF',
                  fontWeight: 700,
                  fontSize: '0.84rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.38rem 0.85rem',
                  borderRadius: '9999px',
                  textDecoration: 'none',
                  boxShadow: '0 0 14px rgba(168, 85, 247, 0.35)',
                  transition: 'all 150ms ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(168, 85, 247, 0.35)';
                  e.currentTarget.style.boxShadow = '0 0 20px rgba(168, 85, 247, 0.55)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(168, 85, 247, 0.2)';
                  e.currentTarget.style.boxShadow = '0 0 14px rgba(168, 85, 247, 0.35)';
                }}
              >
                <Bot size={15} color="#D946EF" />
                <span>Ask AI</span>
                <span style={{
                  fontSize: '0.62rem',
                  backgroundColor: '#00D69A',
                  color: '#050B1D',
                  padding: '1px 6px',
                  borderRadius: '9999px',
                  fontWeight: 800,
                  letterSpacing: '0.04em'
                }}>
                  NEW
                </span>
              </Link>

              {/* 6. Why Rent */}
              <a 
                href="/#why-applinex" 
                style={{ 
                  color: '#A9B8D0', 
                  fontWeight: 500, 
                  fontSize: '0.88rem',
                  padding: '0.45rem 0.95rem',
                  textDecoration: 'none',
                  transition: 'color var(--transition-fast)'
                }}
                onMouseEnter={(e) => e.currentTarget.style.color = '#FFFFFF'}
                onMouseLeave={(e) => e.currentTarget.style.color = '#A9B8D0'}
              >
                Why Rent
              </a>
            </>
          )}
        </nav>

        {/* Action Controls & Authentication Area */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          
          {/* Global Universal Search Bar */}
          <div ref={navSearchRef} style={{ position: 'relative' }} className="desktop-search-container">
            <form onSubmit={handleNavSearchSubmit} style={{ margin: 0 }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                backgroundColor: navSearchOpen ? '#0F223D' : 'rgba(255, 255, 255, 0.08)',
                border: navSearchOpen ? '1px solid #00C4FF' : '1px solid rgba(255, 255, 255, 0.18)',
                borderRadius: '9999px',
                padding: '0.4rem 0.65rem 0.4rem 0.85rem',
                width: navSearchOpen ? '320px' : '230px',
                transition: 'all 200ms ease',
                boxShadow: navSearchOpen ? '0 0 16px rgba(0, 196, 255, 0.28)' : 'none',
              }}>
                <Search size={15} color="#00C4FF" style={{ flexShrink: 0, marginRight: '0.45rem' }} />
                <input
                  ref={navSearchInputRef}
                  type="text"
                  placeholder="Search appliances, pages..."
                  value={navSearchQuery}
                  onChange={(e) => {
                    setNavSearchQuery(e.target.value);
                    if (!navSearchOpen) setNavSearchOpen(true);
                  }}
                  onFocus={() => setNavSearchOpen(true)}
                  style={{
                    border: 'none',
                    outline: 'none',
                    backgroundColor: 'transparent',
                    color: '#FFFFFF',
                    fontSize: '0.82rem',
                    width: '100%',
                    fontWeight: 500
                  }}
                />
                {navSearchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setNavSearchQuery('');
                      setNavApplianceResults([]);
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#94A3B8',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'flex',
                      alignItems: 'center',
                      flexShrink: 0
                    }}
                    title="Clear search query"
                  >
                    <X size={14} />
                  </button>
                ) : (
                  <kbd
                    onClick={(e) => {
                      e.stopPropagation();
                      openCommandPalette();
                    }}
                    style={{
                      fontSize: '0.64rem',
                      padding: '0.12rem 0.35rem',
                      borderRadius: '4px',
                      backgroundColor: 'rgba(255, 255, 255, 0.12)',
                      color: '#CBD5E1',
                      fontWeight: 600,
                      cursor: 'pointer',
                      flexShrink: 0,
                      userSelect: 'none'
                    }}
                    title="Open Command Palette (Ctrl+K)"
                  >
                    Ctrl K
                  </kbd>
                )}
              </div>
            </form>

            {/* Live Autocomplete Dropdown Popup */}
            {navSearchOpen && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 8px)',
                right: 0,
                width: '400px',
                maxHeight: '460px',
                overflowY: 'auto',
                backgroundColor: '#0B192C',
                border: '1px solid rgba(0, 196, 255, 0.35)',
                borderRadius: '14px',
                boxShadow: '0 20px 40px rgba(0, 0, 0, 0.65), 0 0 24px rgba(0, 196, 255, 0.15)',
                zIndex: 1100,
                padding: '0.75rem',
                color: '#FFFFFF'
              }}>
                {navSearchQuery.trim() ? (
                  <div>
                    {navSearching && (
                      <div style={{ padding: '0.4rem 0.5rem', fontSize: '0.75rem', color: '#00C4FF', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span className="pulse-dot" style={{ backgroundColor: '#00C4FF' }} /> Searching database...
                      </div>
                    )}

                    {/* Matched Appliances */}
                    {navApplianceResults.length > 0 && (
                      <div style={{ marginBottom: '0.75rem' }}>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '0.2rem 0.5rem 0.4rem' }}>
                          Appliances & Products ({navApplianceResults.length})
                        </div>
                        {navApplianceResults.map((a) => (
                          <div
                            key={a.id}
                            onClick={() => handleSelectAppliance(a.id)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.75rem',
                              padding: '0.5rem',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              transition: 'background-color 120ms ease',
                              backgroundColor: 'transparent'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                          >
                            <img
                              src={a.main_image || '/images/products/french_door_fridge_clean.jpg'}
                              alt={a.name}
                              style={{ width: '40px', height: '40px', borderRadius: '6px', objectFit: 'cover', backgroundColor: '#FFFFFF', flexShrink: 0 }}
                              onError={(e) => { e.target.style.display = 'none'; }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {a.name}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: '#94A3B8', display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '1px' }}>
                                <span>{a.category?.name || 'Appliance'}</span>
                                <span style={{ color: '#00C4FF', fontWeight: 700 }}>₹{a.monthly_rent || a.monthly_price}/mo</span>
                              </div>
                            </div>
                            <ArrowRight size={14} color="#64748B" />
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Matched Modules */}
                    {matchedNavModules.length > 0 && (
                      <div style={{ marginBottom: '0.75rem', borderTop: navApplianceResults.length > 0 ? '1px solid rgba(255, 255, 255, 0.1)' : 'none', paddingTop: navApplianceResults.length > 0 ? '0.5rem' : '0' }}>
                        <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '0.2rem 0.5rem 0.4rem' }}>
                          Project Modules & Pages ({matchedNavModules.length})
                        </div>
                        {matchedNavModules.map((m) => {
                          const IconComp = m.icon;
                          return (
                            <div
                              key={m.path}
                              onClick={() => handleSelectModule(m.path)}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.75rem',
                                padding: '0.5rem',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                transition: 'background-color 120ms ease',
                                backgroundColor: 'transparent'
                              }}
                              onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)'}
                              onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                            >
                              <div style={{ width: '32px', height: '32px', borderRadius: '6px', backgroundColor: 'rgba(0, 196, 255, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#00C4FF', flexShrink: 0 }}>
                                <IconComp size={16} />
                              </div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {m.name}
                                </div>
                                <div style={{ fontSize: '0.72rem', color: '#94A3B8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {m.subtitle}
                                </div>
                              </div>
                              <span style={{ fontSize: '0.65rem', padding: '0.15rem 0.4rem', borderRadius: '4px', backgroundColor: 'rgba(255, 255, 255, 0.08)', color: '#CBD5E1' }}>
                                {m.category}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* No matches */}
                    {navApplianceResults.length === 0 && matchedNavModules.length === 0 && !navSearching && (
                      <div style={{ padding: '1.25rem 0.75rem', textAlign: 'center', color: '#94A3B8' }}>
                        <div style={{ fontSize: '0.85rem', color: '#E2E8F0', fontWeight: 600, marginBottom: '0.25rem' }}>
                          No direct matches for "{navSearchQuery}"
                        </div>
                        <div style={{ fontSize: '0.75rem' }}>
                          Press Enter or click below to search our entire appliance catalog.
                        </div>
                      </div>
                    )}

                    {/* Action Bar Footer */}
                    <div style={{ borderTop: '1px solid rgba(255, 255, 255, 0.1)', paddingTop: '0.5rem', marginTop: '0.25rem' }}>
                      <button
                        type="button"
                        onClick={handleNavSearchSubmit}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '8px',
                          backgroundColor: 'rgba(30, 96, 213, 0.25)',
                          border: '1px solid rgba(30, 96, 213, 0.4)',
                          color: '#00C4FF',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Search size={14} /> Search catalog for "<strong>{navSearchQuery}</strong>"
                        </span>
                        <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    {/* Empty Query: Popular Searches & Modules */}
                    <div style={{ marginBottom: '0.85rem' }}>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '0.2rem 0.5rem 0.4rem' }}>
                        Popular Searches
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', padding: '0 0.5rem' }}>
                        {[
                          { label: 'Refrigerators', q: 'refrigerator' },
                          { label: 'Washing Machines', q: 'washing machine' },
                          { label: 'Air Conditioners', q: 'air conditioner' },
                          { label: 'Water Purifiers', q: 'water purifier' },
                          { label: 'Microwaves', q: 'microwave' }
                        ].map((cat) => (
                          <button
                            key={cat.q}
                            type="button"
                            onClick={() => {
                              navigate(`/appliances?search=${encodeURIComponent(cat.q)}`);
                              setNavSearchOpen(false);
                            }}
                            style={{
                              backgroundColor: 'rgba(255, 255, 255, 0.08)',
                              border: '1px solid rgba(255, 255, 255, 0.15)',
                              color: '#E2E8F0',
                              padding: '0.3rem 0.65rem',
                              borderRadius: '20px',
                              fontSize: '0.75rem',
                              fontWeight: 500,
                              cursor: 'pointer',
                              transition: 'all 120ms ease'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = 'rgba(0, 196, 255, 0.15)';
                              e.currentTarget.style.borderColor = '#00C4FF';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)';
                              e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.15)';
                            }}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '0.2rem 0.5rem 0.4rem' }}>
                        Quick Module Shortcuts
                      </div>
                      {[
                        { title: 'My Active Rentals & Tracker', path: '/dashboard/rentals', icon: Layers, note: 'Customer portal' },
                        { title: 'Billing, Invoices & Receipts', path: '/dashboard/payments', icon: CreditCard, note: 'Payment statements' },
                        { title: 'AI Rental Concierge Live Assistant', path: '/ai-assistant', icon: Bot, note: 'AI smart help' },
                        { title: 'Customer Support Desk', path: '/dashboard/support', icon: Headphones, note: 'Tickets & visits' },
                        { title: 'User Profile & Settings', path: '/profile', icon: UserIcon, note: 'Account settings' }
                      ].map((item) => {
                        const IconComp = item.icon;
                        return (
                          <div
                            key={item.path}
                            onClick={() => handleSelectModule(item.path)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '0.5rem',
                              borderRadius: '8px',
                              cursor: 'pointer',
                              backgroundColor: 'transparent'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.08)'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                              <div style={{ width: '28px', height: '28px', borderRadius: '6px', backgroundColor: 'rgba(0, 196, 255, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#00C4FF' }}>
                                <IconComp size={15} />
                              </div>
                              <div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#FFFFFF' }}>{item.title}</div>
                                <div style={{ fontSize: '0.7rem', color: '#94A3B8' }}>{item.note}</div>
                              </div>
                            </div>
                            <ArrowRight size={13} color="#64748B" />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Purple Circular Cart / Rentals Button (Matching Reference) */}
          <button
            onClick={() => navigate(isAuthenticated ? '/dashboard/rentals' : '/appliances')}
            style={{
              backgroundColor: 'rgba(168, 85, 247, 0.18)',
              border: '1px solid rgba(168, 85, 247, 0.45)',
              width: '38px',
              height: '38px',
              borderRadius: '50%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#D946EF',
              cursor: 'pointer',
              position: 'relative',
              transition: 'all 150ms ease',
              boxShadow: '0 0 12px rgba(168, 85, 247, 0.3)'
            }}
            title="My Active Rentals"
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(168, 85, 247, 0.32)';
              e.currentTarget.style.boxShadow = '0 0 18px rgba(168, 85, 247, 0.6)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(168, 85, 247, 0.18)';
              e.currentTarget.style.boxShadow = '0 0 12px rgba(168, 85, 247, 0.3)';
            }}
          >
            <Package size={17} />
          </button>

          {/* Wishlist Circular Button - Customers & Guests Only */}
          {role !== 'admin' && role !== 'support' && (
            <button
              onClick={() => setIsWishlistOpen(true)}
              style={{
                backgroundColor: 'rgba(16, 27, 53, 0.8)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: wishlistCount > 0 ? '#EF4444' : '#FFFFFF',
                cursor: 'pointer',
                position: 'relative',
                transition: 'all 150ms ease'
              }}
              title="Saved Wishlist"
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = '#00D9FF';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.18)';
              }}
            >
              <Heart size={16} fill={wishlistCount > 0 ? '#EF4444' : 'none'} />
              {wishlistCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: '-3px',
                  right: '-3px',
                  backgroundColor: '#EF4444',
                  color: '#FFFFFF',
                  fontSize: '0.65rem',
                  fontWeight: '700',
                  width: '17px',
                  height: '17px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 0 8px rgba(239, 68, 68, 0.7)'
                }}>
                  {wishlistCount}
                </span>
              )}
            </button>
          )}

          {/* Notifications Bell - Only visible when user is logged in */}
          {isAuthenticated && (
            <div ref={notifRef} style={{ position: 'relative' }}>
              <button 
                onClick={() => { setNotifOpen(!notifOpen); setProfileOpen(false); }}
              style={{
                background: notifOpen ? 'rgba(0, 196, 255, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                border: notifOpen ? '1px solid #00C4FF' : '1px solid rgba(255, 255, 255, 0.15)',
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                cursor: 'pointer',
                position: 'relative',
                transition: 'all 150ms ease'
              }}
              aria-label="Notifications"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: '-4px',
                  right: '-4px',
                  backgroundColor: '#EF4444',
                  color: '#FFFFFF',
                  fontSize: '0.68rem',
                  fontWeight: '700',
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 0 8px rgba(239, 68, 68, 0.7)'
                }}>
                  {unreadCount}
                </span>
              )}
            </button>

            {/* Notification Dropdown */}
            {notifOpen && (
              <div style={{
                position: 'absolute',
                top: '48px',
                right: 0,
                width: '340px',
                backgroundColor: '#FFFFFF',
                borderRadius: '14px',
                boxShadow: '0 20px 40px rgba(0, 0, 0, 0.3)',
                border: '1px solid var(--border-light)',
                zIndex: 1100,
                overflow: 'hidden',
                animation: 'fadeIn 200ms ease-out'
              }}>
                <div style={{
                  padding: '0.85rem 1.15rem',
                  backgroundColor: 'var(--navy-primary)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderBottom: '1px solid var(--navy-border)'
                }}>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Bell size={15} color="#00C4FF" /> Notifications {notifications.length > 0 && `(${notifications.length})`}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    {unreadCount > 0 && (
                      <button 
                        onClick={markAllAsRead} 
                        style={{ background: 'transparent', border: 'none', color: '#00C4FF', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
                        title="Mark all notifications as read"
                      >
                        Mark read
                      </button>
                    )}
                    {notifications.length > 0 && (
                      <button 
                        onClick={clearAllNotifications} 
                        style={{ background: 'transparent', border: 'none', color: '#F87171', fontSize: '0.75rem', cursor: 'pointer', fontWeight: 600 }}
                        title="Delete and clear all notifications"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                  {notifications.length === 0 ? (
                    <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#64748B', fontSize: '0.85rem' }}>
                      No new notifications right now.
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div 
                        key={n.id} 
                        onClick={() => markNotificationAsRead && markNotificationAsRead(n.id)}
                        style={{
                          padding: '0.85rem 1.15rem',
                          borderBottom: '1px solid var(--border-light)',
                          backgroundColor: n.read ? '#FFFFFF' : '#F0F7FF',
                          cursor: 'pointer',
                          transition: 'background-color 150ms ease',
                          position: 'relative'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3px' }}>
                          <span style={{ fontWeight: 600, fontSize: '0.82rem', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            {!n.read && <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#0284c7', display: 'inline-block' }} />}
                            {n.title}
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <span style={{ fontSize: '0.7rem', color: '#94A3B8' }}>{n.time}</span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (deleteNotification) deleteNotification(n.id);
                              }}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#94A3B8',
                                cursor: 'pointer',
                                padding: '2px',
                                display: 'flex',
                                alignItems: 'center',
                                borderRadius: '4px'
                              }}
                              title="Delete notification"
                              onMouseEnter={(e) => e.currentTarget.style.color = '#EF4444'}
                              onMouseLeave={(e) => e.currentTarget.style.color = '#94A3B8'}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                        <p style={{ fontSize: '0.78rem', color: '#475569', margin: 0, lineHeight: 1.4 }}>{n.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
          )}

          {/* User Auth Buttons / Profile Dropdown */}
          {isAuthenticated ? (
            <div ref={profileRef} style={{ position: 'relative' }}>
              <button 
                onClick={() => { setProfileOpen(!profileOpen); setNotifOpen(false); }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  background: profileOpen ? 'rgba(30, 96, 213, 0.3)' : 'rgba(255, 255, 255, 0.08)',
                  border: profileOpen ? '1px solid #1E60D5' : '1px solid rgba(255, 255, 255, 0.15)',
                  padding: '0.4rem 0.85rem',
                  borderRadius: '10px',
                  color: '#FFFFFF',
                  cursor: 'pointer',
                  transition: 'all 150ms ease'
                }}
              >
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  background: user?.profile_image ? 'none' : 'linear-gradient(135deg, #1E60D5 0%, #00C4FF 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  boxShadow: '0 0 10px rgba(0, 196, 255, 0.3)',
                  overflow: 'hidden',
                  border: user?.profile_image ? '2px solid #00C4FF' : 'none'
                }}>
                  {user?.profile_image ? (
                    <img src={user.profile_image} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    user?.first_name ? user.first_name[0] : (user?.username ? user.username[0].toUpperCase() : 'U')
                  )}
                </div>
                <div style={{ textAlign: 'left', display: 'none' }} className="desktop-user-label">
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, lineHeight: 1.1 }}>{user?.first_name || user?.username}</div>
                  <div style={{ fontSize: '0.68rem', color: '#00C4FF', textTransform: 'capitalize', marginTop: '2px', fontWeight: 600 }}>
                    {role === 'customer' ? 'Customer' : role === 'admin' ? 'Administrator' : role === 'technician' ? 'Field Technician' : 'Support Desk'}
                  </div>
                </div>
                <ChevronDown size={14} color="#94A3B8" />
              </button>

              {/* Profile Dropdown */}
              {profileOpen && (
                <div style={{
                  position: 'absolute',
                  top: '48px',
                  right: 0,
                  width: '270px',
                  backgroundColor: '#FFFFFF',
                  borderRadius: '14px',
                  boxShadow: '0 20px 40px rgba(0, 0, 0, 0.3)',
                  border: '1px solid var(--border-light)',
                  zIndex: 1100,
                  overflow: 'hidden',
                  animation: 'fadeIn 200ms ease-out'
                }}>
                  <div style={{ padding: '1rem 1.15rem', borderBottom: '1px solid var(--border-light)', backgroundColor: '#F8FAFC', display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                    <div style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '50%',
                      backgroundColor: 'var(--blue-primary)',
                      color: '#FFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      overflow: 'hidden',
                      flexShrink: 0,
                      border: '2px solid #E2E8F0'
                    }}>
                      {user?.profile_image ? (
                        <img src={user.profile_image} alt="Avatar" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        user?.first_name ? user.first_name[0] : (user?.username ? user.username[0].toUpperCase() : 'U')
                      )}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {user?.first_name ? `${user.first_name} ${user.last_name || ''}` : user?.username}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748B', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '1px' }}>
                        {user?.email}
                      </div>
                      <div style={{ marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                        <span className={`badge badge-${role}`} style={{ fontSize: '0.65rem' }}>
                          <span className="pulse-dot pulse-dot-green" />
                          {role === 'customer' ? 'Customer Portal' : role === 'admin' ? 'Administrator' : role === 'technician' ? 'Field Technician' : 'Support Specialist'}
                        </span>
                        <Link
                          to={role === 'admin' ? '/admin/profile' : role === 'support' ? '/support/profile' : role === 'technician' ? '/technician/profile' : '/dashboard/profile'}
                          onClick={() => setProfileOpen(false)}
                          style={{ fontSize: '0.72rem', color: '#1E60D5', fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '2px' }}
                        >
                          View Profile <ArrowRight size={10} />
                        </Link>
                      </div>
                    </div>
                  </div>

                  <div style={{ padding: '0.6rem' }}>
                    {role === 'customer' && (
                      <>
                        <Link to="/dashboard" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                          <LayoutDashboard size={16} color="#1E60D5" /> Customer Dashboard
                        </Link>
                        <Link to="/dashboard/rentals" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                          <Package size={16} color="#1E60D5" /> My Active Rentals
                        </Link>
                        <Link to="/dashboard/payments" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                          <CreditCard size={16} color="#1E60D5" /> Billing & Receipts
                        </Link>
                        <Link to="/dashboard/recommendations" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#7C3AED', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 600 }}>
                          <Sparkles size={16} color="#7C3AED" /> AI Smart Recommendations
                        </Link>
                        <Link to="/dashboard/support" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 600 }}>
                          <Headphones size={16} color="#059669" /> Support & Problem Resolution
                        </Link>
                        <Link to="/dashboard/profile" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 600, backgroundColor: 'rgba(30, 96, 213, 0.06)' }}>
                          <UserIcon size={16} color="#1E60D5" /> View Profile
                        </Link>
                      </>
                    )}

                    {role === 'admin' && (
                      <>
                        <Link to="/admin/dashboard" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                          <LayoutDashboard size={16} color="#1E60D5" /> Admin Command Center
                        </Link>
                        <Link to="/admin/appliances" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                          <Package size={16} color="#1E60D5" /> Inventory & Catalog
                        </Link>
                        <Link to="/admin/analytics" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                          <TrendingUp size={16} color="#10B981" /> Revenue Analytics
                        </Link>
                        <Link to="/admin/ai-insights" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#7C3AED', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 600 }}>
                          <Sparkles size={16} color="#7C3AED" /> AI Demand Forecast
                        </Link>
                        <Link to="/admin/profile" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 600, backgroundColor: 'rgba(79, 70, 229, 0.08)' }}>
                          <UserIcon size={16} color="#4F46E5" /> View Profile
                        </Link>
                      </>
                    )}

                    {role === 'support' && (
                      <>
                        <Link to="/support/dashboard" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                          <Headphones size={16} color="#0D9488" /> Support Desk Overview
                        </Link>
                        <Link to="/support/tickets" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                          <ShieldCheck size={16} color="#0D9488" /> Customer Tickets
                        </Link>
                        <Link to="/support/profile" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 600, backgroundColor: 'rgba(13, 148, 136, 0.08)' }}>
                          <UserIcon size={16} color="#0D9488" /> View Profile
                        </Link>
                      </>
                    )}

                    {role === 'technician' && (
                      <>
                        <Link to="/technician/dashboard" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 600, backgroundColor: '#FFF7ED' }}>
                          <Wrench size={16} color="#EA580C" /> Technician Workspace
                        </Link>
                        <Link to="/technician/dashboard" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 500 }}>
                          <Package size={16} color="#EA580C" /> My Assigned Visits
                        </Link>
                        <Link to="/technician/profile" onClick={() => setProfileOpen(false)} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.6rem 0.75rem', color: '#1E293B', fontSize: '0.85rem', borderRadius: '8px', textDecoration: 'none', fontWeight: 600, backgroundColor: 'rgba(234, 88, 12, 0.08)' }}>
                          <UserIcon size={16} color="#EA580C" /> View Profile
                        </Link>
                      </>
                    )}

                    <div style={{ height: '1px', backgroundColor: '#E2E8F0', margin: '0.4rem 0' }} />
                    
                    <button 
                      onClick={handleLogout} 
                      style={{ 
                        width: '100%', 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '0.65rem', 
                        padding: '0.6rem 0.75rem', 
                        color: '#EF4444', 
                        fontSize: '0.85rem', 
                        borderRadius: '8px', 
                        border: 'none', 
                        background: 'transparent', 
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontWeight: 600
                      }}
                    >
                      <LogOut size={16} /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <Link 
                to="/login" 
                style={{ 
                  color: '#FFFFFF', 
                  fontSize: '0.88rem', 
                  fontWeight: 600, 
                  padding: '0.45rem 1.25rem',
                  borderRadius: '9999px',
                  border: '1px solid rgba(255, 255, 255, 0.28)',
                  textDecoration: 'none',
                  backgroundColor: 'rgba(255, 255, 255, 0.05)',
                  backdropFilter: 'blur(8px)',
                  transition: 'all 150ms ease'
                }}
                onMouseEnter={(e) => e.currentTarget.style.borderColor = '#00D9FF'}
                onMouseLeave={(e) => e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.28)'}
              >
                Login
              </Link>
              <Link 
                to="/register" 
                style={{ 
                  background: 'linear-gradient(135deg, #168BFF 0%, #00D9FF 100%)',
                  color: '#FFFFFF',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  padding: '0.48rem 1.35rem',
                  borderRadius: '9999px',
                  textDecoration: 'none',
                  boxShadow: '0 0 20px rgba(0, 217, 255, 0.45)',
                  border: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  transition: 'all 150ms ease'
                }}
                onMouseEnter={(e) => e.currentTarget.style.filter = 'brightness(1.1)'}
                onMouseLeave={(e) => e.currentTarget.style.filter = 'none'}
              >
                Get Started
              </Link>
            </div>
          )}

          {/* Mobile Menu Button */}
          <button 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: 'transparent',
              border: 'none',
              color: '#FFFFFF',
              cursor: 'pointer',
              padding: '4px'
            }}
            className="mobile-menu-btn"
            aria-label="Toggle Navigation"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>

        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div style={{
          backgroundColor: 'var(--navy-surface)',
          borderBottom: '1px solid var(--navy-border)',
          padding: '1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          animation: 'fadeIn 200ms ease-out'
        }}>
          {/* Mobile Global Search Bar */}
          <form onSubmit={handleNavSearchSubmit} style={{ margin: 0 }}>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                placeholder="Search appliances, pages, orders..."
                value={navSearchQuery}
                onChange={(e) => setNavSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.65rem 2.2rem 0.65rem 2.5rem',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(255, 255, 255, 0.08)',
                  border: '1px solid rgba(0, 196, 255, 0.3)',
                  color: '#FFFFFF',
                  fontSize: '0.9rem',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
              <Search size={16} color="#00C4FF" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              {navSearchQuery && (
                <button
                  type="button"
                  onClick={() => setNavSearchQuery('')}
                  style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer', padding: 0 }}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            {navSearchQuery.trim() && (
              <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', backgroundColor: '#0B192C', padding: '0.75rem', borderRadius: '10px', border: '1px solid rgba(0, 196, 255, 0.2)' }}>
                {matchedNavModules.slice(0, 3).map((m) => (
                  <div
                    key={m.path}
                    onClick={() => handleSelectModule(m.path)}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#CBD5E1', fontSize: '0.85rem', padding: '0.35rem 0', cursor: 'pointer' }}
                  >
                    <ArrowRight size={13} color="#00C4FF" />
                    <span>{m.name}</span>
                  </div>
                ))}
                <button
                  type="submit"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#00C4FF', background: 'none', border: 'none', fontSize: '0.85rem', fontWeight: 600, padding: '0.4rem 0', cursor: 'pointer', textAlign: 'left' }}
                >
                  <Search size={14} /> Search catalog for "{navSearchQuery}"
                </button>
              </div>
            )}
          </form>
          {role === 'admin' ? (
            <>
              <Link to="/admin/dashboard" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 600 }}>Dashboard</Link>
              <Link to="/admin/appliances" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 500 }}>Appliances Inventory</Link>
              <Link to="/admin/rentals" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 500 }}>Rentals Orders</Link>
              <Link to="/admin/ai-insights" onClick={() => setMobileMenuOpen(false)} style={{ color: '#C084FC', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Sparkles size={16} /> AI Demand Forecast
              </Link>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setIsAiConciergeOpen(true);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#C084FC',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  textAlign: 'left',
                  padding: 0,
                  cursor: 'pointer',
                  fontSize: '1rem'
                }}
              >
                <Bot size={16} /> AI Rental Concierge
              </button>
              <Link to="/admin/analytics" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 500 }}>Revenue Analytics</Link>
              <Link to="/admin/reports" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 500 }}>Fleet Reports</Link>
              <Link to="/admin/profile" onClick={() => setMobileMenuOpen(false)} style={{ color: '#00C4FF', fontWeight: 600 }}>Admin Profile</Link>
            </>
          ) : role === 'support' ? (
            <>
              <Link to="/support/dashboard" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 600 }}>Support Desk</Link>
              <Link to="/support/tickets" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 500 }}>Customer Tickets</Link>
              <Link to="/support/complaints" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 500 }}>Complaints</Link>
              <Link to="/support/moderation" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 500 }}>Review Moderation</Link>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setIsAiConciergeOpen(true);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#C084FC',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  textAlign: 'left',
                  padding: 0,
                  cursor: 'pointer',
                  fontSize: '1rem'
                }}
              >
                <Bot size={16} /> AI Rental Concierge
              </button>
              <Link to="/support/profile" onClick={() => setMobileMenuOpen(false)} style={{ color: '#00C4FF', fontWeight: 600 }}>Staff Profile</Link>
            </>
          ) : role === 'technician' ? (
            <>
              <Link to="/technician/dashboard" onClick={() => setMobileMenuOpen(false)} style={{ color: '#00C4FF', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Wrench size={18} color="#EA580C" /> Field Technician Workspace
              </Link>
              <div style={{ color: '#94A3B8', fontSize: '0.82rem' }}>
                Signed in as Certified Field Specialist ({user?.first_name || user?.username})
              </div>
            </>
          ) : (
            <>
              <Link to="/" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 500 }}>Home</Link>
              <Link to="/appliances" onClick={() => setMobileMenuOpen(false)} style={{ color: '#FFFFFF', fontWeight: 500 }}>Appliances Catalog</Link>
              <Link to="/appliances/compare" onClick={() => setMobileMenuOpen(false)} style={{ color: '#00C4FF', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Layers size={16} /> Compare ({compareCount})
              </Link>
              <Link to="/ai-assistant" onClick={() => setMobileMenuOpen(false)} style={{ color: '#C084FC', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Bot size={16} /> Ask AI (Live Concierge)
              </Link>
              <Link to="/recommendations" onClick={() => setMobileMenuOpen(false)} style={{ color: '#C084FC', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Sparkles size={16} /> AI Smart Advisor
              </Link>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setIsWishlistOpen(true);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#EF4444',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  textAlign: 'left',
                  padding: 0,
                  cursor: 'pointer',
                  fontSize: '1rem'
                }}
              >
                <Heart size={16} fill={wishlistCount > 0 ? '#EF4444' : 'none'} /> Saved Wishlist ({wishlistCount})
              </button>
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setIsAiConciergeOpen(true);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#C084FC',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  textAlign: 'left',
                  padding: 0,
                  cursor: 'pointer',
                  fontSize: '1rem'
                }}
              >
                <Bot size={16} /> Quick AI Popup
              </button>
              <a href="/#why-applinex" onClick={() => setMobileMenuOpen(false)} style={{ color: '#94A3B8', fontWeight: 500 }}>Why ApplineX</a>
            </>
          )}
          
          <div style={{ height: '1px', backgroundColor: 'var(--navy-border)' }} />
          
          {isAuthenticated ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', paddingTop: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: '0.82rem', color: '#CBD5E1' }}>
                  Signed in as <strong style={{ color: '#00C4FF' }}>{user?.first_name || user?.username}</strong> ({role})
                </div>
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setNotifOpen(false);
                    setProfileOpen(false);
                    if (clearNotificationsOnLogout) clearNotificationsOnLogout();
                    logout();
                    navigate('/login');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#EF4444',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: 0
                  }}
                >
                  Sign Out
                </button>
              </div>
              <Link
                to={role === 'admin' ? '/admin/profile' : role === 'support' ? '/support/profile' : role === 'technician' ? '/technician/profile' : '/dashboard/profile'}
                onClick={() => setMobileMenuOpen(false)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.55rem',
                  color: '#00C4FF',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  textDecoration: 'none',
                  padding: '0.4rem 0.6rem',
                  borderRadius: '6px',
                  backgroundColor: 'rgba(0, 196, 255, 0.08)'
                }}
              >
                <UserIcon size={16} /> View Profile
              </Link>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Link to="/login" onClick={() => setMobileMenuOpen(false)} style={{ color: '#94A3B8', fontSize: '0.8rem' }}>Customer</Link>
              <span style={{ color: '#64748B' }}>•</span>
              <Link to="/technician/login" onClick={() => setMobileMenuOpen(false)} style={{ color: '#EA580C', fontSize: '0.8rem', fontWeight: 600 }}>Technician Portal</Link>
              <span style={{ color: '#64748B' }}>•</span>
              <Link to="/admin/login" onClick={() => setMobileMenuOpen(false)} style={{ color: '#94A3B8', fontSize: '0.8rem' }}>Admin</Link>
              <span style={{ color: '#64748B' }}>•</span>
              <Link to="/support/login" onClick={() => setMobileMenuOpen(false)} style={{ color: '#94A3B8', fontSize: '0.8rem' }}>Support</Link>
            </div>
          )}
        </div>
      )}

      <style>{`
        @media (max-width: 960px) {
          .desktop-search-container { display: none !important; }
        }
        @media (min-width: 961px) {
          .desktop-search-container { display: block !important; }
        }
        @media (min-width: 768px) {
          .desktop-nav { display: flex !important; }
          .desktop-search-text { display: inline !important; }
          .desktop-user-label { display: block !important; }
          .mobile-menu-btn { display: none !important; }
        }
      `}</style>
    </header>
  );
};

export default Navbar;

