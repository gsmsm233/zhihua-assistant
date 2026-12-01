import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { dailyQuotaPatch, formatVipExpiry, isVipActive, quotaToUsd, usdToQuota, vipActionLabel, type VipAction } from "./adminQuota";
import {
  Activity,
  AlertCircle,
  Check,
  ChevronRight,
  Database,
  Gauge,
  KeyRound,
  LoaderCircle,
  LogOut,
  Mail,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { formatQuota, quotaPercent } from "../lib/quota";
import { DEFAULT_MODEL, MODEL_OPTIONS } from "../lib/models";
import { clientVersionHeaders, signRequest } from "../lib/client-crypto";
import { CLIENT_VERSION } from "../lib/version";
import type { PricingTable } from "../types";

type Role = "user" | "admin";

interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: "active" | "disabled";
}

interface AdminAccount extends AdminUser {
  model: string;
  teamName: string;
  quotaTotal: number;
  quotaUsed: number;
  quotaRemaining: number;
  quotaPerUsd: number;
  newapiStatus: number | null;
  vip?: boolean;
  vipExpiresAt?: number;
  vipDailyQuota?: number | null;
  dailyQuota?: number;
  unlimited?: boolean;
  bonusQuota?: number;
  bonusMolecules?: number;
  inviteCode?: string;
  createdAt: number;
  lastLoginAt: number;
  tokenId: number | null;
}

interface AdminStats {
  teamName: string;
  registrationOpen: boolean;
  signupQuota: number;
  dailyQuota?: number;
  vipDailyQuota?: number;
  defaultModel: string;
  newapiBaseUrl: string;
  signupCode: string;
  accounts: number;
  active: number;
  totalQuota: number;
  totalUsed: number;
  totalRemaining: number;
  quotaPerUsd: number;
  newapiDb: boolean;
}

interface LoginResponse {
  token: string;
  proofKey: string;
  user: AdminUser;
  teamName: string;
}

const TOKEN_KEY = "zhihua.admin.token";
const PROOF_KEY = "zhihua.admin.proof";

async function api<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const token = localStorage.getItem(TOKEN_KEY) || "";
  const proofKey = localStorage.getItem(PROOF_KEY) || "";
  const method = options.method || "GET";
  const bodyString = options.body ? JSON.stringify(options.body) : "";
  const isLogin = path === "/api/auth/login";
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...clientVersionHeaders(),
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(isLogin
      ? {}
      : token
        ? { Authorization: `Bearer ${token}` }
        : {}),
  };
  if (!isLogin && token && proofKey) {
    Object.assign(
      headers,
      signRequest({
        method,
        path,
        token,
        proofKey,
        body: bodyString,
      }),
    );
  }

  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: bodyString || undefined,
    });
  } catch {
    throw new Error("连不上服务，确认 App 服务已启动。");
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      (data as { error?: { message?: string } })?.error?.message ||
      `请求失败（HTTP ${res.status}）`;
    if (res.status === 401) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(PROOF_KEY);
    }
    throw new Error(res.status === 409
      ? `${message}。请关闭此窗口并刷新成员列表，核对当前租期后再操作。`
      : message);
  }
  return data as T;
}

