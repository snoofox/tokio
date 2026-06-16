import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createMMKV } from "react-native-mmkv";
import { TokenPair } from "@/types/auth";
import { Platform } from "react-native";

export const authStorage = {
  async getItem(key: string) {
    if (Platform.OS === "web") {
      return await AsyncStorage.getItem(key);
    } else {
      return await SecureStore.getItemAsync(key);
    }
  },

  async setItem(key: string, value: string) {
    if (Platform.OS === "web") {
      await AsyncStorage.setItem(key, value);
    } else {
      await SecureStore.setItemAsync(key, value);
    }
  },

  async removeItem(key: string) {
    if (Platform.OS === "web") {
      await AsyncStorage.removeItem(key);
    } else {
      await SecureStore.deleteItemAsync(key);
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

const storage = Platform.OS === "web" ? undefined : createMMKV();

export const appStorage = {
  async getItem(key: string) {
    if (Platform.OS === "web") return await AsyncStorage.getItem(key);
    return storage!.getString(key) || null;
  },
  async setItem(key: string, value: string) {
    if (Platform.OS === "web") await AsyncStorage.setItem(key, value);
    else storage!.set(key, value);
  },
  async removeItem(key: string) {
    if (Platform.OS === "web") await AsyncStorage.removeItem(key);
    else storage!.remove(key);
  },
};
