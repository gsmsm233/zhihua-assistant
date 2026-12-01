export type Role = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  createdAt: number;
  model?: string;
  error?: boolean;
  stopped?: boolean;
  incomplete?: boolean;
  requestId?: string;
  images?: string[];
  hiddenContext?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export type ChemFormat = "smiles" | "kcj" | "cml" | "mol" | "scheme";

export interface SavedStructure {
  id: string;
  title: string;
  format: ChemFormat;
  data: string;
  note?: string;
  createdAt: number;
}

export type TransportMode = "auto" | "proxy" | "direct";

export interface AppConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  modelPinned: boolean;
  modelPool: "normal" | "high" | "claude" | "muse";
  transport: TransportMode;
  skillEnabled: boolean;
  temperature: number;
  systemExtra: string;
  connectionMode: "team" | "personal";
  teamMode: boolean;
  teamToken: string;
  teamProofKey: string;
  teamName: string;
  teamEmail: string;
  teamUserName: string;
  teamModel: string;
  teamBaseUrl: string;
  teamRole: "user" | "admin" | "";
  teamVip: boolean;
  teamVipExpiresAt: number;
  teamDailyQuota: number;
  teamQuotaTotal: number;
  teamQuotaRemaining: number;
  teamQuotaUsed: number;
  teamInviteCode: string;
  teamBonusQuota: number;
  teamBonusMolecules: number;
}

export interface TeamUser {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  status: "active" | "disabled";
  model: string;
  vip?: boolean;
  vipExpiresAt?: number;
  vipDailyQuota?: number | null;
  vipDaysRemaining?: number;
  unlimited?: boolean;
  dailyQuota?: number;
  quotaResetAt?: string;
  teamName: string;
  quotaTotal: number;
  quotaUsed: number;
  quotaRemaining: number;
  quotaPerUsd: number;
  newapiStatus: number | null;
  warnings?: number;
  banned?: boolean;
  banReason?: string;
  inviteCode?: string;
  invitedBy?: string;
  bonusQuota?: number;
  bonusMolecules?: number;
  bonusRemainingQuota?: number;
  bonusRemainingMolecules?: number;
  inviteBonusMolecules?: number;
  createdAt: number;
  lastLoginAt: number;
}

export interface TeamStatus {
  enabled: boolean;
  teamName: string;
  registrationOpen: boolean;
  inviteRequired?: boolean;
  mode: "accounts" | "none";
}

export interface ModelPrice {
  id: string;
  label: string;
  hint: string;
  modelRatio: number;
  completionRatio: number;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

export interface PricingTable {
  quotaPerUsd: number;
  groupRatio: number;
  models: ModelPrice[];
  source: "newapi" | "fallback";
  updatedAt: number;
}

export interface ModelInfo {
  id: string;
}

export interface EditorSeed {
  format: ChemFormat;
  data: string;
  title?: string;
  context?: string;
}

export interface SchemeStep {
  reactants?: string[];
  reagents?: string[];
  /** Optional precise chemistry for native editable reagent objects. */
  reagentStructures?: { label: string; smiles: string }[];
  conditions?: string;
  products?: string[];
  note?: string;
}

export interface SchemeData {
  title?: string;
  steps?: SchemeStep[];
}
