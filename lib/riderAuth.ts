import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { apiUrl } from "./environment";
import { sessionStorage } from "./sessionStorage";

export interface RiderIdentity {
  id: string;
  name: string;
  email: string | null;
  isGuest: boolean;
}
interface Grant {
  user: RiderIdentity;
  accessToken: string;
  refreshToken?: string;
}
export class AuthError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly retryAfter = 0,
  ) {
    super(message);
  }
}
function failure(error: unknown) {
  if (!axios.isAxiosError(error)) return error;
  const response = error.response;
  const seconds = Number(
    response?.data?.retryAfter ?? response?.headers?.["retry-after"] ?? 0,
  );
  const message = response?.data?.message;
  return new AuthError(
    Array.isArray(message)
      ? message.join(". ")
      : message || "Couldn’t reach MotoSync. Check your connection and retry.",
    response?.status,
    Number.isFinite(seconds) ? seconds : 0,
  );
}
const web = Platform.OS === "web",
  key = "motosync.rider.refresh";
const http = axios.create({
  timeout: 15000,
  withCredentials: web,
  headers: { "X-MotoSync-Client": web ? "web" : "native" },
});
let grant: Grant | null = null;
const listeners = new Set<() => void>();
export const currentSession = () => grant;
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
async function save(next: Grant | null) {
  if (!web) {
    if (next?.refreshToken)
      await SecureStore.setItemAsync(key, next.refreshToken, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    else await SecureStore.deleteItemAsync(key);
  }
  grant = next ? { accessToken: next.accessToken, user: next.user } : null;
  listeners.forEach((fn) => fn());
}
async function tokenBody() {
  return web
    ? {}
    : { refreshToken: (await SecureStore.getItemAsync(key)) ?? undefined };
}
let refreshing: Promise<void> | undefined;
async function refresh() {
  if (!refreshing)
    refreshing = (async () => {
      const body = await tokenBody();
      if (!web && !body.refreshToken)
        throw new AuthError("Sign in to your rider account.", 401);
      try {
        const result = await http.post<Grant>(apiUrl("auth/refresh"), body);
        await save(result.data);
      } catch (e) {
        if (axios.isAxiosError(e) && e.response?.status === 401)
          await save(null);
        throw failure(e);
      }
    })().finally(() => {
      refreshing = undefined;
    });
  return refreshing;
}
export async function restore() {
  try {
    await refresh();
    return;
  } catch (e) {
    if (!(e instanceof AuthError && e.status === 401)) throw e;
  }
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!url) return;
  const legacyKey = "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token";
  const stored = await sessionStorage.getItem(legacyKey);
  if (!stored) return;
  const token = JSON.parse(stored)?.access_token;
  if (!token) return;
  const result = await http.post<Grant>(
    apiUrl("auth/migrate"),
    {},
    { headers: { Authorization: "Bearer " + token } },
  );
  await save(result.data);
  await sessionStorage.removeItem(legacyKey);
}

type RetryConfig = InternalAxiosRequestConfig & {
  riderRequest?: string;
  retried?: boolean;
};
http.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const cfg = error.config as RetryConfig | undefined;
    if (!cfg?.riderRequest || cfg.retried || error.response?.status !== 401)
      throw error;
    cfg.retried = true;
    const original = cfg.riderRequest;
    if (!grant || grant.user.id !== original) throw error;
    if (cfg.headers.Authorization === "Bearer " + grant?.accessToken)
      await refresh();
    if (grant?.user.id !== original) throw error;
    cfg.headers.Authorization = "Bearer " + grant.accessToken;
    return http.request(cfg);
  },
);
async function authorized<T>(
  path: string,
  body?: unknown,
  method?: "GET" | "POST" | "PATCH" | "DELETE",
) {
  if (!grant) throw new AuthError("Sign in to your rider account.", 401);
  try {
    const result = await http.request<T>({
      url: apiUrl(path),
      method: method ?? (body === undefined ? "GET" : "POST"),
      data: body,
      riderRequest: grant.user.id,
      headers: { Authorization: "Bearer " + grant.accessToken },
    } as RetryConfig);
    if (result.data == null || typeof result.data === "string")
      throw new Error("The API returned an invalid response.");
    return result.data;
  } catch (e) {
    throw failure(e);
  }
}
export { authorized as riderRequest };
export type AuthAction = "login" | "register" | "guest" | "upgrade-guest";
export async function authenticate(
  action: AuthAction,
  body: Record<string, string> = {},
) {
  try {
    const next =
      action === "upgrade-guest"
        ? await authorized<Grant>("auth/upgrade-guest", body)
        : (await http.post<Grant>(apiUrl("auth/" + action), body)).data;
    if (!next?.user?.id || !next.accessToken || (!web && !next.refreshToken))
      throw new Error("Invalid authentication response.");
    await save(next);
  } catch (e) {
    throw failure(e);
  }
}
export async function signOut() {
  if (refreshing) await refreshing.catch(() => {});
  try {
    await http.post(apiUrl("auth/logout"), await tokenBody());
    await save(null);
  } catch (e) {
    throw failure(e);
  }
}
