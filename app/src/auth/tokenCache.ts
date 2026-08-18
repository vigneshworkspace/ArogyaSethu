// Clerk token cache: SecureStore on native, in-memory on web / on failure.
// Structural shape matches @clerk/clerk-expo's TokenCache prop (no fragile
// type import).
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const mem = new Map<string, string>();

export const tokenCache = {
  async getToken(key: string): Promise<string | null> {
    try {
      if (Platform.OS === 'web') return mem.get(key) ?? null;
      return await SecureStore.getItemAsync(key);
    } catch {
      return mem.get(key) ?? null;
    }
  },
  async saveToken(key: string, value: string): Promise<void> {
    try {
      if (Platform.OS === 'web') {
        mem.set(key, value);
        return;
      }
      await SecureStore.setItemAsync(key, value);
    } catch {
      mem.set(key, value);
    }
  },
};
