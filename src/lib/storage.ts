import type {
  AppConfig,
  ChatSession,
  SavedStructure,
} from "../types";
import { DEFAULT_MODEL, DEFAULT_POOL, normalizeModel, normalizePool } from "./models";

const PREFIX = "zhihua.v1.";
const K_CONFIG = PREFIX + "config";
const K_SESSIONS = PREFIX + "sessions";
const K_ACTIVE = PREFIX + "activeSession";
const K_LIBRARY = PREFIX + "library";
const K_PROXY = PREFIX + "proxyAvailable";

export const DEFAULT_CONFIG: AppConfig = {
  baseUrl: "",
  apiKey: "",
  model: DEFAULT_MODEL,
  modelPinned: false,
  modelPool: DEFAULT_POOL,
  transport: "auto",
  skillEnabled: true,
  temperature: 0.4,
  systemExtra: "",
  connectionMode: "personal",
  teamMode: false,
  teamToken: "",
  teamProofKey: "",
  teamName: "",
  teamEmail: "",
  teamUserName: "",
  teamModel: "",
  teamBaseUrl: "",
  teamRole: "",
  teamVip: false,
  teamVipExpiresAt: 0,
  teamDailyQuota: 0,
  teamQuotaTotal: 0,
  teamQuotaRemaining: 0,
  teamQuotaUsed: 0,
  teamInviteCode: "",
  teamBonusQuota: 0,
  teamBonusMolecules: 0,
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be unavailable in private mode; the app keeps working in memory.
  }
}

export function loadConfig(): AppConfig {
  const saved = read<Partial<AppConfig>>(K_CONFIG, {});
  const pinned = saved.modelPinned === true;
  const savedModel = normalizeModel(saved.model || DEFAULT_CONFIG.model);
  const modelPool = normalizePool(saved.modelPool || DEFAULT_CONFIG.modelPool);
  const savedTeamModel = saved.teamModel
    ? normalizeModel(saved.teamModel)
    : "";
  // One-time migration for the old default. An explicit DeepSeek pick from
  // Settings sets modelPinned and is preserved.
  const model =
    !pinned && savedModel === "deepseek-v4-pro" ? DEFAULT_MODEL : savedModel;
  const teamModel =
    !pinned && savedTeamModel === "deepseek-v4-pro"
      ? DEFAULT_MODEL
      : savedTeamModel;
  // This public build is personal-API only; never migrate to a hosted team.
  const teamBaseUrl = "";
  const connectionMode = "personal";
  const teamMode = false;
  return {
    ...DEFAULT_CONFIG,
    ...saved,
    model,
    modelPinned: pinned,
    modelPool,
    teamModel,
    connectionMode,
    teamMode,
    teamBaseUrl,
  };
}

export function saveConfig(config: AppConfig) {
  write(K_CONFIG, config);
}

export function loadSessions(): ChatSession[] {
  const sessions = read<ChatSession[]>(K_SESSIONS, []);
  return Array.isArray(sessions) ? sessions.filter((s) => s && s.id) : [];
}

export function saveSessions(sessions: ChatSession[]) {
  write(K_SESSIONS, sessions.slice(0, 40));
}

export function loadActiveSessionId(): string | null {
  try {
    return localStorage.getItem(K_ACTIVE);
  } catch {
    return null;
  }
}

export function saveActiveSessionId(id: string | null) {
  try {
    if (id) localStorage.setItem(K_ACTIVE, id);
    else localStorage.removeItem(K_ACTIVE);
  } catch {
    // ignore
  }
}

export function loadLibrary(): SavedStructure[] {
  const items = read<SavedStructure[]>(K_LIBRARY, []);
  return Array.isArray(items) ? items.filter((s) => s && s.id) : [];
}

export function saveLibrary(items: SavedStructure[]) {
  write(K_LIBRARY, items.slice(0, 120));
}

export function loadProxyAvailability(): boolean | null {
  try {
    const raw = localStorage.getItem(K_PROXY);
    return raw === "1" ? true : raw === "0" ? false : null;
  } catch {
    return null;
  }
}

export function saveProxyAvailability(value: boolean) {
  try {
    localStorage.setItem(K_PROXY, value ? "1" : "0");
  } catch {
    // ignore
  }
}

export function newId(prefix = "id"): string {
  const uuid =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}-${uuid}`;
}

