'use client';

import { resetNotifications } from '@/features/notifications/store/notificationStore';
import { setOrgTimezone } from '@/lib/datetime';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/api/client';
import { clearClientSideAuth } from '@/lib/auth/session';
import { CONSENT_REQUIRED_EVENT, setConsentPending } from '@/lib/consentGate';

interface User {
  id: number;
  email: string;
  first_name?: string;
  last_name?: string;
}

interface Employee {
  id: number;
  employee_id?: number;
  employee_code?: string;
  permissions?: string[];
  sites?: Array<{ id: number; name?: string; code?: string }>;
  department_id?: number;
  designation_id?: number;
  role_name?: string;
  designation?: string;
  is_head_office_user?: boolean;
  allow_punch_from_hq?: boolean;
}

interface Organization {
  id: number;
  name: string;
  logo_url?: string | null;
  timezone?: string | null;
  organization_features?: Array<{ id: number; code: string; name: string }>;
}

type Role = 'superAdmin' | 'OrgAdmin' | 'Employee';

type NextStep = 'dashboard' | 'onboarding' | 'consent';

interface AuthContextType {
  user: User | null;
  role: Role | null;
  permissions: string[];
  employee: Employee | null;
  employee_id: number | null;
  organization: Organization | null;
  organization_features?: Array<{ id: number; code: string; name: string }>;
  nextStep: NextStep | null;
  isAuthenticated: boolean;
  loading: boolean;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  setAuthState: (data: Partial<SessionResponse>) => void;
}

interface SessionResponse {
  authenticated: boolean;
  role?: string;
  next_step?: NextStep;
  user?: User;
  permissions?: string[];
  employee?: Employee;
  employee_id?: number;
  organization?: Organization;
  organization_features?: Array<{ id: number; code: string; name: string }>;
  isAuthenticated?: boolean;
}

/** How often, at most, coming back to the tab re-reads the session. */
const SESSION_RECHECK_MS = 60_000;

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [employee_id, setEmployeeId] = useState<number | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [nextStep, setNextStep] = useState<NextStep | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const clearAuthState = () => {
    setUser(null);
    setRole(null);
    setEmployee(null);
    setEmployeeId(null);
    setOrganization(null);
    setOrgTimezone(null);
    setPermissions([]);
    setNextStep(null);
    setIsAuthenticated(false);
  };

  // The last session answer applied, and when: a quiet re-read changes state only when something really changed.
  const lastSession = useRef<{ json: string; at: number }>({ json: '', at: 0 });

  const applySession = useCallback((data: SessionResponse) => {
    lastSession.current = { json: JSON.stringify(data), at: Date.now() };
    setUser(data.user ?? null);
    setRole((data.role as Role) ?? null);
    setEmployee(data.employee || null);
    setEmployeeId(data.employee_id || data.employee?.employee_id || null);
    setOrganization(
      data.organization
        ? { ...data.organization, organization_features: data.organization_features }
        : null
    );
    setOrgTimezone(data.organization?.timezone);
    setPermissions(data.employee?.permissions || []);
    setNextStep(data.next_step || 'dashboard');
    setIsAuthenticated(true);
  }, []);

  const fetchSession = useCallback(async () => {
    try {
      const data = await apiClient<SessionResponse>('/auth/session', {
        method: 'GET',
        withAuth: true,
      });

      if (data.authenticated && data.user) applySession(data);
      else clearAuthState();
    } catch (error) {
      console.error('Failed to fetch session:', error);
      clearAuthState();
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  // Coming back to the tab re-reads the session quietly, so a feature or permission given meanwhile shows without a
  // reload or a new login. A failed read changes nothing: signing out stays with the normal request handling.
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    const onVisible = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastSession.current.at < SESSION_RECHECK_MS) return;
      lastSession.current.at = Date.now();
      try {
        const data = await apiClient<SessionResponse>('/auth/session', { method: 'GET', withAuth: true });
        if (!cancelled && data.authenticated && data.user && JSON.stringify(data) !== lastSession.current.json) applySession(data);
      } catch {
        // Offline or a server restart: keep what is on screen.
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [isAuthenticated, applySession]);

  const logout = useCallback(async () => {
    try {
      await apiClient('/auth/logout', { method: 'POST' });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      // The server has ended this session (and with it this browser's push); the next person starts with a clean inbox.
      resetNotifications();
      clearClientSideAuth();
      clearAuthState();
      router.push('/login');
    }
  }, [router]);

  const refreshSession = useCallback(async () => {
    setLoading(true);
    await fetchSession();
  }, [fetchSession]);

  useEffect(() => {
    fetchSession();
  }, [fetchSession]);

  // Any request refused for an unaccepted privacy notice opens the notice, whatever the role or page.
  useEffect(() => {
    const onConsentRequired = () => setNextStep('consent');
    window.addEventListener(CONSENT_REQUIRED_EVENT, onConsentRequired);
    return () => window.removeEventListener(CONSENT_REQUIRED_EVENT, onConsentRequired);
  }, []);

  useEffect(() => {
    setConsentPending(nextStep === 'consent');
  }, [nextStep]);


  const setAuthState = useCallback((data: Partial<SessionResponse>) => {
    if (data.user) {
      setUser(data.user);
      setRole((data.role as Role) ?? null);
      setEmployee(data.employee || null);
      setEmployeeId(data.employee_id || data.employee?.employee_id || null);
      setOrganization(
        data.organization
          ? { ...data.organization, organization_features: data.organization_features }
          : null
      );
      setOrgTimezone(data.organization?.timezone);
      setPermissions(data.employee?.permissions || []);
      setNextStep(data.next_step || 'dashboard');
      setIsAuthenticated(true);
    }
  }, []);

  const value: AuthContextType = {
    user,
    role,
    permissions,
    employee,
    employee_id,
    organization,
    nextStep,
    isAuthenticated,
    loading,
    logout,
    refreshSession,
    setAuthState,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
