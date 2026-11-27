import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import { WishlistProvider } from './context/WishlistContext';

// Layouts & Common
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import AdminSidebar from './components/layout/AdminSidebar';
import SupportSidebar from './components/layout/SupportSidebar';
import ToastContainer from './components/common/ToastContainer';
import CommandPalette from './components/common/CommandPalette';
import AiConciergeModal from './components/common/AiConciergeModal';
import WishlistDrawer from './components/layout/WishlistDrawer';
import ApplianceComparisonDrawer from './components/appliances/ApplianceComparisonDrawer';

// Public Pages
import LandingPage from './pages/public/LandingPage';
import AppliancesCatalog from './pages/public/AppliancesCatalog';
import ApplianceDetail from './pages/public/ApplianceDetail';
import ApplianceComparisonPage from './pages/public/ApplianceComparisonPage';
import AiAssistantPage from './pages/customer/AiAssistantPage';
import Login from './pages/public/Login';
import Register from './pages/public/Register';
import ForgotPassword from './pages/public/ForgotPassword';
import ResetPassword from './pages/public/ResetPassword';
import AdminLogin from './pages/public/AdminLogin';
import SupportLogin from './pages/public/SupportLogin';
import TechnicianLogin from './pages/public/TechnicianLogin';

// Customer Pages
import CustomerDashboard from './pages/customer/CustomerDashboard';
import MyRentals from './pages/customer/MyRentals';
import RentalTracker from './pages/customer/RentalTracker';
import CustomerPayments from './pages/customer/CustomerPayments';
import CustomerProfile from './pages/customer/CustomerProfile';
import CustomerReviews from './pages/customer/CustomerReviews';
import SmartRecommendations from './pages/customer/SmartRecommendations';
import CustomerSupport from './pages/customer/CustomerSupport';

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminAppliances from './pages/admin/AdminAppliances';
import AdminInventory from './pages/admin/AdminInventory';
import AdminRentals from './pages/admin/AdminRentals';
import AdminPayments from './pages/admin/AdminPayments';
import AdminOverdueDashboard from './pages/admin/AdminOverdueDashboard';
import AdminReturns from './pages/admin/AdminReturns';
import AdminMaintenance from './pages/admin/AdminMaintenance';
import AdminReports from './pages/admin/AdminReports';
import AdminAnalytics from './pages/admin/AdminAnalytics';
import AdminAiInsights from './pages/admin/AdminAiInsights';
import AdminUsers from './pages/admin/AdminUsers';
import AdminServiceVisits from './pages/admin/AdminServiceVisits';

// Support Pages
import SupportDashboard from './pages/support/SupportDashboard';
import SupportTickets from './pages/support/SupportTickets';
import SupportComplaints from './pages/support/SupportComplaints';
import ReviewModeration from './pages/support/ReviewModeration';

// Technician Pages
import TechnicianDashboard from './pages/technician/TechnicianDashboard';

// Layout Wrappers
const PublicLayout = () => (
  <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
    <Navbar />
    <main style={{ flex: 1 }}>
      <Outlet />
    </main>
    <Footer />
  </div>
);

const AdminLayout = () => {
  const { user, isAuthenticated, loading } = useAuth();
  if (loading) return <div style={{ padding: '3rem', textAlign: 'center' }}>Loading Admin Workspace...</div>;
  if (!isAuthenticated || (user?.role !== 'admin' && !user?.is_superuser)) {
    return <Navigate to="/admin/login" replace />;
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#F8FAFC' }}>
      <AdminSidebar />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflowX: 'hidden' }}>
        <Navbar />
        <main style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

const SupportLayout = () => {
  const { user, isAuthenticated, loading } = useAuth();
  if (loading) return <div style={{ padding: '3rem', textAlign: 'center' }}>Loading Support Desk...</div>;
  if (!isAuthenticated || (user?.role !== 'support' && user?.role !== 'admin')) {
    return <Navigate to="/support/login" replace />;
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#F8FAFC' }}>
      <SupportSidebar />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflowX: 'hidden' }}>
        <Navbar />
        <main style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};

const UniversalProfileRedirect = () => {
  const { user, isAuthenticated, loading } = useAuth();
  if (loading) return <div style={{ padding: '3rem', textAlign: 'center' }}>Loading account profile...</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (user?.role === 'admin') return <Navigate to="/admin/profile" replace />;
  if (user?.role === 'support') return <Navigate to="/support/profile" replace />;
  if (user?.role === 'technician') return <Navigate to="/technician/profile" replace />;
  return <Navigate to="/dashboard/profile" replace />;
};

const TechnicianLayout = () => {
  const { user, isAuthenticated, loading } = useAuth();
  if (loading) return <div style={{ padding: '3rem', textAlign: 'center' }}>Loading Technician Workspace...</div>;
  if (!isAuthenticated || (user?.role !== 'technician' && user?.role !== 'admin')) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', backgroundColor: '#F8FAFC' }}>
      <Navbar />
      <main style={{ flex: 1 }}>
        <Outlet />
      </main>
      <Footer />
    </div>
  );
};

const CustomerProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <div style={{ padding: '3rem', textAlign: 'center' }}>Loading account session...</div>;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
};

function App() {
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  useEffect(() => {
    const handleOpen = () => setCommandPaletteOpen(true);
    window.addEventListener('open-command-palette', handleOpen);
    return () => window.removeEventListener('open-command-palette', handleOpen);
  }, []);

  return (
    <Router>
      <AuthProvider>
        <NotificationProvider>
          <WishlistProvider>
            <ToastContainer />
            <CommandPalette 
              isOpen={commandPaletteOpen} 
              onClose={() => setCommandPaletteOpen(false)} 
            />
            <WishlistDrawer />
            <ApplianceComparisonDrawer />
            <AiConciergeModal />

            <Routes>
              
              {/* Public & Customer Layout */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<LandingPage />} />
                <Route path="/appliances" element={<AppliancesCatalog />} />
                <Route path="/appliances/compare" element={<ApplianceComparisonPage />} />
                <Route path="/appliances/:id" element={<ApplianceDetail />} />
                <Route path="/recommendations" element={<SmartRecommendations />} />
                <Route path="/ai-assistant" element={<AiAssistantPage />} />
                <Route path="/assistant" element={<Navigate to="/ai-assistant" replace />} />
                
                <Route path="/catalog" element={<Navigate to="/appliances" replace />} />
                <Route path="/my-rentals" element={<Navigate to="/dashboard/rentals" replace />} />
                <Route path="/rentals" element={<Navigate to="/dashboard/rentals" replace />} />
                <Route path="/payments" element={<Navigate to="/dashboard/payments" replace />} />
                
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/admin/login" element={<AdminLogin />} />
                <Route path="/support/login" element={<SupportLogin />} />
                <Route path="/technician/login" element={<TechnicianLogin />} />

                {/* Protected Customer Portal Routes */}
                <Route path="/profile" element={<UniversalProfileRedirect />} />
                <Route path="/dashboard" element={<CustomerProtectedRoute><CustomerDashboard /></CustomerProtectedRoute>} />
                <Route path="/dashboard/rentals" element={<CustomerProtectedRoute><MyRentals /></CustomerProtectedRoute>} />
                <Route path="/dashboard/rentals/:id" element={<CustomerProtectedRoute><RentalTracker /></CustomerProtectedRoute>} />
                <Route path="/dashboard/payments" element={<CustomerProtectedRoute><CustomerPayments /></CustomerProtectedRoute>} />
                <Route path="/dashboard/support" element={<CustomerProtectedRoute><CustomerSupport /></CustomerProtectedRoute>} />
                <Route path="/support-desk" element={<Navigate to="/dashboard/support" replace />} />
                <Route path="/dashboard/profile" element={<CustomerProtectedRoute><CustomerProfile /></CustomerProtectedRoute>} />
                <Route path="/dashboard/reviews" element={<CustomerProtectedRoute><CustomerReviews /></CustomerProtectedRoute>} />
                <Route path="/dashboard/recommendations" element={<SmartRecommendations />} />
              </Route>

              {/* Admin Portal Layout */}
              <Route path="/admin" element={<AdminLayout />}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="dashboard" element={<AdminDashboard />} />
                <Route path="appliances" element={<AdminAppliances />} />
                <Route path="inventory" element={<AdminInventory />} />
                <Route path="packages" element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="rentals" element={<AdminRentals />} />
                <Route path="payments" element={<AdminPayments />} />
                <Route path="overdue" element={<AdminOverdueDashboard />} />
                <Route path="returns" element={<AdminReturns />} />
                <Route path="service-visits" element={<AdminServiceVisits />} />
                <Route path="maintenance" element={<AdminMaintenance />} />
                <Route path="reports" element={<AdminReports />} />
                <Route path="analytics" element={<AdminAnalytics />} />
                <Route path="ai-insights" element={<AdminAiInsights />} />
                <Route path="users" element={<AdminUsers />} />
                <Route path="profile" element={<CustomerProfile />} />
              </Route>

              {/* Support Portal Layout */}
              <Route path="/support" element={<SupportLayout />}>
                <Route index element={<Navigate to="/support/dashboard" replace />} />
                <Route path="dashboard" element={<SupportDashboard />} />
                <Route path="service-visits" element={<AdminServiceVisits isSupportView={true} />} />
                <Route path="tickets" element={<SupportTickets />} />
                <Route path="complaints" element={<SupportComplaints />} />
                <Route path="moderation" element={<ReviewModeration />} />
                <Route path="reviews" element={<ReviewModeration />} />
                <Route path="profile" element={<CustomerProfile />} />
              </Route>

              {/* Technician Portal Layout */}
              <Route path="/technician" element={<TechnicianLayout />}>
                <Route index element={<Navigate to="/technician/dashboard" replace />} />
                <Route path="dashboard" element={<TechnicianDashboard />} />
                <Route path="jobs" element={<TechnicianDashboard />} />
                <Route path="profile" element={<CustomerProfile />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />

            </Routes>
          </WishlistProvider>
        </NotificationProvider>
      </AuthProvider>
    </Router>
  );
}

export default App;
