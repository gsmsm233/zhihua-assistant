import type {
  AppConfig,
  ModelInfo,
  PricingTable,
  TeamStatus,
  TeamUser,
} from "../types";
import { isCodexModel, normalizeModel, normalizePool, poolModels } from "./models";
import { buildLabSystemPrompt, buildSystemPrompt } from "../skills/organic";
import { clientVersionHeaders, signRequest } from "./client-crypto";

const BASE = import.meta.env.BASE_URL;

export interface ApiErrorOptions {
  code?: string;
  requestId?: string;
  retryable?: boolean;
  partialContent?: string;
}

export class ApiError extends Error {
  status?: number;
  detail?: string;
  code?: string;
  requestId?: string;
  retryable?: boolean;
  partialContent?: string;

  constructor(message: string, status?: number, detail?: string, options: ApiErrorOptions = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
    Object.assign(this, options);
  }
}

function safeIdentifier(value: unknown): string | undefined {
  return typeof value === "string" && /^[a-zA-Z0-9_.:/-]{1,128}$/.test(value)
    ? value : undefined;
}

export function isUserCancelled(error: unknown): boolean {
  return error instanceof ApiError
    ? error.code === "USER_CANCELLED"
    : (error as Error)?.name === "AbortError";
}

export function formatApiError(error: unknown, fallback = "生成失败，请稍后重试。"): string {
  const err = error as ApiError;
  const message = err?.message || fallback;
  const id = safeIdentifier(err?.requestId);
  return id ? `${message}\n请求编号：${id}` : message;
}

function canRetry(error: unknown): boolean {
  if (!(error instanceof ApiError) || error.partialContent?.trim()) return false;
  // A premium-pool cap is recoverable by switching to the normal pool.
  if (error.code === "PREMIUM_DAILY_LIMIT") return true;
  // Account, quota, moderation and configuration errors must not be replayed.
  if (error.status && [400, 401, 402, 403, 404, 409, 413, 422, 426, 429].includes(error.status)) return false;
  return error.retryable ?? Boolean(error.status && error.status >= 500);
}

