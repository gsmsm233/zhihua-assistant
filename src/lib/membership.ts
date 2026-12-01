import type { AppConfig } from "../types";

export function isVipActive(
  config: Pick<AppConfig, "teamVip" | "teamVipExpiresAt">,
  now = Date.now(),
): boolean {
  return Boolean(config.teamVip && Number.isFinite(config.teamVipExpiresAt) && config.teamVipExpiresAt > now);
}

export function membershipConfig(user: {
  vip?: boolean;
  vipExpiresAt?: number;
  dailyQuota?: number;
  quotaTotal: number;
}): Pick<AppConfig, "teamVip" | "teamVipExpiresAt" | "teamDailyQuota"> {
  const expiry = Number(user.vipExpiresAt) || 0;
  return {
    teamVip: Boolean(user.vip && expiry > Date.now()),
    teamVipExpiresAt: expiry,
    teamDailyQuota: user.dailyQuota ?? user.quotaTotal,
  };
}

export function formatVipExpiry(expiresAt: number): string {
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) return "租期待同步";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(expiresAt));
}
