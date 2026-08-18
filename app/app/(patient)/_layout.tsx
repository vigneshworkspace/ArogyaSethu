import { Stack } from 'expo-router';

import { RoleGate } from '@/auth/RoleGate';
import { NotificationsProvider } from '@/notifications/NotificationsProvider';

export default function PatientLayout() {
  return (
    <RoleGate allow="patient">
    <NotificationsProvider>
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="triage" />
      <Stack.Screen name="reports" />
      <Stack.Screen name="doctors" />
      <Stack.Screen name="appointments" />
      <Stack.Screen name="search" />
      <Stack.Screen name="doctor/[id]" />
      <Stack.Screen name="triage-pain" />
      <Stack.Screen name="reports-uploaded" />
      <Stack.Screen name="payment" />
      <Stack.Screen name="prescriptions" />
      <Stack.Screen name="map" />
      <Stack.Screen name="medchat" />
      <Stack.Screen name="risk" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="health-records" />
      <Stack.Screen name="my-profile" />
      <Stack.Screen name="reports-analysis" />
    </Stack>
    </NotificationsProvider>
    </RoleGate>
  );
}
