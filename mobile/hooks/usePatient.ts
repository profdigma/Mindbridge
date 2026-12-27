import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, isNetworkError, setUnauthorizedHandler } from '../services/api';
import { cancelAllReminders } from '../services/notifications';
import { cacheGet, cacheSet, clearAllCaches, clearToken, getToken, setToken } from '../services/storage';
import type { Patient } from '../types/patient';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  dateOfBirth: string;
}

interface PatientContextValue {
  status: Status;
  patient: Patient | null;
  signIn: (email: string, password: string) => Promise<Patient | null>;
  register: (input: RegisterInput) => Promise<Patient | null>;
  signOut: () => Promise<void>;
  refresh: () => Promise<Patient | null>;
}

const PatientContext = createContext<PatientContextValue | null>(null);
const PATIENT_CACHE_KEY = 'patient_profile';

interface AuthResponse {
  token: string;
  role: string;
  id: string;
}

export function PatientProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [patient, setPatient] = useState<Patient | null>(null);

  const refresh = useCallback(async (): Promise<Patient | null> => {
    try {
      const p = await api<Patient>('/api/patients/me');
      setPatient(p);
      setStatus('signedIn');
      await cacheSet(PATIENT_CACHE_KEY, p);
      return p;
    } catch (e) {
      if (isNetworkError(e)) {
        // Offline at launch: keep the person signed in using the last known profile.
        const cached = await cacheGet<Patient>(PATIENT_CACHE_KEY);
        if (cached) {
          setPatient(cached);
          setStatus('signedIn');
          return cached;
        }
      }
      setPatient(null);
      setStatus('signedOut');
      return null;
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setPatient(null);
      setStatus('signedOut');
    });
    void (async () => {
      const token = await getToken();
      if (!token) {
        setStatus('signedOut');
        return;
      }
      await refresh();
    })();
    return () => setUnauthorizedHandler(null);
  }, [refresh]);

  const authenticate = useCallback(
    async (path: string, body: unknown): Promise<Patient | null> => {
      const res = await api<AuthResponse>(path, { method: 'POST', body, auth: false });
      if (res.role !== 'patient') throw new ApiError(403, 'This app is for patients. Clinicians should use the dashboard.');
      await setToken(res.token);
      return refresh();
    },
    [refresh]
  );

  const signIn = useCallback((email: string, password: string) => authenticate('/api/auth/login', { email, password }), [authenticate]);

  const register = useCallback(
    (input: RegisterInput) =>
      authenticate('/api/auth/register', {
        ...input,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      }),
    [authenticate]
  );

  const signOut = useCallback(async () => {
    await clearToken();
    await cancelAllReminders().catch(() => undefined);
    await clearAllCaches();
    setPatient(null);
    setStatus('signedOut');
  }, []);

  const value = useMemo(
    () => ({ status, patient, signIn, register, signOut, refresh }),
    [status, patient, signIn, register, signOut, refresh]
  );

  return createElement(PatientContext.Provider, { value }, children);
}

export function usePatient(): PatientContextValue {
  const ctx = useContext(PatientContext);
  if (!ctx) throw new Error('usePatient must be used inside <PatientProvider>');
  return ctx;
}
