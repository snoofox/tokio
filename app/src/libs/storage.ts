import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TokenPair, User } from "@/types/auth";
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

  async getUser(): Promise<User | null> {
    try {
      const raw = await this.getItem("user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async setUser(user: User): Promise<void> {
    await this.setItem("user", JSON.stringify(user));
  },

  async saveMe(tokens: TokenPair, user: User): Promise<void> {
    await authStorage.setTokens(tokens);
    await authStorage.setUser(user);
  },

  async clear(): Promise<void> {
    await this.removeItem("token");
    await this.removeItem("user");
  },
};