export function normalizeBaseUrl(raw: string): string {
  let value = (raw || "").trim();
  if (!value) return "";
  value = value.replace(/\/+$/, "");
  if (!/^https?:\/\//i.test(value)) value = "https://" + value;
  value = value.replace(/\/chat\/completions$/i, "");
  value = value.replace(/\/models$/i, "");
  if (!/\/v\d+(?:beta)?$/i.test(value)) value += "/v1";
  return value;
}

let proxyAvailable: boolean | null = null;

export function setProxyAvailable(value: boolean) {
  proxyAvailable = value;
}

export function getProxyAvailable(): boolean | null {
  return proxyAvailable;
}

export function isConfigured(config: AppConfig): boolean {
  if (config.teamMode) return Boolean(config.teamToken.trim());
  return Boolean(config.baseUrl.trim() && config.apiKey.trim());
}

function shouldUseProxy(config: AppConfig): boolean {
  if (config.transport === "proxy") return true;
  if (config.transport === "direct") return false;
  return proxyAvailable === true;
}

function relativeUrl(path: string): string {
  return `${BASE.replace(/\/$/, "")}${path}`;
}

function teamBase(config: AppConfig): string {
  return (config.teamBaseUrl || "").trim().replace(/\/+$/, "");
}

function teamUrl(config: AppConfig, path: string): string {
  const base = teamBase(config);
  return base ? base + path : relativeUrl(path);
}

function teamServiceUrl(baseUrl: string, path: string): string {
  const base = String(baseUrl || "").trim().replace(/\/+$/, "");
  return base ? base + path : relativeUrl(path);
}

export async function detectProxy(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(relativeUrl("/api/health"), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = (await res.json()) as { app?: string };
    return data.app === "zhihua";
  } catch {
    return false;
  }
}

function headersFor(
  config: AppConfig,
  options: { method?: string; path?: string; body?: string } = {},
): Record<string, string> {
  const base = {
    "Content-Type": "application/json",
    Accept: "text/event-stream, application/json",
  };
  if (config.teamMode) {
    const signed = signRequest({
      method: options.method || "GET",
      path: options.path || "/api/team/models",
      token: config.teamToken.trim(),
      proofKey: config.teamProofKey,
      body: options.body || "",
    });
    return {
      ...base,
      ...signed,
      Authorization: `Bearer ${config.teamToken.trim()}`,
    };
  }
  const headers: Record<string, string> = {
    ...base,
    ...clientVersionHeaders(),
    Authorization: `Bearer ${config.apiKey.trim()}`,
  };
  if (shouldUseProxy(config)) {
    headers["x-newapi-base"] = normalizeBaseUrl(config.baseUrl);
  }
  return headers;
}

function endpoint(config: AppConfig, path: string): string {
  if (config.teamMode) {
    return teamUrl(
      config,
      path === "/models" ? "/api/team/models" : "/api/team/chat/completions",
    );
  }
  if (shouldUseProxy(config)) {
    return relativeUrl(`/api/newapi${path}`);
  }
  return normalizeBaseUrl(config.baseUrl) + path;
}

function extractDetail(text: string): string {
  if (!text) return "";
  try {
    const data = JSON.parse(text) as {
      error?: { message?: string; code?: string };
      message?: string;
      detail?: string;
    };
    return (
      data.error?.message ||
      data.message ||
      data.detail ||
      data.error?.code ||
      text
    );
  } catch {
    return text;
  }
}

function friendlyError(status: number, detail: string): ApiError {
  const suffix = detail ? `（${detail.slice(0, 240)}）` : "";
  if (status === 401)
    return new ApiError(
      "API Key 无效或已被禁用。请在 NewAPI 后台重新生成令牌。" + suffix,
      status,
      detail,
    );
  if (status === 403)
    return new ApiError(
      "这个令牌没有调用该模型的权限，或网关拒绝了请求。" + suffix,
      status,
      detail,
    );
  if (status === 404)
    return new ApiError(
      "接口地址或模型名不对。Base URL 通常以 /v1 结尾；模型 ID 要和 NewAPI 里的一致。" +
        suffix,
      status,
      detail,
    );
  if (status === 429)
    return new ApiError(
      "额度或速率受限。请到 NewAPI 后台查看这个令牌的配额与限流。" + suffix,
      status,
      detail,
    );
  if (status >= 500)
    return new ApiError(
      "模型服务暂时不可用，请稍后重试或联系管理员查看请求记录。" +
        suffix,
      status,
      detail,
    );
  return new ApiError(`请求失败（HTTP ${status}）。` + suffix, status, detail);
}

function notifyOutdated(text: string) {
  try {
    const data = JSON.parse(text) as { update?: unknown };
    if (data.update) {
      window.dispatchEvent(
        new CustomEvent("zhihua:client-outdated", { detail: data.update }),
      );
    }
  } catch {
    // ignore malformed update payloads
  }
}

async function readError(res: Response, teamMode = false): Promise<ApiError> {
  const metadata = await res.clone().json().catch(() => null);
  const error = await readErrorMessage(res, teamMode);
  error.requestId = safeIdentifier(res.headers.get("x-request-id")) || safeIdentifier(metadata?.error?.requestId);
  error.code = safeIdentifier(metadata?.error?.code) || `HTTP_${res.status}`;
  error.retryable = typeof metadata?.error?.retryable === "boolean"
    ? metadata.error.retryable : res.status === 408 || res.status >= 500;
  // Gateway credentials/configuration are not the user's login session.
  if (teamMode && error.code === "UPSTREAM_HTTP_ERROR" && res.status >= 400 && res.status < 500) {
    error.message = res.status === 429
      ? "模型渠道暂时限流，请稍后重试。"
      : "模型渠道配置、权限或额度异常，请联系管理员，无需反复重新登录。";
    error.status = res.status === 429 ? 429 : 502;
    error.retryable = false;
  }
  return error;
}

async function readErrorMessage(res: Response, teamMode = false): Promise<ApiError> {
  let detail = "";
  let text = "";
  try {
    text = await res.text();
    detail = extractDetail(text);
  } catch {
    detail = res.statusText;
  }
  if (res.status === 426) {
    notifyOutdated(text);
    return new ApiError(
      "客户端版本过低，请更新后再继续使用。",
      426,
      detail,
    );
  }
  if (teamMode && res.status === 401) {
    return new ApiError("团队登录已过期，请重新登录。", 401, detail);
  }
  if (teamMode && res.status === 403) {
    return new ApiError(
      detail
        ? detail.slice(0, 240)
        : "这个团队账号没有权限，或已被停用。",
      403,
      detail,
    );
  }
  if (teamMode && res.status === 402) {
    return new ApiError(
      detail ? detail.slice(0, 240) : "额度已用完，请联系管理员增加额度。",
      402,
      detail,
    );
  }
  if (teamMode && res.status === 422) {
    return new ApiError(
      detail ? detail.slice(0, 500) : "此话题不适用，内容已拦截。",
      422,
      detail,
    );
  }
  if (teamMode && res.status === 429) {
    return new ApiError(detail ? detail.slice(0, 240) : "请求过于频繁或今日使用已达上限，请稍后重试或联系管理员。", 429, detail);
  }
  if (teamMode && res.status === 409) {
    return new ApiError(
      detail ? detail.slice(0, 240) : "这个账号还没有分配额度。",
      409,
      detail,
    );
  }
  return friendlyError(res.status, detail);
}

function normalizeContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part)
          return String((part as { text?: unknown }).text ?? "");
        return "";
      })
      .join("");
  }
  return "";
}

