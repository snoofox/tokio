import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TokenPair } from "@/types/auth";
import { Platform } from "react-native";

export const authStorage = {
  async getTokens(): Promise<TokenPair | null> {
    try {
      const raw =
        Platform.OS === "web"
          ? await AsyncStorage.getItem("token")
          : await SecureStore.getItemAsync("token");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async setTokens(tokens: TokenPair): Promise<void> {
    const val = JSON.stringify(tokens);
    if (Platform.OS === "web") {
      await AsyncStorage.setItem("token", val);
    } else {
      await SecureStore.setItemAsync("token", val);
    }
  },

  async getAuthenticated(): Promise<boolean> {
    try {
      const raw =
        Platform.OS === "web"
          ? await AsyncStorage.getItem("authenticated")
          : await SecureStore.getItemAsync("authenticated");
      return raw === "true";
    } catch {
      return false;
    }
  },

  async setAuthenticated(val: boolean): Promise<void> {
    const str = val ? "true" : "false";
    if (Platform.OS === "web") {
      await AsyncStorage.setItem("authenticated", str);
    } else {
      await SecureStore.setItemAsync("authenticated", str);
    }
  },

  async clear(): Promise<void> {
    if (Platform.OS === "web") {
      await AsyncStorage.removeItem("token");
      await AsyncStorage.removeItem("authenticated");
    } else {
      await SecureStore.deleteItemAsync("token");
      await SecureStore.deleteItemAsync("authenticated");
    }
  },
};
