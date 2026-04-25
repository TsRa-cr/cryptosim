import { API_BASE_URLS } from "@/lib/config";
import type { TokenResponse } from "@/lib/types";

const accessTokenKey = "cryptosim-access-token";
const refreshTokenKey = "cryptosim-refresh-token";

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function getAccessToken(): string | null {
  if (!canUseStorage()) return null;
  return window.localStorage.getItem(accessTokenKey);
}

export function getRefreshToken(): string | null {
  if (!canUseStorage()) return null;
  return window.localStorage.getItem(refreshTokenKey);
}

export function setAuthTokens(accessToken: string, refreshToken: string) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(accessTokenKey, accessToken);
  window.localStorage.setItem(refreshTokenKey, refreshToken);
}

export function clearAuthTokens() {
  if (!canUseStorage()) return;
  window.localStorage.removeItem(accessTokenKey);
  window.localStorage.removeItem(refreshTokenKey);
}

export async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  let response: Response | null = null;
  for (const baseUrl of API_BASE_URLS) {
    try {
      response = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store"
      });
      if (response.status !== 404 || API_BASE_URLS.length === 1) break;
    } catch {
      response = null;
    }
  }
  if (!response) {
    clearAuthTokens();
    return null;
  }
  if (!response.ok) {
    clearAuthTokens();
    return null;
  }
  const payload = (await response.json()) as TokenResponse;
  setAuthTokens(payload.access_token, payload.refresh_token);
  return payload.access_token;
}
