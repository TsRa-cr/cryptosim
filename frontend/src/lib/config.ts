export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000";

function withLocalFallback(baseUrl: string) {
  const normalized = baseUrl.replace(/\/$/, "");
  const isLocal8000 = normalized === "http://127.0.0.1:8000" || normalized === "http://localhost:8000";
  return isLocal8000 ? [normalized, "http://127.0.0.1:8001"] : [normalized];
}

export const API_BASE_URLS = withLocalFallback(API_BASE_URL);
