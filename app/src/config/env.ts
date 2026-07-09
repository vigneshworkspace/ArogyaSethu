// Single typed access point for EXPO_PUBLIC_* environment variables (see §13).
// EXPO_PUBLIC_* values are inlined into the JS bundle at build/start time by Metro.
// Changing app/.env requires restarting Metro with a cache clear: `npx expo start -c`.
export const ENV = {
  CLERK_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '',
  DJANGO_URL: process.env.EXPO_PUBLIC_DJANGO_URL ?? 'http://10.0.2.2:8000',
  GATEWAY_URL: process.env.EXPO_PUBLIC_GATEWAY_URL ?? 'http://10.0.2.2:8001',
  MODELS_BASE_URL: process.env.EXPO_PUBLIC_MODELS_BASE_URL ?? '',
  AGORA_APP_ID: process.env.EXPO_PUBLIC_AGORA_APP_ID ?? '',
  EMERGENCY_NUMBER: process.env.EXPO_PUBLIC_EMERGENCY_NUMBER ?? '112',
} as const;
