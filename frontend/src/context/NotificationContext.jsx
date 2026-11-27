import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { notificationsApi } from '../services/api';

const NotificationContext = createContext(null);

const getDefaultNotificationsForRole = (role, user = null) => {
  if (!user || role === 'guest') {
    return [];
  }

  if (role === 'admin') {
    return [
      {
        id: 'adm_sys_1',
        title: 'ApplineX Fleet Engine Online',
        message: 'Real-time fleet operations, inventory telemetry, and dispatch monitoring are active.',
        time: 'Just now',
        read: true,
        type: 'info',
      },
      {
        id: 'adm_sys_2',
        title: 'Inventory & Restock Health',
        message: 'Warehouse units across Indiranagar, Koramangala, and HSR hubs are operational.',
        time: '1 hour ago',
        read: true,
        type: 'success',
      }
    ];
  }

  if (role === 'support') {
    return [
      {
        id: 'sup_sys_1',
        title: 'Support Desk Online',
        message: 'Real-time customer service queue and technician dispatch monitoring connected.',
        time: 'Just now',
        read: true,
        type: 'info',
      }
    ];
  }

  if (role === 'technician') {
    return [
      {
        id: 'tech_sys_1',
        title: 'Technician Field Console Online 🔧',
        message: 'Service visit assignments, navigation dispatch, and job progress tracking are connected.',
        time: 'Just now',
        read: true,
        type: 'info',
      }
    ];
  }

  // Customer: Clean, realistic onboarding milestones for new users
  if (role === 'customer' && user) {
    const firstName = user?.first_name || (user?.username ? user.username : '');
    const greeting = firstName ? ` ${firstName}` : '';

    return [
      {
        id: 'cust_welcome',
        title: 'Welcome to ApplineX! 🎉',
        message: `Welcome${greeting}! Enjoy smart appliance rentals with ₹0 doorstep maintenance, 100% refundable deposits, and flexible tenure plans.`,
        time: 'Just now',
        read: false,
        type: 'success',
      },
      {
        id: 'cust_explore',
        title: 'Explore Smart Living ✨',
        message: 'Browse top refrigerators, washing machines, smart TVs, and split ACs with free doorstep delivery on 3+ month rentals.',
        time: 'Just now',
        read: true,
        type: 'info',
      }
    ];
  }

  return [];
};

