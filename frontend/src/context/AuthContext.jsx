import React, { createContext, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  apiRequest,
  getActiveStaffRoleFromPath,
  getStoredStaffToken,
  setStoredStaffToken,
  getStoredStaffUser,
  setStoredStaffUser,
} from '../services/api';

const AuthContext = createContext(null);

function isTokenExpired(token) {
  if (!token) return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!payload.exp) return false;
    return Date.now() >= payload.exp * 1000;
  } catch (_err) {
    return false;
  }
}

function getInitialStaffForRole(activeRole) {
  if (!activeRole) return null;
  const token = getStoredStaffToken(activeRole);
  const cached = getStoredStaffUser(activeRole);
  if (token && cached && cached.role === activeRole && !isTokenExpired(token)) {
    return cached;
  }
  return null;
}

export function AuthProvider({ children }) {
  const location = useLocation();
  const activeRole = getActiveStaffRoleFromPath(location.pathname);

  const [staff, setStaff] = useState(() => getInitialStaffForRole(activeRole));
  const [token, setToken] = useState(() => (activeRole ? getStoredStaffToken(activeRole) : ''));
  const [loading, setLoading] = useState(() =>
    Boolean(activeRole) && !getInitialStaffForRole(activeRole)
  );

  useEffect(() => {
    let active = true;

    if (!activeRole) {
      setStaff(null);
      setToken('');
      setLoading(false);
      return () => {
        active = false;
      };
    }

    const currentToken = getStoredStaffToken(activeRole);
    const cachedStaff = getInitialStaffForRole(activeRole);

    if (!currentToken || isTokenExpired(currentToken)) {
      setStaff(null);
      setToken('');
      setStoredStaffToken('', activeRole);
      setStoredStaffUser(null, activeRole);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setToken(currentToken);
    if (cachedStaff) {
      setStaff(cachedStaff);
      setLoading(false);
    } else {
      setLoading(true);
    }

    async function checkSession() {
      try {
        const data = await apiRequest('/api/auth/me', { role: activeRole });
        if (!active) return;
        if (data?.staff && data.staff.role === activeRole) {
          setStaff(data.staff);
          setStoredStaffUser(data.staff, activeRole);
        } else {
          // Mismatched role token — force clean login for this dashboard
          setStaff(null);
          setToken('');
          setStoredStaffToken('', activeRole);
          setStoredStaffUser(null, activeRole);
        }
      } catch (err) {
        if (active && (err.status === 401 || err.status === 403)) {
          setStaff(null);
          setToken('');
          setStoredStaffToken('', activeRole);
          setStoredStaffUser(null, activeRole);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    checkSession();
    return () => {
      active = false;
    };
  }, [activeRole]);

  async function verifyAccessCode(role, accessCode) {
    const normalizedRole = String(role || '').toUpperCase();
    const data = await apiRequest('/api/auth/verify-code', {
      method: 'POST',
      body: { role: normalizedRole, accessCode },
      role: normalizedRole,
    });
    setStoredStaffToken(data.token, normalizedRole);
    setStoredStaffUser(data.staff, normalizedRole);
    setToken(data.token);
    setStaff(data.staff);
    return data.staff;
  }

  async function logout() {
    const roleToLogout = activeRole || staff?.role;
    try {
      await apiRequest('/api/auth/logout', {
        method: 'POST',
        body: roleToLogout ? { role: roleToLogout } : {},
        role: roleToLogout,
      });
    } catch (_err) {
      // Ignore network error on logout
    }
    if (roleToLogout) {
      setStoredStaffToken('', roleToLogout);
      setStoredStaffUser(null, roleToLogout);
    }
    setToken('');
    setStaff(null);
  }

  return (
    <AuthContext.Provider
      value={{
        staff,
        token,
        loading,
        verifyAccessCode,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
