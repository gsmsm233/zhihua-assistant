export const QUOTA_PER_USD = 500000;
// 1 元 = 100 分子；美元按 ¥7.2/$1 折算为 720 分子。
export const MOLECULES_PER_YUAN = 100;
export const MOLECULES_PER_USD = 720;

export function formatQuota(units: number, perUsd = QUOTA_PER_USD): string {
  const value = Number(units) || 0;
  const molecules = Math.round(
    (value / (perUsd || QUOTA_PER_USD)) * MOLECULES_PER_USD,
  );
  return `${molecules.toLocaleString("zh-CN")} 分子`;
}

export function quotaPercent(remaining: number, total: number): number {
  if (!total) return 0;
  return Math.max(0, Math.min(100, (Number(remaining) / Number(total)) * 100));
}