export const NotificationProvider = ({ children }) => {
  const { user, role, isAuthenticated } = useAuth();

  const getNotifKey = () => {
    if (!user) return 'applinex_notifications_guest';
    return `applinex_notifications_${user.role}_${user.id}`;
  };

  const [notifications, setNotifications] = useState([]);
  const [toasts, setToasts] = useState([]);
  const lastFetchedUserRef = useRef(null);

  // Function to fetch real notifications from database
  const fetchDbNotifications = useCallback(async () => {
    if (!isAuthenticated || !user) return;
    try {
      const res = await notificationsApi.getNotifications();
      if (res?.data?.notifications) {
        const dbList = res.data.notifications.map((n) => ({
          id: n.id,
          dbId: n.id,
          title: n.title,
          message: n.message,
          time: new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          read: n.is_read,
          type: n.event_type?.includes('cancel') ? 'error' : n.event_type?.includes('complete') ? 'success' : 'info',
          link: n.link,
          service_visit: n.service_visit,
          created_at: n.created_at
        }));

        const deletedIdsKey = `${getNotifKey()}_deleted_ids`;
        let deletedIds = new Set();
        try {
          deletedIds = new Set(JSON.parse(localStorage.getItem(deletedIdsKey) || '[]'));
        } catch {}

        setNotifications((prev) => {
          const isCleared = localStorage.getItem(`${getNotifKey()}_cleared`) === 'true';
          const validDbList = dbList.filter((d) => !deletedIds.has(d.id) && !deletedIds.has(String(d.id)));

          if (isCleared && validDbList.length === 0) {
            return [];
          }

          // If new DB notifications arrived after a clear, un-flag cleared
          if (validDbList.length > 0 && isCleared) {
            localStorage.removeItem(`${getNotifKey()}_cleared`);
          }

          // Merge local-only system notifs if any
          const localOnly = prev.filter((p) => typeof p.id === 'string' && !p.dbId);
          const existingDbIds = new Set(validDbList.map((d) => d.id));
          const filteredLocal = isCleared ? [] : localOnly.filter((l) => !existingDbIds.has(l.id) && !deletedIds.has(l.id));
          return [...validDbList, ...filteredLocal];
        });
      }
    } catch {
      // Offline fallback
    }
  }, [isAuthenticated, user]);

  // Sync notifications whenever user / role changes
  useEffect(() => {
    // If user is not authenticated (or logged out), turn off all notifications and clear toasts
    if (!isAuthenticated || !user) {
      setNotifications([]);
      setToasts([]);
      lastFetchedUserRef.current = null;
      return;
    }

    const key = getNotifKey();
    const isCleared = localStorage.getItem(`${key}_cleared`) === 'true';
    const deletedIdsKey = `${key}_deleted_ids`;
    let deletedIds = new Set();
    try {
      deletedIds = new Set(JSON.parse(localStorage.getItem(deletedIdsKey) || '[]'));
    } catch {}

    try {
      const saved = localStorage.getItem(key);
      let list = [];
      if (saved !== null) {
        list = JSON.parse(saved);
        if (role === 'customer' || !role) {
          list = list.filter(
            (n) => n.id !== 'cust_1' && n.id !== 'cust_2' && !(n.message && n.message.includes('TXN-APX-0801'))
          );
        }
      } else if (!isCleared) {
        list = getDefaultNotificationsForRole(role, user);
      }

      const filteredList = list.filter((n) => !deletedIds.has(n.id) && !deletedIds.has(String(n.id)));
      setNotifications(filteredList);
    } catch {
      setNotifications([]);
    }

    if (isAuthenticated && user) {
      fetchDbNotifications();
    }
  }, [user?.id, role, isAuthenticated, fetchDbNotifications]);

  // Poll database notifications periodically for real-time tracking
  useEffect(() => {
    if (!isAuthenticated || !user) return;
    const interval = setInterval(() => {
      fetchDbNotifications();
    }, 15000);
    return () => clearInterval(interval);
  }, [isAuthenticated, user, fetchDbNotifications]);

  const saveNotifications = (updated) => {
    setNotifications(updated);
    try {
      localStorage.setItem(getNotifKey(), JSON.stringify(updated));
    } catch {}
  };

  const addToast = (message, type = 'info', duration = 4000) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, duration);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const addNotification = (title, message, type = 'info') => {
    const newNotif = {
      id: Date.now() + Math.random(),
      title,
      message,
      time: 'Just now',
      read: false,
      type,
    };
    const key = getNotifKey();
    try {
      localStorage.removeItem(`${key}_cleared`);
    } catch {}
    saveNotifications([newNotif, ...notifications]);
    addToast(title, type);
  };

  const notifyCustomer = (customerId, title, message, type = 'info') => {
    if (!customerId) return;
    const newNotif = {
      id: Date.now() + Math.random(),
      title,
      message,
      time: 'Just now',
      read: false,
      type,
    };
    try {
      const targetKey = `applinex_notifications_customer_${customerId}`;
      const existing = JSON.parse(localStorage.getItem(targetKey) || '[]');
      localStorage.setItem(targetKey, JSON.stringify([newNotif, ...existing].slice(0, 50)));
      localStorage.removeItem(`${targetKey}_cleared`);
    } catch {}

    if (user && String(user.id) === String(customerId)) {
      try {
        localStorage.removeItem(`${getNotifKey()}_cleared`);
      } catch {}
      saveNotifications([newNotif, ...notifications]);
      addToast(title, type);
    }
  };

  const notifyAdmin = (title, message, type = 'info') => {
    const newNotif = {
      id: Date.now() + Math.random(),
      title,
      message,
      time: 'Just now',
      read: false,
      type,
    };
    try {
      const q = JSON.parse(localStorage.getItem('applinex_admin_notifications_queue') || '[]');
      localStorage.setItem('applinex_admin_notifications_queue', JSON.stringify([newNotif, ...q].slice(0, 50)));

      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('applinex_notifications_admin_')) {
          const list = JSON.parse(localStorage.getItem(k) || '[]');
          localStorage.setItem(k, JSON.stringify([newNotif, ...list].slice(0, 50)));
          localStorage.removeItem(`${k}_cleared`);
        }
      }
    } catch {}

    if (role === 'admin') {
      try {
        localStorage.removeItem(`${getNotifKey()}_cleared`);
      } catch {}
      saveNotifications([newNotif, ...notifications]);
      addToast(title, type);
    }
  };

  const markAllAsRead = async () => {
    const updated = notifications.map((n) => ({ ...n, read: true }));
    saveNotifications(updated);
    if (isAuthenticated) {
      try {
        await notificationsApi.markAllAsRead();
      } catch {}
    }
  };

  const markNotificationAsRead = async (id) => {
    const updated = notifications.map((n) => (n.id === id ? { ...n, read: true } : n));
    saveNotifications(updated);
    if (isAuthenticated && typeof id === 'number') {
      try {
        await notificationsApi.markAsRead(id);
      } catch {}
    }
  };

  const deleteNotification = async (id) => {
    const updated = notifications.filter((n) => n.id !== id);
    saveNotifications(updated);

    // Save deleted id to prevent resurrection during in-flight background polls
    const deletedIdsKey = `${getNotifKey()}_deleted_ids`;
    try {
      const existing = JSON.parse(localStorage.getItem(deletedIdsKey) || '[]');
      if (!existing.includes(id)) {
        localStorage.setItem(deletedIdsKey, JSON.stringify([...existing, id, String(id)]));
      }
    } catch {}

    if (isAuthenticated) {
      try {
        if (typeof id === 'number' || (typeof id === 'string' && /^\d+$/.test(id))) {
          await notificationsApi.deleteNotification(id);
        }
      } catch (err) {
        console.error('Failed to delete notification on backend:', err);
      }
    }
  };

  const clearAllNotifications = async () => {
    saveNotifications([]);
    const key = getNotifKey();
    try {
      localStorage.setItem(`${key}_cleared`, 'true');
      localStorage.setItem(`${key}_deleted_ids`, '[]');
    } catch {}

    if (isAuthenticated) {
      try {
        await notificationsApi.clearAll();
      } catch (err) {
        console.error('Failed to clear notifications on backend:', err);
      }
    }
  };

  const clearNotificationsOnLogout = useCallback(() => {
    setNotifications([]);
    setToasts([]);
    lastFetchedUserRef.current = null;
  }, []);

  const unreadCount = (!isAuthenticated || !user) ? 0 : notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications: (!isAuthenticated || !user) ? [] : notifications,
        unreadCount,
        addNotification,
        notifyCustomer,
        notifyAdmin,
        markAllAsRead,
        markNotificationAsRead,
        deleteNotification,
        clearAllNotifications,
        clearNotificationsOnLogout,
        toasts,
        addToast,
        showNotification: addToast,
        removeToast,
        fetchDbNotifications,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
};