function supportsTemperature(model: string): boolean {
  // Codex subscription relays commonly reject sampling parameters. Keep the
  // request minimal; channel-specific overrides belong in NewAPI, not the UI.
  return !isCodexModel(model) && !/thinking|reasoning|^o\d|o\d-/i.test(model);
}

export type ChatContent =
  | string
  | Array<
      | { type: "text"; text: string }
      | { type: "image_url"; image_url: { url: string } }
    >;

export interface StreamChatOptions {
  config: AppConfig;
  messages: {
    role: "system" | "user" | "assistant";
    content: ChatContent;
  }[];
  promptMode?: "chat" | "molecule" | "lab" | "lab-refine";
  pool?: "normal" | "high" | "claude" | "muse";
  skillEnabled?: boolean;
  systemExtra?: string;
  signal?: AbortSignal;
  onDelta: (delta: string) => void;
  onActivity?: () => void;
  onRequestId?: (requestId: string) => void;
}

export interface StreamChatResult {
  content: string;
  finishReason?: string;
  usage?: unknown;
  model?: string;
  requestedModel?: string;
  requestId?: string;
}

export async function streamChat(
  options: StreamChatOptions,
): Promise<StreamChatResult> {
  const { config, messages, signal, onDelta } = options;
  if (config.teamMode) {
    if (!config.teamToken.trim())
      throw new ApiError("团队登录已过期，请重新登录。");
  } else {
    if (!config.baseUrl.trim())
      throw new ApiError("还没有填写 NewAPI Base URL。请到「设置」里连接网关。");
    if (!config.apiKey.trim())
      throw new ApiError("还没有填写 API Key。请到「设置」里填入团队令牌。");
  }

  const requestedPool = normalizePool(options.pool || config.modelPool);
  const personalMode =
    config.connectionMode === "personal" || !config.teamMode;
  const model = config.modelPinned
    ? normalizeModel(config.model || config.teamModel || "")
    : poolModels(requestedPool)[0];
  const personalSystem =
    options.promptMode === "lab" || options.promptMode === "lab-refine"
      ? buildLabSystemPrompt(options.systemExtra || "")
      : buildSystemPrompt(
          options.skillEnabled !== false,
          options.systemExtra || "",
        );
  const requestMessages = personalMode
    ? [
        { role: "system" as const, content: personalSystem },
        ...messages.filter((message) => message.role !== "system"),
      ]
    : messages;
  const body: Record<string, unknown> = {
    model,
    messages: requestMessages,
    stream: true,
  };
  if (!personalMode) {
    if (options.promptMode) body.promptMode = options.promptMode;
    body.pool = requestedPool;
    if (options.skillEnabled !== undefined) {
      body.skillEnabled = options.skillEnabled;
    }
    if (options.systemExtra) body.systemExtra = options.systemExtra;
  } else if (shouldUseProxy(config)) {
    // The client already added the full front-end skill prompt. Tell the
    // same-origin proxy not to add a second server-side system prompt.
    body.frontendSkills = true;
  }
  if (Number.isFinite(config.temperature) && supportsTemperature(model)) {
    body.temperature = config.temperature;
  }

  let res: Response;
  try {
    const bodyString = JSON.stringify(body);
    res = await fetch(endpoint(config, "/chat/completions"), {
      method: "POST",
      headers: headersFor(config, {
        method: "POST",
        path: config.teamMode
          ? "/api/team/chat/completions"
          : "/api/newapi/chat/completions",
        body: bodyString,
      }),
      body: bodyString,
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError(
      config.teamMode
        ? "连不上团队服务。检查网络，或让管理员确认 App 服务是否在线。"
        : "连不上 NewAPI。检查手机网络、Base URL 是否正确，以及隧道是否还活着。",
      undefined,
      undefined,
      { code: "NETWORK_ERROR", retryable: true },
    );
  }

  if (!res.ok) throw await readError(res, config.teamMode);

  const requestId = safeIdentifier(res.headers.get("x-request-id"));
  if (requestId) options.onRequestId?.(requestId);
  options.onActivity?.();
  const contentType = res.headers.get("content-type") || "";
  let actualModel: string | undefined;
  const upstreamError = (raw: { message?: string; code?: string; requestId?: string; retryable?: boolean; status?: number }) =>
    new ApiError("模型服务返回错误：" + String(raw.message || "未知错误").slice(0, 240), raw.status || 502, undefined, {
      code: safeIdentifier(raw.code) || "UPSTREAM_ERROR",
      requestId: requestId || safeIdentifier(raw.requestId),
      retryable: raw.retryable ?? true,
    });
  const checkFinish = (reason?: string) => {
    if (reason === "length" || reason === "max_tokens") {
      throw new ApiError("回答达到输出长度上限，内容尚未完成。请拆分任务后重新生成。", undefined, undefined, { code: "OUTPUT_LIMIT", requestId, retryable: false });
    }
    if (reason === "content_filter") {
      throw new ApiError("模型未能完成此内容，请调整问题后重试。", 422, undefined, { code: "CONTENT_BLOCKED", requestId, retryable: false });
    }
    if (reason === "tool_calls" || reason === "function_call") {
      throw new ApiError("模型返回了当前应用不支持的工具调用，回答尚未完成。", undefined, undefined, { code: "UNSUPPORTED_COMPLETION", requestId, retryable: false });
    }
  };

  if (contentType.includes("application/json")) {
    let data;
    try { data = await res.json(); }
    catch (cause) {
      if (signal?.aborted) throw cause;
      throw new ApiError("模型返回的数据不是合法 JSON，请重试。", 502, undefined, { code: "INVALID_RESPONSE", requestId, retryable: true });
    }
    if (data?.error) throw upstreamError(data.error);
    const choice = data?.choices?.[0];
    const content = normalizeContent(choice?.message?.content ?? choice?.delta?.content);
    if (content) onDelta(content);
    try { checkFinish(choice?.finish_reason); }
    catch (error) { (error as ApiError).partialContent = content || undefined; throw error; }
    if (!content.trim()) throw new ApiError("模型没有返回有效内容，请重试。", 502, undefined, { code: "EMPTY_CONTENT", requestId, retryable: true });
    return { content, finishReason: choice?.finish_reason, usage: data.usage, requestId, model: safeIdentifier(data.model) };
  }

  if (!contentType.includes("text/event-stream")) {
    await res.body?.cancel();
    throw new ApiError("模型服务返回了不支持的响应格式，请联系管理员。", 502, undefined, { code: "UNSUPPORTED_RESPONSE", requestId, retryable: true });
  }
  if (!res.body) throw new ApiError("模型服务返回了空响应，请重试。", 502, undefined, { code: "EMPTY_RESPONSE", requestId, retryable: true });

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "", content = "";
  let finishReason: string | undefined;
  let usage: unknown;
  let done = false;
  let eventData: string[] = [];
  const handleData = (payload: string) => {
    if (!payload) return;
    if (payload === "[DONE]") { done = true; return; }
    let json;
    try { json = JSON.parse(payload); }
    catch { throw new ApiError("模型响应数据不完整或已损坏，请重试。", 502, undefined, { code: "MALFORMED_STREAM", requestId, retryable: !content }); }
    if (json.error) throw upstreamError(json.error);
    actualModel = safeIdentifier(json.model) || actualModel;
    if (json.usage) usage = json.usage;
    const choice = json.choices?.[0];
    if (!choice) return;
    // Reasoning activity is not visible answer content and must not prevent retry.
    if (normalizeContent(choice.delta?.reasoning_content)) onDelta("");
    const delta = normalizeContent(choice.delta?.content ?? choice.message?.content);
    if (delta) { content += delta; onDelta(delta); }
    if (choice.finish_reason) finishReason = choice.finish_reason;
  };
  const dispatch = () => {
    if (!eventData.length) return;
    const payload = eventData.join("\n"); eventData = []; handleData(payload);
  };
  const line = (value: string) => {
    if (value.endsWith("\r")) value = value.slice(0, -1);
    if (!value) dispatch();
    else if (value.startsWith("data:")) {
      // Preserve compatibility with gateways omitting blank separators between
      // otherwise complete JSON events, while still accepting multiline data.
      if (eventData.length) {
        const pending = eventData.join("\n");
        let complete = pending === "[DONE]";
        if (!complete) { try { JSON.parse(pending); complete = true; } catch { /* multiline record */ } }
        if (complete) dispatch();
      }
      if (!done) eventData.push(value.slice(5).trimStart());
    }
  };

  try {
    while (!done) {
      const { value, done: streamDone } = await reader.read();
      if (streamDone) break;
      options.onActivity?.();
      buffer += decoder.decode(value, { stream: true });
      let end = buffer.indexOf("\n");
      while (end >= 0 && !done) {
        line(buffer.slice(0, end)); buffer = buffer.slice(end + 1);
        end = buffer.indexOf("\n");
      }
    }
    if (!done) {
      buffer += decoder.decode();
      if (buffer) line(buffer);
      dispatch();
    }
    checkFinish(finishReason);
    // A provider finish reason or [DONE] is sufficient; a bare socket EOF is not.
    if (!done && !finishReason) throw new ApiError("生成连接已结束，但未收到完成确认。当前内容为未完成草稿。", 502, undefined, { code: "INCOMPLETE_STREAM", requestId, retryable: !content });
    if (!content.trim()) throw new ApiError("模型没有返回有效内容，请重试。", 502, undefined, { code: "EMPTY_CONTENT", requestId, retryable: true });
  } catch (cause) {
    if ((cause as Error)?.name === "AbortError" || signal?.aborted) throw cause;
    const error = cause instanceof ApiError ? cause : new ApiError("生成连接中断，已保留当前草稿。请重试。", 502, undefined, { code: "STREAM_INTERRUPTED", requestId, retryable: !content });
    error.partialContent ||= content || undefined;
    throw error;
  } finally {
    try { await reader.cancel(); } catch { /* already closed/aborted */ }
    reader.releaseLock();
  }
  return { content, finishReason, usage, requestId, model: actualModel };
}

export async function fetchModels(config: AppConfig): Promise<ModelInfo[]> {
  if (config.teamMode) {
    if (!config.teamToken.trim())
      throw new ApiError("团队登录已过期，请重新登录。");
  } else {
    if (!config.baseUrl.trim())
      throw new ApiError("还没有填写 NewAPI Base URL。");
    if (!config.apiKey.trim()) throw new ApiError("还没有填写 API Key。");
  }

  let res: Response;
  try {
    res = await fetch(endpoint(config, "/models"), {
      headers: headersFor(config, {
        method: "GET",
        path: config.teamMode ? "/api/team/models" : "/api/newapi/models",
      }),
    });
  } catch (err) {
    throw new ApiError(
      config.teamMode
        ? "连不上团队服务。检查网络，或让管理员确认 App 服务是否在线。"
        : "连不上 NewAPI 的模型列表接口。检查网络与 Base URL。",
      undefined,
      (err as Error)?.message,
    );
  }
  if (!res.ok) throw await readError(res, config.teamMode);
  const data = (await res.json()) as {
    data?: { id?: string }[];
    models?: { id?: string; name?: string }[];
  };
  const list = (data.data || data.models || []) as {
    id?: string;
    name?: string;
  }[];
  const ids = list
    .map((m) => m.id || m.name || "")
    .filter((id): id is string => Boolean(id));
  return Array.from(new Set(ids)).sort().map((id) => ({ id }));
}

export async function testConnection(
  config: AppConfig,
): Promise<{ models: ModelInfo[]; latencyMs: number }> {
  const start = performance.now();
  const models = await fetchModels(config);
  return { models, latencyMs: Math.round(performance.now() - start) };
}

export function toChatMessages(
  messages: { role: string; content: string }[],
): { role: "user" | "assistant"; content: string }[] {
  return messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));
}

