import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AppConfig,
  ChatMessage,
  ChatSession,
  ChemFormat,
  EditorSeed,
  SavedStructure,
  TeamStatus,
} from "./types";
import {
  loadActiveSessionId,
  loadConfig,
  loadLibrary,
  loadProxyAvailability,
  loadSessions,
  newId,
  saveActiveSessionId,
  saveConfig,
  saveLibrary,
  saveProxyAvailability,
  saveSessions,
} from "./lib/storage";
import {
  accountMe,
  accountQuick,
  accountRegister,
  accountResetPassword,
  detectProxy,
  fetchTeamStatus,
  requestEmailCode,
  setProxyAvailable as setRuntimeProxy,
} from "./lib/newapi";
import { BottomNav, type Tab } from "./components/BottomNav";
import { ForceUpdate } from "./components/ForceUpdate";
import {
  markTutorialDone,
  shouldShowTutorial,
  Tutorial,
} from "./components/Tutorial";
import { useToast } from "./components/Toast";
import { Announcement } from "./components/Announcement";
import {
  fetchAppUpdateConfig,
  isOutdated,
  CLIENT_VERSION,
  type AppUpdateConfig,
} from "./lib/version";
import { ChatScreen } from "./screens/ChatScreen";
import { EditorScreen } from "./screens/EditorScreen";
import { LibraryScreen } from "./screens/LibraryScreen";
import { SettingsScreen } from "./screens/SettingsScreen";
import { IpadShell } from "./ipad/IpadShell";
import { membershipConfig } from "./lib/membership";

function inviteFields(user: {
  inviteCode?: string;
  bonusQuota?: number;
  bonusMolecules?: number;
  bonusRemainingQuota?: number;
  bonusRemainingMolecules?: number;
}) {
  return {
    teamInviteCode: user.inviteCode || "",
    teamBonusQuota: Math.max(
      0,
      Number(user.bonusRemainingQuota ?? user.bonusQuota) || 0,
    ),
    teamBonusMolecules: Math.max(
      0,
      Number(user.bonusRemainingMolecules ?? user.bonusMolecules) || 0,
    ),
  };
}

