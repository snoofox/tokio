import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { TokenPair, User } from "@/types/auth";
import { Platform } from "react-native";

export const setItem = async (key: string, value: string) => {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(key, value);
  } else {
    await SecureStore.setItemAsync(key, value);
  }
};

export const getItem = async (key: string) => {
  if (Platform.OS === "web") {
    return await AsyncStorage.getItem(key);
  } else {
    return await SecureStore.getItemAsync(key);
  }
};

export const deleteItem = async (key: string) => {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(key);
  } else {
    await SecureStore.deleteItemAsync(key);
  }
};

export const authStorage = {
  async getTokens(): Promise<TokenPair | null> {
    try {
      const raw = await getItem("token");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async setTokens(tokens: TokenPair): Promise<void> {
    await setItem("token", JSON.stringify(tokens));
  },

  async getUser(): Promise<User | null> {
    try {
      const raw = await getItem("user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async setUser(user: User): Promise<void> {
    await setItem("user", JSON.stringify(user));
  },

  async clear(): Promise<void> {
    await deleteItem("token");
    await deleteItem("user");
  },
};
