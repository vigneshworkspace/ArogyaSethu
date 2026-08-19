// Pharmacy portal layout.
//
// <RoleGate allow="pharmacy"> is load-bearing, not decoration: without it any
// signed-in account (a patient included) could deep-link into the queue and the
// stock screens. It mirrors (patient)/_layout.tsx and (doctor)/_layout.tsx —
// a cross-portal entry is bounced to the caller's own portal home.
//
// The gate is a client-side guard on top of the server's RBAC, never instead of
// it: `/api/prescriptions/` and `/api/inventory/` are enforced by
// core.permissions (IsDoctorOrPharmacy / IsPharmacy) as well.
import { Stack } from 'expo-router';

import { RoleGate } from '@/auth/RoleGate';

export default function PharmacyLayout() {
  return (
    <RoleGate allow="pharmacy">
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="inventory" />
    </Stack>
    </RoleGate>
  );
}