function formatDate(value: number): string {
  if (!value) return "从未";
  const date = new Date(value);
  return `${date.getMonth() + 1}/${date.getDate()} ${String(
    date.getHours(),
  ).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function statusText(account: AdminAccount): string {
  if (account.status === "disabled") return "已停用";
  if (account.newapiStatus === 2) return "令牌停用";
  if (account.newapiStatus === 4) return "额度耗尽";
  return "正常";
}

export function AdminApp() {
  const [token, setToken] = useState(() =>
    localStorage.getItem(TOKEN_KEY) || "",
  );
  const [me, setMe] = useState<AdminUser | null>(null);
  const [teamName, setTeamName] = useState("");
  const [booting, setBooting] = useState(Boolean(token));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [accounts, setAccounts] = useState<AdminAccount[]>([]);
  const [pricing, setPricing] = useState<PricingTable | null>(null);
  const [query, setQuery] = useState("");

  const [settings, setSettings] = useState({
    teamName: "",
    registrationOpen: true,
    dailyUsd: "4",
    vipDailyUsd: "4",
    defaultModel: DEFAULT_MODEL,
    newapiBaseUrl: "http://127.0.0.1:3000/v1",
    signupCode: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [modal, setModal] = useState<
    | { type: "quota"; account: AdminAccount; usd: string; reset: boolean; followDefault: boolean; vip: boolean }
    | { type: "bonus"; account: AdminAccount; molecules: string }
    | { type: "vip"; account: AdminAccount; action: VipAction }
    | { type: "password"; account: AdminAccount; password: string }
    | { type: "delete"; account: AdminAccount }
    | null
  >(null);
  const [modalBusy, setModalBusy] = useState(false);
  const mutationLock = useRef(false);
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(PROOF_KEY);
    setToken("");
    setMe(null);
    setStats(null);
    setAccounts([]);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextStats, nextAccounts, nextPricing] = await Promise.all([
        api<AdminStats>("/api/admin/stats"),
        api<{ accounts: AdminAccount[]; teamName: string }>(
          "/api/admin/accounts",
        ),
        api<PricingTable>("/api/pricing"),
      ]);
      setStats(nextStats);
      setTeamName(nextStats.teamName);
      setAccounts(nextAccounts.accounts);
      setPricing(nextPricing);
      setSettings({
        teamName: nextStats.teamName,
        registrationOpen: nextStats.registrationOpen,
        dailyUsd: quotaToUsd(nextStats.dailyQuota ?? nextStats.signupQuota ?? 0),
        vipDailyUsd: quotaToUsd(nextStats.vipDailyQuota ?? nextStats.dailyQuota ?? nextStats.signupQuota ?? 0),
        defaultModel: nextStats.defaultModel,
        newapiBaseUrl: nextStats.newapiBaseUrl,
        signupCode: nextStats.signupCode || "",
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!token) {
      setBooting(false);
      return;
    }
    if (!localStorage.getItem(PROOF_KEY)) {
      logout();
      setBooting(false);
      return;
    }
    let alive = true;
    api<{ user: AdminUser; teamName: string }>("/api/auth/me")
      .then((data) => {
        if (!alive) return;
        if (data.user.role !== "admin") {
          logout();
          throw new Error("这个账号不是管理员。");
        }
        setMe(data.user);
        setTeamName(data.teamName);
      })
      .catch((err) => {
        if (!alive) return;
        if ((err as Error).message !== "这个账号不是管理员。") {
          setError((err as Error).message);
        }
        logout();
      })
      .finally(() => {
        if (alive) setBooting(false);
      });
    return () => {
      alive = false;
    };
  }, [token, logout]);

  useEffect(() => {
    if (me) void load();
  }, [me, load]);

  const login = async (e: FormEvent) => {
    e.preventDefault();
    if (loginBusy) return;
    setLoginBusy(true);
    setError(null);
    try {
      const data = await api<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
      });
      if (data.user.role !== "admin") {
        throw new Error("这个账号没有管理员权限。");
      }
      if (!data.proofKey) {
        throw new Error("登录响应缺少请求签名密钥，请重试。");
      }
      localStorage.setItem(TOKEN_KEY, data.token);
      localStorage.setItem(PROOF_KEY, data.proofKey);
      setToken(data.token);
      setMe(data.user);
      setTeamName(data.teamName);
      setPassword("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoginBusy(false);
    }
  };

  const saveSettings = async () => {
    if (mutationLock.current) return;
    mutationLock.current = true;
    setSavingSettings(true);
    setError(null);
    try {
      const dailyQuota = usdToQuota(settings.dailyUsd);
      const vipDailyQuota = usdToQuota(settings.vipDailyUsd);
      if (!window.confirm(`确认保存团队设置？默认普通周额度 $${quotaToUsd(dailyQuota)}，VIP 周额度 $${quotaToUsd(vipDailyQuota)}。跟随默认的成员将使用新额度，本周已用量不重置。`)) return;
      await api("/api/admin/settings", {
        method: "PATCH",
        body: {
          teamName: settings.teamName,
          registrationOpen: settings.registrationOpen,
          dailyQuota,
          vipDailyQuota,
          defaultModel: settings.defaultModel,
          newapiBaseUrl: settings.newapiBaseUrl,
          signupCode: settings.signupCode,
        },
      });
      setNotice("团队设置已保存");
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingSettings(false);
      mutationLock.current = false;
    }
  };

  const saveModal = async () => {
    if (!modal || mutationLock.current) return;
    mutationLock.current = true;
    setModalBusy(true);
    setError(null);
    try {
      if (modal.type === "quota") {
        await api(`/api/admin/accounts/${modal.account.id}`, {
          method: "PATCH",
          body: dailyQuotaPatch(modal.vip, modal.usd, modal.followDefault, modal.reset),
        });
        setNotice(`已更新 ${modal.account.email} 的每周额度`);
      } else if (modal.type === "bonus") {
        const molecules = Number(modal.molecules);
        if (!Number.isFinite(molecules) || molecules < 0) {
          throw new Error("额外额度必须是非负分子数。");
        }
        await api(`/api/admin/accounts/${modal.account.id}`, {
          method: "PATCH",
          body: { bonusMolecules: Math.round(molecules) },
        });
        setNotice(`已更新 ${modal.account.email} 的额外额度`);
      } else if (modal.type === "vip") {
        await api(`/api/admin/accounts/${modal.account.id}`, {
          method: "PATCH",
          body: { vipAction: modal.action, vipExpectedExpiresAt: modal.account.vipExpiresAt ?? 0 },
        });
        setNotice(`${modal.account.email}：${vipActionLabel[modal.action]}已完成`);
      } else if (modal.type === "password") {
        if (modal.password.length < 8) throw new Error("密码至少需要 8 位。");
        await api(`/api/admin/accounts/${modal.account.id}/reset-password`, {
          method: "POST",
          body: { password: modal.password },
        });
        setNotice(`已重置 ${modal.account.email} 的密码`);
      } else {
        await api(`/api/admin/accounts/${modal.account.id}`, {
          method: "DELETE",
        });
        setNotice(`已删除 ${modal.account.email}`);
      }
      setModal(null);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setModalBusy(false);
      mutationLock.current = false;
    }
  };

  const toggleStatus = async (account: AdminAccount) => {
    if (mutationLock.current) return;
    mutationLock.current = true;
    setModalBusy(true);
    setError(null);
    try {
      await api(`/api/admin/accounts/${account.id}`, {
        method: "PATCH",
        body: {
          status: account.status === "active" ? "disabled" : "active",
        },
      });
      setNotice(
        account.status === "active"
          ? `已停用 ${account.email}`
          : `已启用 ${account.email}`,
      );
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      mutationLock.current = false;
      setModalBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.email.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.role.includes(q),
    );
  }, [accounts, query]);

  if (booting) {
    return (
      <div className="admin-boot">
        <LoaderCircle className="spin" size={22} />
        <span>正在验证管理员会话…</span>
      </div>
    );
  }

  if (!me) {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <div className="admin-brand">
            <span className="admin-brand-mark">
              <ShieldCheck size={26} />
            </span>
            <div>
              <strong>智化小助手</strong>
              <span>团队管理后台</span>
            </div>
          </div>
          <h1>管理团队额度</h1>
          <p>
            用管理员邮箱登录。用户首次输入邮箱和密码时，App
            会自动创建账号、NewAPI 令牌和独立额度。
          </p>
          <form onSubmit={login}>
            <label>
              <span>管理员邮箱</span>
              <div className="admin-input">
                <Mail size={15} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  autoComplete="email"
                  required
                />
              </div>
            </label>
            <label>
              <span>密码</span>
              <div className="admin-input">
                <KeyRound size={15} />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="至少 8 位"
                  autoComplete="current-password"
                  required
                />
              </div>
            </label>
            {error ? (
              <p className="admin-alert bad">
                <AlertCircle size={14} />
                {error}
              </p>
            ) : null}
            <button className="admin-primary" type="submit" disabled={loginBusy}>
              {loginBusy ? (
                <LoaderCircle size={16} className="spin" />
              ) : (
                <ChevronRight size={16} />
              )}
              {loginBusy ? "正在登录" : "进入后台"}
            </button>
          </form>
          <p className="admin-login-foot">
            没有管理员账号？在服务器运行{" "}
            <code>node tools/accounts-admin.mjs init-admin 邮箱 密码</code>
          </p>
        </div>
        <p className="admin-version">智化小助手 v{CLIENT_VERSION} · 团队控制台</p>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <header className="admin-top">
        <div className="admin-top-brand">
          <span className="admin-brand-mark small">
            <ShieldCheck size={20} />
          </span>
          <div>
            <strong>智化小助手</strong>
            <span>团队控制台</span>
          </div>
        </div>
        <div className="admin-top-actions">
          <span className="admin-team-chip">
            <Users size={13} />
            {teamName || stats?.teamName || "团队"}
          </span>
          <span className="admin-me">{me.email}</span>
          <button className="admin-ghost" onClick={() => void load()}>
            <RefreshCw size={14} className={loading ? "spin" : ""} />
            刷新
          </button>
          <button className="admin-ghost danger" onClick={logout}>
            <LogOut size={14} />
            退出
          </button>
        </div>
      </header>

      <main className="admin-main">
        {error ? (
          <p className="admin-alert bad">
            <AlertCircle size={14} />
            {error}
            <button className="admin-alert-x" onClick={() => setError(null)}>
              <X size={13} />
            </button>
          </p>
        ) : null}
        {notice ? (
          <p className="admin-alert ok">
            <Check size={14} />
            {notice}
            <button className="admin-alert-x" onClick={() => setNotice(null)}>
              <X size={13} />
            </button>
          </p>
        ) : null}

        <section className="admin-hero">
          <div className="admin-hero-copy">
            <span className="admin-eyebrow">TEAM CONSOLE</span>
            <h1>把额度分给每个人。</h1>
            <p>
              管理每周额度与 VIP 租期。VIP 由后台人工开通，每次30天，
              每周额度有限；这里不涉及收费或支付。
            </p>
          </div>
          <div className="admin-stats">
            <div className="admin-stat">
              <span>
                <Users size={13} />
                成员
              </span>
              <strong>{stats?.accounts ?? "—"}</strong>
              <small>{stats?.active ?? 0} 个可用</small>
            </div>
            <div className="admin-stat">
              <span>
                <Wallet size={13} />
                本周总额度
              </span>
              <strong>{formatQuota(stats?.totalQuota ?? 0)}</strong>
              <small>已用 {formatQuota(stats?.totalUsed ?? 0)}</small>
            </div>
            <div className="admin-stat">
              <span>
                <Gauge size={13} />
                剩余
              </span>
              <strong>{formatQuota(stats?.totalRemaining ?? 0)}</strong>
              <small>本周所有成员合计</small>
            </div>
            <div className="admin-stat">
              <span>
                <Activity size={13} />
                注册
              </span>
              <strong>{stats?.registrationOpen ? "开放" : "关闭"}</strong>
              <small>普通日额 {formatQuota(stats?.dailyQuota ?? stats?.signupQuota ?? 0)}</small>
            </div>
          </div>
        </section>

        <div className="admin-grid">
          <section className="admin-panel admin-users">
            <div className="admin-panel-head">
              <div>
                <h2>成员与额度</h2>
                <p>每周额度立即生效，默认保留本周已用量；VIP 到期后恢复普通周额度。</p>
              </div>
              <div className="admin-search">
                <Search size={14} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜索邮箱或昵称"
                />
              </div>
            </div>

            {loading ? (
              <div className="admin-empty">
                <LoaderCircle className="spin" size={18} />
                正在读取账号…
              </div>
            ) : filtered.length === 0 ? (
              <div className="admin-empty">
                <UserPlus size={18} />
                还没有匹配的成员。用户首次登录后会自动出现在这里。
              </div>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>成员</th>
                      <th>状态</th>
                      <th>本周额度 / 已用 / 剩余</th>
                      <th>最近登录</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((account) => (
                      <tr key={account.id}>
                        <td>
                          <div className="admin-user">
                            <span className="admin-avatar">
                              {(account.name || account.email)
                                .slice(0, 1)
                                .toUpperCase()}
                            </span>
                            <div>
                              <strong>{account.name || "未命名"}</strong>
                              <small>{account.email}</small>
                              {account.inviteCode ? (
                                <small className="admin-muted">
                                  邀请码 {account.inviteCode}
                                </small>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="admin-badges">
                            <span
                              className={
                                "admin-badge " +
                                (account.status === "active"
                                  ? "is-active"
                                  : "is-off")
                              }
                            >
                              {statusText(account)}
                            </span>
                            {account.role === "admin" ? (
                              <span className="admin-badge is-admin">管理员</span>
                            ) : null}
                            {account.role !== "admin" ? (
                              <span className={"admin-badge " + (isVipActive(account, clock) ? "is-admin" : "is-off")}>
                                {isVipActive(account, clock) ? "VIP 生效中" : account.vipExpiresAt && account.vipExpiresAt <= clock ? "VIP 已到期" : "普通成员"}
                              </span>
                            ) : null}
                          </div>
                          {account.role !== "admin" ? <small className="admin-vip-expiry">
                            {account.vipExpiresAt ? `VIP 到期：${formatVipExpiry(account.vipExpiresAt)}` : account.vip ? "VIP 到期日待同步" : "未开通 VIP"}
                          </small> : null}
                        </td>
                        <td>
                          {account.role === "admin" ? (
                            <span className="admin-muted">管理账号</span>
                          ) : (
                            <div className="admin-quota">
                              <div className="admin-quota-bar">
                                <i
                                  style={{
                                    width: `${quotaPercent(
                                      account.quotaRemaining,
                                      account.dailyQuota ?? account.quotaTotal,
                                    )}%`,
                                  }}
                                />
                              </div>
                              <div>
                                <strong>
                                  本周 {formatQuota(account.dailyQuota ?? account.quotaTotal)}
                                </strong>
                                <span>
                                  {" "}
                                  · 已用{" "}
                                  {formatQuota(account.quotaUsed)} · 剩余 {formatQuota(account.quotaRemaining)}
                                </span>
                              </div>
                              {account.bonusMolecules ? (
                                <small className="admin-muted">
                                  额外额度 +{account.bonusMolecules} 分子
                                </small>
                              ) : null}
                            </div>
                          )}
                        </td>
                        <td className="admin-muted">
                          {formatDate(account.lastLoginAt)}
                        </td>
                        <td>
                          <div className="admin-row-actions">
                            {account.role === "admin" ? (
                              <button
                                onClick={() =>
                                  setModal({
                                    type: "password",
                                    account,
                                    password: "",
                                  })
                                }
                              >
                                改密码
                              </button>
                            ) : (
                              <>
                                <button disabled={modalBusy || savingSettings}
                                  onClick={() => setModal({ type: "vip", account, action: isVipActive(account, clock) ? "extend30" : "grant30" })}
                                >
                                  {isVipActive(account, clock) ? "续期30天" : "开通30天"}
                                </button>
                                {!isVipActive(account, clock) && Boolean(account.vipExpiresAt) ? <button disabled={modalBusy || savingSettings}
                                  onClick={() => setModal({ type: "vip", account, action: "extend30" })}>续期30天</button> : null}
                                {isVipActive(account, clock) ? <button className="danger" disabled={modalBusy || savingSettings}
                                  onClick={() => setModal({ type: "vip", account, action: "revoke" })}>取消VIP</button> : null}
                                <button
                                  onClick={() =>
                                    setModal({
                                      type: "quota",
                                      account,
                                      usd: quotaToUsd(isVipActive(account, clock)
                                        ? account.vipDailyQuota ?? stats?.vipDailyQuota ?? account.dailyQuota ?? account.quotaTotal
                                        : account.dailyQuota ?? account.quotaTotal),
                                      reset: false,
                                      vip: isVipActive(account, clock),
                                      followDefault: isVipActive(account, clock) && account.vipDailyQuota == null,
                                    })
                                  }
                                >
                                  周额度
                                </button>
                                <button
                                  onClick={() =>
                                    setModal({
                                      type: "bonus",
                                      account,
                                      molecules: String(account.bonusMolecules || 0),
                                    })
                                  }
                                >
                                  额外额度
                                </button>
                                <button
                                  onClick={() =>
                                    setModal({
                                      type: "password",
                                      account,
                                      password: "",
                                    })
                                  }
                                >
                                  密码
                                </button>
                                <button
                                  onClick={() => void toggleStatus(account)}
                                >
                                  {account.status === "active"
                                    ? "停用"
                                    : "启用"}
                                </button>
                                <button
                                  className="danger"
                                  onClick={() =>
                                    setModal({ type: "delete", account })
                                  }
                                >
                                  <Trash2 size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <aside className="admin-panel admin-settings">
            <div className="admin-panel-head">
              <div>
                <h2>团队设置</h2>
                <p>注册、默认每周额度和 NewAPI 上游。</p>
              </div>
              <Settings2 size={17} />
            </div>

            <label className="admin-field">
              <span>团队名称</span>
              <input
                value={settings.teamName}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    teamName: e.target.value,
                  }))
                }
              />
            </label>

            <label className="admin-check">
              <input
                type="checkbox"
                checked={settings.registrationOpen}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    registrationOpen: e.target.checked,
                  }))
                }
              />
              <span>
                <strong>开放邮箱注册</strong>
                <small>关闭后新用户不能创建账号。</small>
              </span>
            </label>

            <label className="admin-field">
              <span>注册邀请码（留空则不需要）</span>
              <input
                value={settings.signupCode}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    signupCode: e.target.value,
                  }))
                }
                placeholder="例如 ZHI-HUA-2026"
                autoComplete="off"
              />
            </label>

            <label className="admin-field">
              <span>默认普通周额度（美元）</span>
              <input
                type="number"
                min="0" max="2000"
                step="0.000002"
                value={settings.dailyUsd}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    dailyUsd: e.target.value,
                  }))
                }
              />
            </label>

            <label className="admin-field">
              <span>默认 VIP 周额度（美元）</span>
              <input type="number" min="0" max="2000" step="0.000002"
                value={settings.vipDailyUsd}
                onChange={(e) => setSettings((prev) => ({ ...prev, vipDailyUsd: e.target.value }))} />
              <small>个人未设置覆盖时跟随此额度；0 表示当日无可用额度。</small>
            </label>
            {stats && stats.vipDailyQuota === undefined ? <p className="admin-settings-note">旧版数据未提供 VIP 默认日额，暂按普通日额展示，请确认后保存。</p> : null}

            <label className="admin-field">
              <span>默认模型</span>
              <select
                value={settings.defaultModel}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    defaultModel: e.target.value,
                  }))
                }
              >
                {MODEL_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="admin-field">
              <span>NewAPI Base URL</span>
              <input
                value={settings.newapiBaseUrl}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    newapiBaseUrl: e.target.value,
                  }))
                }
              />
            </label>

            <button
              className="admin-primary"
              onClick={() => void saveSettings()}
              disabled={savingSettings}
            >
              {savingSettings ? (
                <LoaderCircle size={15} className="spin" />
              ) : (
                <Check size={15} />
              )}
              {savingSettings ? "保存中" : "保存团队设置"}
            </button>

            <div className="admin-db-note">
              <Database size={13} />
              {stats?.newapiDb
                ? "NewAPI SQLite 已连接，额度实时读写。"
                : "NewAPI SQLite 未连接，注册和额度操作会失败。"}
            </div>

            {pricing ? (
              <div className="admin-price">
                <div className="admin-price-head">
                  <strong>额度消耗价位</strong>
                  <small>每 100 万 tokens</small>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>模型</th>
                      <th>输入</th>
                      <th>输出</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pricing.models.map((item) => (
                      <tr key={item.id}>
                        <td>{item.label}</td>
                        <td>${item.inputPerMillionUsd.toFixed(2)}</td>
                        <td>${item.outputPerMillionUsd.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>
                  按 NewAPI 实际倍率估算；$1 = 500,000 额度。改倍率请到
                  NewAPI 后台模型价格。
                </p>
              </div>
            ) : null}
          </aside>
        </div>
      </main>

      {modal ? (
        <div className="admin-modal-backdrop" onClick={() => { if (!modalBusy) setModal(null); }}>
          <div
            className="admin-modal"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !modalBusy) setModal(null);
              if (e.key !== "Tab") return;
              const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled)"));
              if (controls.length === 0) { e.preventDefault(); return; }
              const first = controls[0];
              const last = controls[controls.length - 1];
              if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
              else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
            }}
            role="dialog"
            aria-modal="true"
            aria-label={modal.type === "vip" ? vipActionLabel[modal.action] : modal.type === "quota" ? "调整每周额度" : modal.type === "bonus" ? "调整额外额度" : modal.type === "password" ? "重置成员密码" : "删除成员"}
          >
            <button className="admin-modal-x" aria-label="关闭" disabled={modalBusy} onClick={() => setModal(null)}>
              <X size={16} />
            </button>
            {modal.type === "quota" ? (
              <>
                <h3>调整{modal.vip ? "VIP" : "普通"}每周额度</h3>
                <p>
                  {modal.account.name} · {modal.account.email}
                </p>
                <label className="admin-field">
                  <span>个人周额度（美元）</span>
                  <input
                    type="number"
                    min="0" max="2000"
                    step="0.000002"
                    disabled={modal.followDefault || modalBusy}
                    autoFocus
                    value={modal.usd}
                    onChange={(e) =>
                      setModal({ ...modal, usd: e.target.value })
                    }
                  />
                </label>
                <label className="admin-check">
                  <input type="checkbox" checked={modal.followDefault} disabled={modalBusy}
                    onChange={(e) => setModal({ ...modal, followDefault: e.target.checked })} />
                  <span><strong>跟随默认{modal.vip ? " VIP" : "普通"}周额度</strong>
                    <small>勾选并保存将清除个人覆盖，之后跟随团队设置。</small></span>
                </label>
                <label className="admin-check">
                  <input
                    type="checkbox"
                    disabled={modalBusy}
                    checked={modal.reset}
                    onChange={(e) =>
                      setModal({ ...modal, reset: e.target.checked })
                    }
                  />
                  <span>
                    <strong>同时重置本周已用量</strong>
                    <small>仅勾选才清零本周用量；未勾选保留已用量。</small>
                  </span>
                </label>
              </>
            ) : null}
            {modal.type === "bonus" ? (
              <>
                <h3>调整额外额度</h3>
                <p>
                  {modal.account.name} · {modal.account.email}
                </p>
                <label className="admin-field">
                  <span>额外额度（分子）</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    autoFocus
                    value={modal.molecules}
                    onChange={(e) =>
                      setModal({ ...modal, molecules: e.target.value })
                    }
                  />
                </label>
                <p>额外额度用完即止；填 0 可清除。当前邀请奖励：每成功邀请 1 人 +200 分子。</p>
              </>
            ) : null}
            {modal.type === "vip" ? (
              <>
                <h3>{vipActionLabel[modal.action]}</h3>
                <p>{modal.account.email}</p>
                <p>{modal.action === "revoke"
                  ? "确认取消 VIP？立即恢复普通周额度，本周已用量保留。"
                  : modal.action === "grant30"
                    ? "确认人工开通30天 VIP？从开通时起计30天，每周额度有限，本周已用量保留。"
                    : "确认续期30天？未到期从原到期时间加30天；已到期从当前时间起计30天。本周已用量保留。"}</p>
                <p>当前到期日：{formatVipExpiry(modal.account.vipExpiresAt)}</p>
                <p>VIP 周额度：{formatQuota(modal.account.vipDailyQuota ?? stats?.vipDailyQuota ?? modal.account.dailyQuota ?? modal.account.quotaTotal)}
                  {modal.account.vipDailyQuota == null ? "（跟随默认）" : "（个人覆盖）"}。不涉及收费支付。</p>
              </>
            ) : null}
            {modal.type === "password" ? (
              <>
                <h3>重置成员密码</h3>
                <p>{modal.account.email} 的旧登录会立即失效。</p>
                <label className="admin-field">
                  <span>新密码</span>
                  <input
                    type="password"
                    autoFocus
                    value={modal.password}
                    onChange={(e) =>
                      setModal({ ...modal, password: e.target.value })
                    }
                    placeholder="至少 8 位"
                  />
                </label>
              </>
            ) : null}
            {modal.type === "delete" ? (
              <>
                <h3>删除成员</h3>
                <p>
                  将删除 {modal.account.email} 的账号和 NewAPI
                  令牌，已用记录不会保留。此操作不可撤销。
                </p>
              </>
            ) : null}
            {error ? <p className="admin-alert bad" role="alert"><AlertCircle size={14} />{error}</p> : null}
            <div className="admin-modal-actions">
              <button className="admin-ghost" disabled={modalBusy} onClick={() => setModal(null)}>
                取消
              </button>
              <button
                className={
                  "admin-primary " + (modal.type === "delete" || (modal.type === "vip" && modal.action === "revoke") ? "danger" : "")
                }
                onClick={() => void saveModal()}
                disabled={modalBusy || savingSettings}
                autoFocus={modal.type === "vip" || modal.type === "delete"}
              >
                {modalBusy ? (
                  <LoaderCircle size={15} className="spin" />
                ) : modal.type === "delete" ? (
                  <Trash2 size={15} />
                ) : (
                  <Check size={15} />
                )}
                {modalBusy ? "处理中…" : modal.type === "delete" ? "确认删除" : modal.type === "vip" ? `确认${vipActionLabel[modal.action]}` : "确认保存"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

