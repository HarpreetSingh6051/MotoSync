import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// Node renders web pages without window; native must still persist sessions.
const isWebServer = Platform.OS === "web" && typeof window === "undefined";
export const sessionStorage = {
  getItem: async (key: string): Promise<string | null> =>
    isWebServer ? null : AsyncStorage.getItem(key),
  setItem: async (key: string, value: string): Promise<void> => {
    if (!isWebServer) await AsyncStorage.setItem(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    if (!isWebServer) await AsyncStorage.removeItem(key);
  },
};
