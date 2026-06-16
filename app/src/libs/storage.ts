import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TokenPair } from "@/types/auth";
import { Platform } from "react-native";

export const authStorage = {
  async getItem(key: string) {
    const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, "_");
    if (Platform.OS === "web") {
      return await AsyncStorage.getItem(safeKey);
    } else {
      return await SecureStore.getItemAsync(safeKey);
    }
  },

  async setItem(key: string, value: string) {
    const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, "_");
    if (Platform.OS === "web") {
      await AsyncStorage.setItem(safeKey, value);
    } else {
      await SecureStore.setItemAsync(safeKey, value);
    }
  },

  async removeItem(key: string) {
    const safeKey = key.replace(/[^a-zA-Z0-9._-]/g, "_");
    if (Platform.OS === "web") {
      await AsyncStorage.removeItem(safeKey);
    } else {
      await SecureStore.deleteItemAsync(safeKey);
    }
  },

  async getTokens(): Promise<TokenPair | null> {
    try {
      const raw = await this.getItem("token");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async setTokens(tokens: TokenPair): Promise<void> {
    await this.setItem("token", JSON.stringify(tokens));
  },

  async getAuthenticated(): Promise<boolean> {
    try {
      const raw = await this.getItem("authenticated");
      return raw === "true";
    } catch {
      return false;
    }
  },

  async setAuthenticated(val: boolean): Promise<void> {
    await this.setItem("authenticated", val ? "true" : "false");
  },

  async clear(): Promise<void> {
    await this.removeItem("token");
    await this.removeItem("authenticated");
  },
};

export const appStorage = {
  async getItem(key: string) {
    return await AsyncStorage.getItem(key);
  },
  async setItem(key: string, value: string) {
    await AsyncStorage.setItem(key, value);
  },
  async removeItem(key: string) {
    await AsyncStorage.removeItem(key);
  },
};
