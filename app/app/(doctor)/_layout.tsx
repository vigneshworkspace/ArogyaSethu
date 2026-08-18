import { Stack } from 'expo-router';

import { RoleGate } from '@/auth/RoleGate';

export default function DoctorLayout() {
  return (
    <RoleGate allow="doctor">
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="appointment/[id]" />
      <Stack.Screen name="xray" />
      <Stack.Screen name="prescribe" />
      <Stack.Screen name="patients" />
      <Stack.Screen name="profile" />
    </Stack>
    </RoleGate>
  );
}
