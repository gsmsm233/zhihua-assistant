import { useState } from "react";
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  ChevronRight,
  FlaskConical,
  HelpCircle,
  LibraryBig,
  Megaphone,
  MessageSquareText,
  Settings2,
  Smartphone,
  Sparkles,
  X,
} from "lucide-react";
import type {
  AppConfig,
  ChatMessage,
  ChatSession,
  ChemFormat,
  EditorSeed,
  SavedStructure,
  TeamStatus,
} from "../types";
import { AromaticMark } from "../components/Brand";
import { formatQuota } from "../lib/quota";
import { ChatScreen } from "../screens/ChatScreen";
import { EditorScreen } from "../screens/EditorScreen";
import { LibraryScreen } from "../screens/LibraryScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import { IpadTutorial } from "./IpadTutorial";

type IpadPage = "workspace" | "more";
type IpadPanel = "library" | "settings" | null;

interface IpadShellProps {
  config: AppConfig;
  session: ChatSession;
  sessions: ChatSession[];
  library: SavedStructure[];
  attachment: {
    format: ChemFormat;
    data: string;
    context?: string;
  } | null;
  seed: EditorSeed | null;
  proxyAvailable: boolean | null;
  teamStatus: TeamStatus | null;
  tourOpen: boolean;
  onClearAttachment: () => void;
  onMessagesChange: (updater: (messages: ChatMessage[]) => ChatMessage[]) => void;
  onRename: (title: string) => void;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onSaveStructure: (
    format: ChemFormat,
    data: string,
    title?: string,
  ) => void;
  onDeleteSaved: (id: string) => void;
  onStageStructure: (seed: EditorSeed) => void;
  onAttachStructure: (seed: EditorSeed) => void;
  onSeedConsumed: () => void;
  onOpenTour: () => void;
  onCloseTour: () => void;
  onConfigChange: (patch: Partial<AppConfig>) => void;
  onReset: () => void;
  onTeamLogout: () => void;
  onTeamDetect: (baseUrl: string) => Promise<void>;
  onRefreshQuota: () => Promise<void>;
  onAccountQuick: (
    email: string,
    password: string,
    inviteCode?: string,
  ) => Promise<void>;
  onRequestEmailCode: (
    email: string,
    purpose: "register" | "reset",
  ) => Promise<{ expiresIn: number }>;
  onRegister: (email: string, password: string, code: string) => Promise<void>;
  onResetPassword: (
    email: string,
    password: string,
    code: string,
  ) => Promise<void>;
  onTeamExpired: () => void;
}

const IPAD_ANNOUNCEMENT_TEXT =
  "欢迎使用 iPad 学习工作台：左侧对话，右侧 Kekule 结构画板。手机版与 iPad 版共用账号和额度；可在右上角切换手机版。AI 生成的结构、条件与实验数据请自行核对。";

const MORE_ITEMS = [
  {
    id: "library",
    title: "反应库",
    description: "收藏的结构、路线和画板内容",
    icon: BookMarked,
  },
  {
    id: "settings",
    title: "账号与设置",
    description: "额度、模型池、Skill 和团队账号",
    icon: Settings2,
  },
  {
    id: "tutorial",
    title: "使用教程",
    description: "重新查看手机版功能与快捷操作",
    icon: BookOpen,
  },
] as const;

