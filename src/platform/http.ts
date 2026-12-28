import { say } from "../sentences.ts";
export async function requestJSON(
  url: string,
  options: RequestInit = {},
  timeout = 15000,
): Promise<unknown> {
  const controller = new globalThis.AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeout);
  try {
    const response = await globalThis.fetch(url, {
      ...options,
      signal: controller.signal,
    });
    if (!response.ok)
      throw Error(
        say("The service is unavailable (HTTP {status}). Try again later.", {
          status: response.status,
        }),
      );
    const body: unknown = await response.json();
    return body;
  } finally {
    globalThis.clearTimeout(timer);
  }
}