function createSession(): ChatSession {
  const now = Date.now();
  return {
    id: newId("chat"),
    title: "新对话",
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export default function App({ ipad = false }: { ipad?: boolean } = {}) {
  const notify = useToast();
  const [config, setConfig] = useState<AppConfig>(() => loadConfig());
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    const loaded = loadSessions();
    return loaded.length ? loaded : [createSession()];
  });
  const [activeId, setActiveId] = useState<string>(() => {
    return loadActiveSessionId() || "";
  });
  const [library, setLibrary] = useState<SavedStructure[]>(() => loadLibrary());
  const [tab, setTab] = useState<Tab>("chat");
  const [editorSeed, setEditorSeed] = useState<EditorSeed | null>(null);
  const [attachment, setAttachment] = useState<{
    format: ChemFormat;
    data: string;
    context?: string;
  } | null>(null);
  const [proxyAvailable, setProxyAvailable] = useState<boolean | null>(() =>
    loadProxyAvailability(),
  );
  const [teamStatus, setTeamStatus] = useState<TeamStatus | null>(null);
  const [updateConfig, setUpdateConfig] = useState<AppUpdateConfig | null>(
    null,
  );
  const [tourOpen, setTourOpen] = useState(() => shouldShowTutorial());
  const [announcementNonce, setAnnouncementNonce] = useState(0);
  const hydrated = useRef(false);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<AppUpdateConfig>).detail;
      if (detail?.minVersion) setUpdateConfig(detail);
    };
    window.addEventListener("zhihua:client-outdated", handler);
    return () => {
      window.removeEventListener("zhihua:client-outdated", handler);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    const current = loadConfig();
    fetchAppUpdateConfig(current.teamBaseUrl).then((update) => {
      if (!alive) return;
      if (update && isOutdated(update)) {
        setUpdateConfig(update);
        return;
      }
      return fetchTeamStatus(current.teamBaseUrl).then(async (status) => {
      if (!alive) return;
      setTeamStatus(status);
      if (!status) return;
      if (status.enabled) {
        if (current.connectionMode === "personal") return;
        setConfig((prev) => ({
          ...prev,
          connectionMode: "team",
          teamMode: true,
          teamName: status.teamName || prev.teamName,
        }));
        if (current.teamToken) {
          const me = await accountMe(
            current.teamToken,
            current.teamProofKey,
            current.teamBaseUrl,
          );
          if (!alive) return;
          if (me) {
            setConfig((prev) => ({
              ...prev,
              teamMode: true,
              teamName: me.teamName || prev.teamName,
              teamEmail: me.user.email,
              teamUserName: me.user.name,
              teamRole: me.user.role,
              ...membershipConfig(me.user),
              ...inviteFields(me.user),
              teamQuotaTotal: me.user.quotaTotal,
              teamQuotaRemaining: me.user.quotaRemaining,
              teamQuotaUsed: me.user.quotaUsed,
              teamModel: prev.teamModel || me.user.model,
              model: prev.teamModel || me.user.model,
            }));
          } else {
            setConfig((prev) => ({
              ...prev,
              teamMode: true,
              teamToken: "",
              teamProofKey: "",
              teamEmail: "",
              teamUserName: "",
              teamRole: "",
              ...membershipConfig({ quotaTotal: 0 }),
              teamInviteCode: "",
              teamBonusQuota: 0,
              teamBonusMolecules: 0,
              teamQuotaTotal: 0,
              teamQuotaRemaining: 0,
              teamQuotaUsed: 0,
              teamModel: "",
            }));
          }
        }
      } else {
        setConfig((prev) =>
          prev.teamMode
            ? {
                ...prev,
                connectionMode: "personal",
                teamMode: false,
                teamToken: "",
                teamProofKey: "",
                teamName: "",
                teamEmail: "",
                teamUserName: "",
                teamRole: "",
                ...membershipConfig({ quotaTotal: 0 }),
                teamInviteCode: "",
                teamBonusQuota: 0,
                teamBonusMolecules: 0,
                teamQuotaTotal: 0,
                teamQuotaRemaining: 0,
                teamQuotaUsed: 0,
                teamModel: "",
              }
            : prev,
        );
      }
      });
    });
    return () => {
      alive = false;
    };
  }, []);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeId) || sessions[0],
    [sessions, activeId],
  );

  useEffect(() => {
    if (!sessions.some((s) => s.id === activeId)) {
      setActiveId(sessions[0]?.id || "");
    }
  }, [sessions, activeId]);

  useEffect(() => {
    saveConfig(config);
  }, [config]);

  useEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true;
      return;
    }
    const timer = window.setTimeout(() => saveSessions(sessions), 260);
    return () => window.clearTimeout(timer);
  }, [sessions]);

  useEffect(() => {
    saveActiveSessionId(activeId || null);
  }, [activeId]);

  // Test-only shareable conversations. Unlike localStorage, this works in a
  // different browser profile or on a phone that opens the LAN URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("test") !== "1") return;
    let alive = true;
    fetch(`${import.meta.env.BASE_URL}test-chats.json`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { sessions?: ChatSession[] } | null) => {
        if (!alive || !Array.isArray(data?.sessions) || !data.sessions.length) return;
        const incoming = data.sessions;
        setSessions((prev) => {
          const ids = new Set(incoming.map((session) => session.id));
          return [...incoming, ...prev.filter((session) => !ids.has(session.id))];
        });
        setActiveId(incoming[0].id);
      })
      .catch(() => {
        /* test data is optional */
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => saveLibrary(library), 260);
    return () => window.clearTimeout(timer);
  }, [library]);

  useEffect(() => {
    let alive = true;
    detectProxy().then((ok) => {
      if (!alive) return;
      setProxyAvailable(ok);
      setRuntimeProxy(ok);
      saveProxyAvailability(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (proxyAvailable !== null) setRuntimeProxy(proxyAvailable);
  }, [proxyAvailable]);

  const patchConfig = (patch: Partial<AppConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  };

  const applyAuth = (result: {
    token: string;
    proofKey: string;
    user: {
      email: string;
      name: string;
      role: "user" | "admin";
      model: string;
      vip?: boolean;
      vipExpiresAt?: number;
      dailyQuota?: number;
      quotaTotal: number;
      quotaRemaining: number;
      quotaUsed: number;
      teamName: string;
      inviteCode?: string;
      bonusQuota?: number;
      bonusMolecules?: number;
      bonusRemainingQuota?: number;
      bonusRemainingMolecules?: number;
    };
    teamName: string;
    created?: boolean;
    inviteBonus?: { molecules: number; inviter: string };
  }) => {
    setConfig((prev) => ({
      ...prev,
      connectionMode: "team",
      teamMode: true,
      teamToken: result.token,
      teamProofKey: result.proofKey,
      teamName: result.teamName || result.user.teamName || prev.teamName,
      teamEmail: result.user.email,
      teamUserName: result.user.name,
      teamRole: result.user.role,
      ...membershipConfig(result.user),
      ...inviteFields(result.user),
      teamQuotaTotal: result.user.quotaTotal,
      teamQuotaRemaining: result.user.quotaRemaining,
      teamQuotaUsed: result.user.quotaUsed,
      ...(result.created
        ? {
            modelPool: "normal" as const,
            teamModel: "deepseek-v4.1-flash",
            model: "deepseek-v4.1-flash",
          }
        : {
            teamModel: prev.teamModel || result.user.model,
            model: prev.teamModel || result.user.model,
          }),
    }));
    if (result.created) {
      try {
        localStorage.removeItem("zhihua.tour.v1");
        localStorage.removeItem("zhihua.announcement.v1");
      } catch {
        // Optional local storage.
      }
      setAnnouncementNonce((value) => value + 1);
      setTourOpen(true);
    }
  };

  const handleAccountQuick = async (
    email: string,
    password: string,
    inviteCode = "",
  ) => {
    const result = await accountQuick(
      email,
      password,
      config.teamBaseUrl,
      inviteCode,
    );
    applyAuth(result);
    notify(
      result.created
        ? "账号已创建，独立额度已自动到账"
        : "已登录：" + result.user.email,
    );
  };

  const handleRequestEmailCode = async (
    email: string,
    purpose: "register" | "reset",
  ) => requestEmailCode(email, purpose, config.teamBaseUrl);

  const handleRegister = async (
    email: string,
    password: string,
    code: string,
    inviteCode = "",
  ) => {
    const result = await accountRegister(
      email,
      password,
      code,
      "",
      config.teamBaseUrl,
      inviteCode,
    );
    applyAuth(result);
    notify(
      result.inviteBonus
        ? `注册成功；邀请人获得 ${result.inviteBonus.molecules} 分子额外额度`
        : "注册成功，已赠送普通用户额度",
    );
  };

  const handleResetPassword = async (
    email: string,
    password: string,
    code: string,
  ) => {
    const result = await accountResetPassword(
      email,
      password,
      code,
      config.teamBaseUrl,
    );
    applyAuth(result);
    notify("密码已重置，已自动登录");
  };

  const handleRefreshQuota = async () => {
    if (!config.teamMode || !config.teamToken) return;
    const me = await accountMe(
      config.teamToken,
      config.teamProofKey,
      config.teamBaseUrl,
    );
    if (!me) return;
    setConfig((prev) => ({
      ...prev,
      teamName: me.teamName || prev.teamName,
      teamEmail: me.user.email,
      teamUserName: me.user.name,
      teamRole: me.user.role,
      ...membershipConfig(me.user),
      ...inviteFields(me.user),
      teamQuotaTotal: me.user.quotaTotal,
      teamQuotaRemaining: me.user.quotaRemaining,
      teamQuotaUsed: me.user.quotaUsed,
      teamModel: prev.teamModel || me.user.model,
      model: prev.teamModel || me.user.model,
    }));
  };

  const handleTeamDetect = async (baseUrl: string) => {
    const status = await fetchTeamStatus(baseUrl);
    if (!status) {
      throw new Error("连不上这个团队服务，检查地址与网络。");
    }
    setTeamStatus(status);
    if (!status.enabled) {
      setConfig((prev) => ({
        ...prev,
        connectionMode: "personal",
        teamMode: false,
        teamToken: "",
        teamProofKey: "",
        teamBaseUrl: baseUrl.trim().replace(/\/+$/, ""),
        teamName: "",
        teamEmail: "",
        teamUserName: "",
        teamRole: "",
        ...membershipConfig({ quotaTotal: 0 }),
        teamQuotaTotal: 0,
        teamQuotaRemaining: 0,
        teamQuotaUsed: 0,
        teamModel: "",
      }));
      notify("这个地址没有启用团队账号");
      return;
    }
    setConfig((prev) => ({
      ...prev,
      connectionMode: "team",
      teamMode: true,
      teamToken: "",
      teamProofKey: "",
      teamBaseUrl: baseUrl.trim().replace(/\/+$/, ""),
      teamName: status.teamName || prev.teamName,
      teamEmail: "",
      teamUserName: "",
      teamRole: "",
      ...membershipConfig({ quotaTotal: 0 }),
      teamInviteCode: "",
      teamBonusQuota: 0,
      teamBonusMolecules: 0,
      teamQuotaTotal: 0,
      teamQuotaRemaining: 0,
      teamQuotaUsed: 0,
      teamModel: "",
    }));
    notify("已连接到团队，请登录或注册邮箱账号");
  };

  const handleTeamLogout = () => {
    setConfig((prev) => ({
      ...prev,
      teamToken: "",
      teamProofKey: "",
      teamEmail: "",
      teamUserName: "",
      teamRole: "",
      ...membershipConfig({ quotaTotal: 0 }),
      teamInviteCode: "",
      teamBonusQuota: 0,
      teamBonusMolecules: 0,
      teamQuotaTotal: 0,
      teamQuotaRemaining: 0,
      teamQuotaUsed: 0,
      teamModel: "",
    }));
  };

  const updateMessages = (
    sessionId: string,
    updater: (messages: ChatMessage[]) => ChatMessage[],
  ) => {
    setSessions((prev) =>
      prev.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              messages: updater(session.messages),
              updatedAt: Date.now(),
            }
          : session,
      ),
    );
  };

  const renameSession = (sessionId: string, title: string) => {
    setSessions((prev) =>
      prev.map((session) =>
        session.id === sessionId ? { ...session, title } : session,
      ),
    );
  };

  const newChat = () => {
    const current = sessions.find((s) => s.id === activeId);
    if (current && current.messages.length === 0) {
      setTab("chat");
      notify("已经在一个新对话里");
      return;
    }
    const session = createSession();
    setSessions((prev) => [session, ...prev]);
    setActiveId(session.id);
    setTab("chat");
    setAttachment(null);
  };

  const deleteSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (next.length === 0) {
        const fresh = createSession();
        setActiveId(fresh.id);
        return [fresh];
      }
      if (id === activeId) setActiveId(next[0].id);
      return next;
    });
  };

  const openEditor = (seed: EditorSeed) => {
    setEditorSeed(seed);
    setTab("editor");
  };

  const stageStructure = (seed: EditorSeed) => {
    setEditorSeed(seed);
  };

  const saveStructure = (
    format: ChemFormat,
    data: string,
    title?: string,
  ) => {
    let resolved = title;
    if (!resolved && format === "scheme") {
      try {
        const parsed = JSON.parse(data) as { title?: string };
        resolved = parsed.title;
      } catch {
        resolved = undefined;
      }
    }
    const item: SavedStructure = {
      id: newId("lib"),
      title: resolved || "未命名结构",
      format,
      data,
      createdAt: Date.now(),
    };
    setLibrary((prev) => [item, ...prev]);
  };

  const openSaved = (item: SavedStructure) => {
    if (item.format === "scheme") {
      notify("反应路线暂不支持整条编辑，可在卡片里复制单个分子");
      return;
    }
    openEditor({
      format: item.format,
      data: item.data,
      title: item.title,
    });
  };

  const askAiWithStructure = (seed: EditorSeed) => {
    setAttachment({
      format: seed.format,
      data: seed.data,
      context: seed.context,
    });
    setTab("chat");
    notify("结构已附加，写下你的问题后发送");
  };

  const resetAll = () => {
    if (
      !window.confirm(
        "会清空本机的配置、对话和反应库。NewAPI 后台的数据不受影响。继续？",
      )
    )
      return;
    try {
      localStorage.clear();
    } catch {
      // ignore
    }
    window.location.reload();
  };

  const handleTab = (next: Tab) => {
    setTab(next);
  };

  const closeTour = () => {
    markTutorialDone();
    setTourOpen(false);
  };

  if (updateConfig) {
    return <ForceUpdate config={updateConfig} />;
  }

  if (ipad && activeSession) {
    return (
      <IpadShell
        config={config}
        session={activeSession}
        sessions={sessions}
        library={library}
        attachment={attachment}
        seed={editorSeed}
        proxyAvailable={proxyAvailable}
        teamStatus={teamStatus}
        tourOpen={tourOpen}
        onClearAttachment={() => setAttachment(null)}
        onMessagesChange={(updater) =>
          updateMessages(activeSession.id, updater)
        }
        onRename={(title) => renameSession(activeSession.id, title)}
        onNewChat={newChat}
        onSelectSession={(id) => setActiveId(id)}
        onDeleteSession={deleteSession}
        onSaveStructure={saveStructure}
        onDeleteSaved={(id) =>
          setLibrary((prev) => prev.filter((item) => item.id !== id))
        }
        onStageStructure={stageStructure}
        onAttachStructure={askAiWithStructure}
        onSeedConsumed={() => setEditorSeed(null)}
        onOpenTour={() => setTourOpen(true)}
        onCloseTour={closeTour}
        onConfigChange={patchConfig}
        onReset={resetAll}
        onTeamLogout={handleTeamLogout}
        onTeamDetect={handleTeamDetect}
        onRefreshQuota={handleRefreshQuota}
        onAccountQuick={handleAccountQuick}
        onRequestEmailCode={handleRequestEmailCode}
        onRegister={handleRegister}
        onResetPassword={handleResetPassword}
        onTeamExpired={handleTeamLogout}
      />
    );
  }

  return (
    <div className="app-stage">
      <div className="app-frame">
        <Announcement key={announcementNonce} onOpenTutorial={() => setTourOpen(true)} />
        <main className="app-main">
          <div
            className={
              "screen-slot " + (tab === "chat" ? "is-active" : "is-hidden")
            }
          >
            {activeSession ? (
              <ChatScreen
                config={config}
                session={activeSession}
                sessions={sessions}
                attachment={attachment}
                onClearAttachment={() => setAttachment(null)}
                onMessagesChange={(updater) =>
                  updateMessages(activeSession.id, updater)
                }
                onRename={(title) => renameSession(activeSession.id, title)}
                onNewChat={newChat}
                onSelectSession={(id) => setActiveId(id)}
                onDeleteSession={deleteSession}
                onSaveStructure={saveStructure}
                onEditStructure={(format, data) =>
                  openEditor({ format, data })
                }
                onStageStructure={stageStructure}
                onOpenSettings={() => setTab("settings")}
                onOpenTour={() => setTourOpen(true)}
                registrationOpen={Boolean(teamStatus?.registrationOpen)}
                onAccountQuick={handleAccountQuick}
                onRequestEmailCode={handleRequestEmailCode}
                onRegister={handleRegister}
                onResetPassword={handleResetPassword}
                onRefreshQuota={handleRefreshQuota}
                onTeamExpired={handleTeamLogout}
              />
            ) : null}
          </div>

          <div
            className={
              "screen-slot " + (tab === "editor" ? "is-active" : "is-hidden")
            }
          >
            <EditorScreen
              active={tab === "editor"}
              seed={editorSeed}
              onSeedConsumed={() => setEditorSeed(null)}
              onAskAi={askAiWithStructure}
              onSaveStructure={saveStructure}
            />
          </div>

          <div
            className={
              "screen-slot " + (tab === "library" ? "is-active" : "is-hidden")
            }
          >
            <LibraryScreen
              items={library}
              onOpenEditor={openSaved}
              onDelete={(id) =>
                setLibrary((prev) => prev.filter((item) => item.id !== id))
              }
              onGoChat={() => setTab("chat")}
            />
          </div>

          <div
            className={
              "screen-slot " +
              (tab === "settings" ? "is-active" : "is-hidden")
            }
          >
            <SettingsScreen
              config={config}
              proxyAvailable={proxyAvailable}
              teamEnabled={Boolean(teamStatus?.enabled || config.teamMode)}
              onChange={patchConfig}
              onReset={resetAll}
              onTeamLogout={handleTeamLogout}
              onTeamDetect={handleTeamDetect}
              onRefreshQuota={handleRefreshQuota}
              onGoChat={() => setTab("chat")}
            />
          </div>
        </main>
        <BottomNav active={tab} onChange={handleTab} />
      </div>
      <Tutorial open={tourOpen} onClose={closeTour} onTab={handleTab} />
      <p className="stage-note">
        <span>内置 Kekule + OpenChemLib</span>
        <span>v{CLIENT_VERSION}</span>
      </p>
    </div>
  );
}
