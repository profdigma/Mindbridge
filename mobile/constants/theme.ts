
// constants/theme.ts
export const Colors = {
  primary: '#2E9E7C',
  primaryLight: '#E6F5F0',
  primaryDark: '#1D7A5F',
  accent: '#F5A623',
  accentLight: '#FEF6E8',
  background: '#F7F6F3',
  surface: '#FFFFFF',
  border: 'rgba(0,0,0,0.07)',
  text: '#1A1A28',
  textSecondary: '#64748B',
  textMuted: '#94A3B8',
  danger: '#EF4444',
  dangerLight: '#FEF2F2',
  warning: '#F59E0B',
  warningLight: '#FFFBEB',
  success: '#10B981',
  successLight: '#ECFDF5',
  info: '#3B82F6',
  infoLight: '#EFF6FF',
};

export const Spacing = {
  xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32,
};

export const Radius = {
  sm: 8, md: 12, lg: 16, full: 999,
};

export const Typography = {
  h1: { fontSize: 24, fontWeight: '700' as const },
  h2: { fontSize: 20, fontWeight: '600' as const },
  h3: { fontSize: 16, fontWeight: '600' as const },
  body: { fontSize: 14, fontWeight: '400' as const },
  caption: { fontSize: 12, fontWeight: '400' as const },
  tiny: { fontSize: 11, fontWeight: '400' as const },
};