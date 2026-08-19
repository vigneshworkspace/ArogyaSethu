// Admin route-group layout. The group shipped without one, so all four admin
// screens — including the role editor at /(admin)/users — rendered for ANY
// signed-in user who deep-linked into them. Django still 403s the calls
// (every adminportal view is `permission_classes = [IsAdmin]`), so no data
// leaked, but the console UI did, and a non-admin was handed a role editor that
// looked usable. RoleGate closes that: it reads Clerk `publicMetadata.role` off
// the cached session (no network round-trip, so an offline cold start still
// resolves) and redirects any other role to its own portal home.
//
// Modelled on app/(patient)/_layout.tsx, minus NotificationsProvider — that
// store is patient chrome and no admin screen reads it.
import { Stack } from 'expo-router';

import { RoleGate } from '@/auth/RoleGate';

export default function AdminLayout() {
  return (
    <RoleGate allow="admin">
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="users" />
        <Stack.Screen name="triage-log" />
        <Stack.Screen name="models" />
      </Stack>
    </RoleGate>
  );
}
