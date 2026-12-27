export interface Patient {
  id: string;
  name: string;
  timezone: string;
  language: string;
  healthLiteracy: 'simplified' | 'standard' | 'advanced';
  cognitiveSupport: boolean;
  onboardingComplete: boolean;
  clinician: { name: string; phone: string | null } | null;
}

export type ConsentType =
  | 'share_clinician'
  | 'crisis_escalation'
  | 'push_notifications'
  | 'sleep_monitoring'
  | 'activity_monitoring'
  | 'app_engagement_monitoring'
  | 'research_participation';

export interface Consent {
  consentType: string;
  granted: boolean;
  grantedAt: string;
}

export interface Caregiver {
  id: string;
  name: string;
  relationship: string;
  phone: string | null;
  canReceiveCrisisAlerts: boolean;
  canReceiveStatusSummary: boolean;
  canReceiveMissedCheckin: boolean;
  canReceiveMedMissed: boolean;
}

export interface SafetyPlan {
  version: number;
  warningSigns: string[];
  copingStrategies: string[];
  wellnessTools: string[];
  earlyWarningSigns: string[];
  crisisLine: string;
  emergencyNumber: string;
}