/* ---------- team accounts ---------- */

export async function fetchTeamStatus(
  baseUrl = "",
): Promise<TeamStatus | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(teamServiceUrl(baseUrl, "/api/team/status"), {
      signal: controller.signal,
      headers: { Accept: "application/json", ...clientVersionHeaders() },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<TeamStatus>;
    return {
      enabled: Boolean(data.enabled),
      teamName: String(data.teamName || ""),
      registrationOpen: Boolean(data.registrationOpen),
      inviteRequired: Boolean(data.inviteRequired),
      mode: data.mode === "accounts" ? "accounts" : "none",
    };
  } catch {
    return null;
  }
}

interface AuthResult {
  token: string;
  proofKey: string;
  user: TeamUser;
  teamName: string;
  quotaPerUsd: number;
  created?: boolean;
  inviteBonus?: { molecules: number; inviter: string };
}

async function accountRequest(
  baseUrl: string,
  pathName: string,
  options: { method?: string; body?: unknown; token?: string } = {},
): Promise<AuthResult> {
  let res: Response;
  try {
    res = await fetch(teamServiceUrl(baseUrl, pathName), {
      method: options.method || "GET",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...clientVersionHeaders(),
        ...(options.token
          ? { Authorization: `Bearer ${options.token.trim()}` }
          : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (err) {
    throw new ApiError(
      "连不上团队服务。检查网络，或让管理员确认 App 服务是否在线。",
      undefined,
      (err as Error)?.message,
    );
  }

  const text = await res.text();
  if (!res.ok) {
    const detail = extractDetail(text);
    if (res.status === 426) {
      notifyOutdated(text);
      throw new ApiError(
        "客户端版本过低，请更新后再继续使用。",
        426,
        detail,
      );
    }
    if (res.status === 429) {
      throw new ApiError(detail || "尝试次数过多，请稍后再试。", 429, detail);
    }
    if (res.status === 404) {
      throw new ApiError(detail || "团队账号系统未启用。", 404, detail);
    }
    throw new ApiError(detail || "请求失败。", res.status, detail);
  }

  try {
    const data = JSON.parse(text) as AuthResult;
    if (!data?.token || !data?.user || !data?.proofKey) {
      throw new Error("missing token/user/proof");
    }
    return data;
  } catch {
    throw new ApiError("团队服务返回了无法解析的数据。");
  }
}

export async function requestEmailCode(
  email: string,
  purpose: "register" | "reset",
  baseUrl = "",
): Promise<{ expiresIn: number }> {
  let res: Response;
  try {
    res = await fetch(teamServiceUrl(baseUrl, "/api/auth/email-code"), {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...clientVersionHeaders(),
      },
      body: JSON.stringify({ email, purpose }),
    });
  } catch (err) {
    throw new ApiError(
      "连不上团队服务。检查网络，或让管理员确认 App 服务是否在线。",
      undefined,
      (err as Error)?.message,
    );
  }
  const text = await res.text();
  if (!res.ok) {
    const detail = extractDetail(text);
    if (res.status === 426) notifyOutdated(text);
    throw new ApiError(detail || "验证码发送失败。", res.status, detail);
  }
  try {
    const data = JSON.parse(text) as { expiresIn?: number };
    return { expiresIn: Number(data.expiresIn) || 600 };
  } catch {
    return { expiresIn: 600 };
  }
}

export async function accountRegister(
  email: string,
  password: string,
  code: string,
  name = "",
  baseUrl = "",
  inviteCode = "",
): Promise<AuthResult> {
  return accountRequest(baseUrl, "/api/auth/register", {
    method: "POST",
    body: { email, password, code, name, inviteCode },
  });
}

export async function accountResetPassword(
  email: string,
  password: string,
  code: string,
  baseUrl = "",
): Promise<AuthResult> {
  return accountRequest(baseUrl, "/api/auth/reset-password", {
    method: "POST",
    body: { email, password, code },
  });
}

export async function reportViolation(
  config: AppConfig,
  category: string,
  reason: string,
): Promise<{
  warnings?: number;
  remaining?: number;
  banned?: boolean;
  threshold?: number;
} | null> {
  if (!config.teamMode || !config.teamToken.trim() || !config.teamProofKey) {
    return null;
  }
  const path = "/api/team/violation";
  const body = JSON.stringify({ category, reason });
  try {
    const res = await fetch(teamUrl(config, path), {
      method: "POST",
      headers: headersFor(config, { method: "POST", path, body }),
      body,
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      warnings?: number;
      remaining?: number;
      banned?: boolean;
      threshold?: number;
    };
  } catch {
    return null;
  }
}

export async function accountQuick(  email: string,
  password: string,
  baseUrl = "",
  inviteCode = "",
): Promise<AuthResult> {
  return accountRequest(baseUrl, "/api/auth/quick", {
    method: "POST",
    body: { email, password, inviteCode },
  });
}

export async function accountLogin(
  email: string,
  password: string,
  baseUrl = "",
): Promise<AuthResult> {
  return accountRequest(baseUrl, "/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
}

export async function accountMe(
  token: string,
  proofKey: string,
  baseUrl = "",
): Promise<{ user: TeamUser; teamName: string; quotaPerUsd: number } | null> {
  if (!token.trim() || !proofKey) return null;
  try {
    const path = "/api/auth/me";
    const res = await fetch(teamServiceUrl(baseUrl, path), {
      headers: {
        Accept: "application/json",
        ...clientVersionHeaders(),
        ...signRequest({
          method: "GET",
          path,
          token: token.trim(),
          proofKey,
        }),
        Authorization: `Bearer ${token.trim()}`,
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      user: TeamUser;
      teamName: string;
      quotaPerUsd: number;
    };
  } catch {
    return null;
  }
}

export async function fetchPricing(
  baseUrl = "",
): Promise<PricingTable | null> {
  try {
    const res = await fetch(teamServiceUrl(baseUrl, "/api/pricing"), {
      headers: { Accept: "application/json", ...clientVersionHeaders() },
    });
    if (!res.ok) return null;
    return (await res.json()) as PricingTable;
  } catch {
    return null;
  }
}