export function IpadShell(props: IpadShellProps) {
  const {
    config,
    session,
    sessions,
    library,
    attachment,
    seed,
    proxyAvailable,
    teamStatus,
    tourOpen,
    onClearAttachment,
    onMessagesChange,
    onRename,
    onNewChat,
    onSelectSession,
    onDeleteSession,
    onSaveStructure,
    onDeleteSaved,
    onStageStructure,
    onAttachStructure,
    onSeedConsumed,
    onOpenTour,
    onCloseTour,
    onConfigChange,
    onReset,
    onTeamLogout,
    onTeamDetect,
    onRefreshQuota,
    onAccountQuick,
    onRequestEmailCode,
    onRegister,
    onResetPassword,
    onTeamExpired,
  } = props;

  const [page, setPage] = useState<IpadPage>("workspace");
  const [panel, setPanel] = useState<IpadPanel>(null);
  const [announcementOpen, setAnnouncementOpen] = useState(false);

  const returnToWorkspace = () => {
    setPanel(null);
    setPage("workspace");
  };

  const openLibraryItem = (item: SavedStructure) => {
    if (item.format === "scheme") return;
    onStageStructure({
      format: item.format,
      data: item.data,
      title: item.title,
    });
    setPanel(null);
    setPage("workspace");
  };

  const boardPanel = (
    <section className="ipad-workspace" aria-label="iPad 做题工作台">
      <div className="ipad-pane ipad-chat-pane">
        <ChatScreen
          config={config}
          session={session}
          sessions={sessions}
          attachment={attachment}
          onClearAttachment={onClearAttachment}
          onMessagesChange={onMessagesChange}
          onRename={onRename}
          onNewChat={() => {
            onNewChat();
            setPanel(null);
            setPage("workspace");
          }}
          onSelectSession={(id) => {
            onSelectSession(id);
            setPanel(null);
            setPage("workspace");
          }}
          onDeleteSession={onDeleteSession}
          onSaveStructure={onSaveStructure}
          onEditStructure={(format, data) => {
            onStageStructure({ format, data });
            setPage("workspace");
          }}
          onStageStructure={(next) => {
            onStageStructure(next);
            setPage("workspace");
          }}
          onOpenSettings={() => {
            setPage("more");
            setPanel("settings");
          }}
          onOpenTour={onOpenTour}
          registrationOpen={Boolean(teamStatus?.registrationOpen)}
          onAccountQuick={onAccountQuick}
          onRequestEmailCode={onRequestEmailCode}
          onRegister={onRegister}
          onResetPassword={onResetPassword}
          onRefreshQuota={onRefreshQuota}
          onTeamExpired={onTeamExpired}
        />
      </div>
      <div className="ipad-pane ipad-board-pane">
        <EditorScreen
          active
          seed={seed}
          onSeedConsumed={onSeedConsumed}
          onAskAi={(next) => {
            onAttachStructure(next);
            setPage("workspace");
          }}
          onSaveStructure={onSaveStructure}
        />
      </div>
    </section>
  );

  const morePanel = (
    <section className="ipad-more" aria-label="iPad 功能库">
      <header className="ipad-more-head">
        <div>
          <span className="ipad-kicker">MORE TOOLS</span>
          <h1>功能库</h1>
          <p>手机版的功能都在这里，工作台只保留最常用的对话和画板。</p>
        </div>
        <button className="ipad-back" onClick={returnToWorkspace}>
          <ArrowLeft size={15} />
          返回工作台
        </button>
      </header>

      <div className="ipad-feature-grid">
        {MORE_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className="ipad-feature-card"
              onClick={() => {
                if (item.id === "tutorial") {
                  onOpenTour();
                  return;
                }
                setPanel(item.id);
              }}
            >
              <span className="ipad-feature-icon">
                <Icon size={23} />
              </span>
              <span className="ipad-feature-copy">
                <strong>{item.title}</strong>
                <small>{item.description}</small>
              </span>
              <ChevronRight className="ipad-feature-arrow" size={17} />
            </button>
          );
        })}
      </div>

      <div className="ipad-more-note">
        <Sparkles size={17} />
        <p>
          电脑版 Studio 里的实验报告和做题结构编辑器仍可通过「实验报告工作台」打开；
          当前 iPad 工作台优先服务移动端最常用的对话与结构画板。
        </p>
      </div>
    </section>
  );

  const panelContent = (() => {
    if (panel === "library") {
      return (
        <section className="ipad-panel-page">
          <header className="ipad-panel-head">
            <button className="ipad-back" onClick={() => setPanel(null)}>
              <ArrowLeft size={15} />
              功能库
            </button>
            <div>
              <span className="ipad-kicker">LIBRARY</span>
              <h1>反应库</h1>
            </div>
          </header>
          <div className="ipad-panel-body">
            <LibraryScreen
              items={library}
              onOpenEditor={openLibraryItem}
              onDelete={onDeleteSaved}
              onGoChat={returnToWorkspace}
            />
          </div>
        </section>
      );
    }
    if (panel === "settings") {
      return (
        <section className="ipad-panel-page">
          <header className="ipad-panel-head">
            <button className="ipad-back" onClick={() => setPanel(null)}>
              <ArrowLeft size={15} />
              功能库
            </button>
            <div>
              <span className="ipad-kicker">ACCOUNT</span>
              <h1>账号与设置</h1>
            </div>
          </header>
          <div className="ipad-panel-body">
            <SettingsScreen
              config={config}
              proxyAvailable={proxyAvailable}
              teamEnabled={Boolean(teamStatus?.enabled || config.teamMode)}
              onChange={onConfigChange}
              onReset={onReset}
              onTeamLogout={onTeamLogout}
              onTeamDetect={onTeamDetect}
              onRefreshQuota={onRefreshQuota}
              onGoChat={returnToWorkspace}
            />
          </div>
        </section>
      );
    }
    return null;
  })();

  return (
    <div className="ipad-app">
      <div className="ipad-shell">
        <header className="ipad-topbar">
          <div className="ipad-brand">
            <span className="ipad-brand-mark">
              <AromaticMark size={28} />
            </span>
            <div>
              <strong>智化小助手</strong>
              <small>iPad 学习工作台</small>
            </div>
          </div>

          <nav className="ipad-nav" aria-label="iPad 页面">
            <button
              className={page === "workspace" && !panel ? "is-active" : ""}
              onClick={() => {
                setPage("workspace");
                setPanel(null);
              }}
            >
              <MessageSquareText size={16} />
              做题工作台
            </button>
            <button
              className={page === "more" || panel ? "is-active" : ""}
              onClick={() => {
                setPage("more");
                setPanel(null);
              }}
            >
              <LibraryBig size={16} />
              功能库
            </button>
          </nav>

          <div className="ipad-account">
            <div className="ipad-top-actions">
              <button
                type="button"
                className="ipad-top-link"
                onClick={() => setAnnouncementOpen(true)}
                title="查看公告"
              >
                <Megaphone size={14} />
                公告
              </button>
              <button
                type="button"
                className="ipad-top-link"
                onClick={onOpenTour}
                title="查看 iPad 使用教程"
              >
                <HelpCircle size={14} />
                教程
              </button>
              <a
                className="ipad-mobile-link"
                href="/?mobile=1"
                title="切换回手机版"
                onClick={() => {
                  try {
                    sessionStorage.setItem("zhihua.forceMobile", "1");
                  } catch {
                    // Optional session storage.
                  }
                }}
              >
                <Smartphone size={14} />
                手机版
              </a>
            </div>
            <span>
              <strong>{config.teamUserName || config.teamEmail || "未登录"}</strong>
              <small>
                {config.teamMode
                  ? `本周剩余 ${formatQuota(config.teamQuotaRemaining)} / ${formatQuota(config.teamDailyQuota)}`
                  : "个人配置"}
              </small>
            </span>
            <button onClick={() => void onRefreshQuota()} title="刷新额度">
              <Sparkles size={15} />
            </button>
          </div>
        </header>

        <main className="ipad-main">
          {panel ? panelContent : page === "workspace" ? boardPanel : morePanel}
        </main>

        <footer className="ipad-foot">
          <span>内置 Kekule · 结构画板与对话同步</span>
          <a href="/studio" target="_blank" rel="noreferrer">
            打开电脑版 Studio
            <ChevronRight size={12} />
          </a>
        </footer>
      </div>

      {announcementOpen ? (
        <div
          className="ipad-modal"
          role="dialog"
          aria-modal="true"
          aria-label="公告"
          onClick={(event) => {
            if (event.target === event.currentTarget) setAnnouncementOpen(false);
          }}
        >
          <div className="ipad-modal-card">
            <button
              className="ipad-modal-close"
              onClick={() => setAnnouncementOpen(false)}
              aria-label="关闭公告"
            >
              <X size={16} />
            </button>
            <span className="ipad-kicker">NOTICE</span>
            <h2>公告</h2>
            <p>{IPAD_ANNOUNCEMENT_TEXT}</p>
            <button
              className="ipad-tour-primary"
              onClick={() => setAnnouncementOpen(false)}
            >
              我知道了
            </button>
          </div>
        </div>
      ) : null}

      <IpadTutorial open={tourOpen} onClose={onCloseTour} />
    </div>
  );
}
