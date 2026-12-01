// Admin-only presentation and request helpers; never call a service.
const QUOTA_PER_USD = 500000;
export type VipAction = "grant30" | "extend30" | "revoke";
export const vipActionLabel: Record<VipAction, string> = {
  grant30: "开通30天",
  extend30: "续期30天",
  revoke: "取消VIP",
};

export function quotaToUsd(quota: number): string {
  return (quota / QUOTA_PER_USD).toFixed(6).replace(/\.?0+$/, "") || "0";
}

export function usdToQuota(value: string): number {
  if (!value.trim() || !/^\d+(?:\.\d+)?$/.test(value.trim())) {
    throw new Error("请输入有效的非负美元额度，0 为合法额度。");
  }
  const quota = Math.round(Number(value) * QUOTA_PER_USD);
  if (!Number.isSafeInteger(quota) || quota < 0 || quota > 1_000_000_000 || Number(value) > 2000) {
    throw new Error("每日额度须在 $0 至 $2000 之间（最多 1,000,000,000 额度单位）。");
  }
  return quota;
}

export function isVipActive(account: { vip?: boolean; vipExpiresAt?: number }, now = Date.now()): boolean {
  return Boolean(account.vip && (account.vipExpiresAt === undefined || account.vipExpiresAt > now));
}

export function formatVipExpiry(value?: number): string {
  if (!value || !Number.isFinite(value)) return "未提供到期日";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(value) + "（北京时间）";
}

export function dailyQuotaPatch(vip: boolean, usd: string, followDefault: boolean, reset: boolean) {
  const quota = followDefault ? null : usdToQuota(usd);
  return {
    ...(vip ? { vipDailyQuota: quota } : { dailyQuota: quota }),
    ...(reset ? { resetUsage: true } : {}),
  };
}
