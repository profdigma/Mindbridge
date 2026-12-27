import { Platform } from 'react-native';
import { CONSENT_TEXT_VERSION } from '../constants/consents';
import type { Consent } from '../types/patient';
import { api } from './api';

export const fetchConsents = () => api<Consent[]>('/api/patients/me/consents');

// Consent is an append-only log on the server: granting and revoking both add a new row.
export const setConsent = (consentType: string, granted: boolean) =>
  api<{ ok: boolean }>('/api/patients/me/consents', {
    method: 'POST',
    body: {
      consentType,
      granted,
      consentTextVersion: CONSENT_TEXT_VERSION,
      platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : undefined,
    },
  });
