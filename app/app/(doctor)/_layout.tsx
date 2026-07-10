import { Stack } from 'expo-router';

export default function DoctorLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="appointment/[id]" />
      <Stack.Screen name="xray" />
      <Stack.Screen name="prescribe" />
      <Stack.Screen name="patients" />
    </Stack>
  );
}
