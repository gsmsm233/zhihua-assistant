export const MODEL_OPTIONS = [
  { id: "glm-5.3-flash", label: "GLM-5.3 Flash", hint: "普通池 · 低成本文本" },
  { id: "deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash", hint: "普通池 · 低成本主力" },
  { id: "gpt-6-luna", label: "GPT-6 Luna", hint: "普通池 · 快速通用" },
  { id: "mimo-v2.6-pro", label: "MiMo V2.6 Pro", hint: "普通池 · 综合推理更强" },
  { id: "minimax-m3.1-flash", label: "MiniMax M3.1 Flash", hint: "普通池 · 多模态、速度快" },
  { id: "gemini-4-argon", label: "Gemini 4 Argon", hint: "高级池 · 视觉、长上下文与复杂报告" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", hint: "高级池 · OpenCode Go" },
  { id: "muse-spark-1.3-contributor", label: "Muse Spark 1.3 Contributor", hint: "高级池 · OpenCode Go" },
  { id: "gpt-6-sol", label: "GPT-6 Sol · Codex", hint: "高级池 · Codex 备用" },
  { id: "deepseek-v4-pro", label: "DeepSeek V4 Pro", hint: "兼容旧配置" },
  { id: "gpt-6.1-sol", label: "GPT-6.1 Sol · Codex", hint: "兼容旧配置" },
  { id: "gpt-5.6-terra", label: "GPT-5.6 Terra · Codex", hint: "兼容旧配置" },
] as const;

export type ModelPool = "normal" | "high";

export const MODEL_POOLS = {
  normal: {
    id: "normal" as const,
    label: "普通 · DeepSeek",
    hint: "日常问答、命名与基础有机题",
    models: [
      "deepseek-v4.1-flash",
      "glm-5.3-flash",
      "gpt-6-luna",
      "mimo-v2.6-pro",
      "minimax-m3.1-flash",
    ],
  },
  high: {
    id: "high" as const,
    label: "高级 · 外国大模型",
    hint: "Claude Haiku 处理常规题，Gemini 处理反应机理",
    models: [
      "claude-haiku-5-5",
      "gemini-4-argon",
      "muse-spark-1.3-contributor",
      "gpt-6-sol",
    ],
  },
};

export const HIGH_POOL_SET = new Set<string>(MODEL_POOLS.high.models);
export const NORMAL_POOL_MODELS = MODEL_POOLS.normal.models;
export const HIGH_POOL_MODELS = MODEL_POOLS.high.models;

export function normalizePool(value: string | undefined): ModelPool {
  // Old standalone model selections now belong to the advanced tier.
  return value === "high" || value === "claude" || value === "muse"
    ? "high"
    : "normal";
}

export function poolModels(pool: ModelPool): string[] {
  return MODEL_POOLS[pool].models;
}

export function isHighPoolModel(value: string): boolean {
  return HIGH_POOL_SET.has(value);
}

/** Hidden fallback chain. Never rendered in the model picker. */
export const FALLBACK_MODELS = [
  "gemini-4-argon",
  "deepseek-v4.1-flash",
] as const;

export const CODEX_MODELS = ["gpt-6-sol", "gpt-6.1-sol", "gpt-5.6-terra"] as const;
export function isCodexModel(value: string): boolean {
  return (CODEX_MODELS as readonly string[]).includes(value);
}

export function poolLabel(value: string | undefined): string {
  return MODEL_POOLS[normalizePool(value)].label;
}

export const DEFAULT_MODEL = "deepseek-v4.1-flash";
export const DEFAULT_POOL: ModelPool = "normal";
export const ALLOWED_MODELS = [
  ...MODEL_OPTIONS.map((item) => item.id),
  ...FALLBACK_MODELS.filter(
    (id) => !MODEL_OPTIONS.some((item) => item.id === id),
  ),
];

export function normalizeModel(value: string): string {
  return (ALLOWED_MODELS as readonly string[]).includes(value)
    ? value
    : DEFAULT_MODEL;
}

export function modelLabel(value: string): string {
  const known: Record<string, string> = Object.fromEntries(
    MODEL_OPTIONS.map((item) => [item.id, item.label]),
  );
  known["deepseek-v4.1-flash"] = "DeepSeek V4.1 Flash";
  known["gpt-5.6-luna"] = "GPT-5.6 Luna";
  known["gpt-6-luna"] = "GPT-6 Luna";
  return known[value] || DEFAULT_MODEL;
}
