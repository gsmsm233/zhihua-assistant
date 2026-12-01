declare const __APP_VERSION__: string;

export const CLIENT_VERSION =
  typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "0.0.0";

export interface AppUpdateConfig {
  latestVersion: string;
  minVersion: string;
  updateUrl: string;
  message: string;
  mandatory: boolean;
}

export function versionAtLeast(current: string, minimum: string): boolean {
  const parse = (value: string) =>
    String(value || "")
      .replace(/^v/i, "")
      .split(".")
      .map((part) => Number.parseInt(part, 10) || 0);
  const a = parse(current);
  const b = parse(minimum);
  for (let i = 0; i < Math.max(a.length, b.length, 3); i += 1) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return true;
}

export function isOutdated(config: AppUpdateConfig): boolean {
  return !versionAtLeast(CLIENT_VERSION, config.minVersion);
}

function appBase(baseUrl: string): string {
  const base = String(baseUrl || "").trim().replace(/\/+$/, "");
  return base;
}

export async function fetchAppUpdateConfig(
  baseUrl = "",
): Promise<AppUpdateConfig | null> {
  try {
    const base = appBase(baseUrl);
    const url = base ? base + "/api/app/config" : "api/app/config";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "X-Client-Version": CLIENT_VERSION,
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as AppUpdateConfig;
  } catch {
    return null;
  }
}
