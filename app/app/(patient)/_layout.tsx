import { Stack } from 'expo-router';

export default function PatientLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="reports" />
      <Stack.Screen name="doctors" />
      <Stack.Screen name="search" />
      <Stack.Screen name="doctor/[id]" />
      <Stack.Screen name="triage-pain" />
      <Stack.Screen name="reports-uploaded" />
    </Stack>
  );
}
