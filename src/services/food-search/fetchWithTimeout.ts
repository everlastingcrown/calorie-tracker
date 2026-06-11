export const FOOD_SEARCH_REQUEST_TIMEOUT_MS = 10000;

export async function fetchWithTimeout(
  url: string,
  timeoutMs = FOOD_SEARCH_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}
