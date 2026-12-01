import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUp,
  Camera,
  Clock3,
  HelpCircle,
  Images,
  LoaderCircle,
  LogIn,
  PlugZap,
  Settings2,
  Square,
  SquarePen,
  Tablet,
  Trash2,
  UsersRound,
  X,
} from "lucide-react";
import type {
  AppConfig,
  ChatMessage,
  ChatSession,
  ChemFormat,
  EditorSeed,
} from "../types";
import { formatLabel } from "../lib/chem";
import { formatDateTime, formatTime, shortTitle } from "../lib/format";
import { poolLabel } from "../lib/models";
import { formatQuota } from "../lib/quota";
import {
  isConfigured,
  isUserCancelled,
  formatApiError,
  reportViolation,
  streamChat,
  type ChatContent,
} from "../lib/newapi";
import { moderateUserText } from "../lib/moderation";
import { compressChatImage } from "../lib/image";
import { extractStructureSeed } from "../lib/structures";
import { prepareBoardSeed, skippedConditionsNotice } from "../lib/boardSeed";
import { isPendingAssistantMessage, WAITING_MESSAGE } from "../lib/chatStatus";
import { AromaticMark } from "../components/Brand";
import { MarkdownView } from "../components/MarkdownView";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";

interface ChatScreenProps {
  config: AppConfig;
  session: ChatSession;
  sessions: ChatSession[];
  attachment: { format: ChemFormat; data: string; context?: string } | null;
  onClearAttachment: () => void;
  onMessagesChange: (
    updater: (messages: ChatMessage[]) => ChatMessage[],
  ) => void;
  onRename: (title: string) => void;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onSaveStructure: (
    format: ChemFormat,
    data: string,
    title?: string,
  ) => void;
  onEditStructure: (format: ChemFormat, data: string) => void;
  onStageStructure: (seed: EditorSeed) => void;
  onOpenSettings: () => void;
  onOpenTour: () => void;
  registrationOpen: boolean;
  onAccountQuick: (
    email: string,
    password: string,
    inviteCode?: string,
  ) => Promise<void>;
  onRequestEmailCode: (
    email: string,
    purpose: "register" | "reset",
  ) => Promise<{ expiresIn: number }>;
  onRegister: (email: string, password: string, code: string, inviteCode?: string) => Promise<void>;
  onResetPassword: (
    email: string,
    password: string,
    code: string,
  ) => Promise<void>;
  onRefreshQuota: () => Promise<void>;
  onTeamExpired: () => void;
}

const SUGGESTIONS = [
  "设计一条由苯合成苯酚的路线",
  "解释 Diels–Alder 反应的立体选择性",
  "画出阿司匹林并标出官能团",
];

export function ChatScreen(props: ChatScreenProps) {
  const {
    config,
    session,
    sessions,
    attachment,
    onClearAttachment,
    onMessagesChange,
    onRename,
    onNewChat,
    onSelectSession,
    onDeleteSession,
    onSaveStructure,
    onEditStructure,
    onStageStructure,
    onOpenSettings,
    onOpenTour,
    registrationOpen,
    onAccountQuick,
    onRequestEmailCode,
    onRegister,
    onResetPassword,
    onRefreshQuota,
    onTeamExpired,
  } = props;

  const notify = useToast();
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [activeAssistantId, setActiveAssistantId] = useState<string | null>(null);
  const streamingRef = useRef(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register" | "reset">("login");
  const [emailCode, setEmailCode] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeCooldown, setCodeCooldown] = useState(0);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(() =>
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("history") === "1",
  );
  const listRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stickRef = useRef(true);
  const [images, setImages] = useState<string[]>([]);
  const [imageBusy, setImageBusy] = useState(false);
  const [viewImage, setViewImage] = useState<string | null>(null);
  const [moderationAlert, setModerationAlert] = useState<{
    title: string;
    message: string;
    banned?: boolean;
  } | null>(null);

  const configured = isConfigured(config);

  useEffect(() => {
    if (stickRef.current && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [session.messages, streaming]);

  useEffect(() => {
    stickRef.current = true;
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [session.id]);

  const onScroll = () => {
    const el = listRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };

  const resizeInput = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 132) + "px";
  };

  const buildAttachmentBlock = () => {
    if (!attachment) return "";
    const lang =
      attachment.format === "scheme" ? "scheme" : attachment.format;
    const context = attachment.context?.trim();
    const block = "```" + lang + "\n" + attachment.data.trim() + "\n```";
    return [context, block].filter(Boolean).join("\n\n");
  };

  const addImages = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    setImageBusy(true);
    try {
      const next = [...images];
      for (const file of Array.from(files)) {
        if (next.length >= 2) break;
        next.push(await compressChatImage(file));
      }
      setImages(next);
    } catch (err) {
      notify((err as Error)?.message || "图片读取失败");
    } finally {
      setImageBusy(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (galleryRef.current) galleryRef.current.value = "";
    }
  };

  const send = async (preset?: string) => {
    if (streamingRef.current || imageBusy) return;
    const text = (preset ?? input).trim();
    if (!text && !attachment && images.length === 0) return;
    const localModeration = moderateUserText(text);
    if (localModeration) {
      const result = await reportViolation(
        config,
        localModeration.category,
        localModeration.reason,
      ).catch(() => null);
      const banned = Boolean(result?.banned);
      setModerationAlert({
        title: localModeration.title,
        message: result
          ? `${localModeration.message} ${
              banned
                ? "账号已被停用。"
                : `多次违规可能会停用账号（当前第 ${result.warnings}/${
                    result.threshold || 6
                  } 次）。`
            }`
          : localModeration.message,
        banned,
      });
      return;
    }
    if (config.teamMode && !config.teamToken) {
      notify("先登录邮箱账号，再开始对话");
      return;
    }
    if (!configured) {
      notify("先在设置里连接 NewAPI 网关");
      onOpenSettings();
      return;
    }
    streamingRef.current = true;

    const hiddenContext = buildAttachmentBlock();
    const visibleText =
      text ||
      (attachment
        ? "请分析当前画板上的结构。"
        : images.length
          ? "请解答图片中的有机化学题目，并给出结构。"
          : "");
    const userMessage: ChatMessage = {
      id: "m-" + crypto.randomUUID(),
      role: "user",
      content: visibleText,
      createdAt: Date.now(),
      images: images.length ? [...images] : undefined,
      hiddenContext: hiddenContext || undefined,
    };
    const assistantId = "m-" + crypto.randomUUID();
    const assistantMessage: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      model: config.model,
    };

    const firstMessage = session.messages.length === 0;
    onMessagesChange((messages) => [...messages, userMessage, assistantMessage]);
    if (firstMessage)
      onRename(
        shortTitle(
          text ||
            (attachment ? "画板讨论" : images.length ? "图片识题" : "结构讨论"),
        ),
      );
    setInput("");
    setImages([]);
    onClearAttachment();
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setActiveAssistantId(assistantId);
    setStreaming(true);
    stickRef.current = true;

    const controller = new AbortController();
    abortRef.current = controller;
    let buffer = "";
    let timer: number | null = null;

    const flush = () => {
      if (!buffer) return;
      const chunk = buffer;
      buffer = "";
      onMessagesChange((messages) =>
        messages.map((m) =>
          m.id === assistantId ? { ...m, content: m.content + chunk } : m,
        ),
      );
    };

    const schedule = () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = null;
        flush();
      }, 42);
    };

    const history: {
      role: "user" | "assistant";
      content: ChatContent;
    }[] = [...session.messages, userMessage]
      .filter((m) => !m.error && !m.incomplete && !m.stopped && (m.content.trim() || m.images?.length))
      .slice(-14)
      .map((m) => {
        const merged = [m.content, m.hiddenContext]
          .filter(Boolean)
          .join("\n\n");
        if (m.images?.length) {
          return {
            role: m.role,
            content: [
              {
                type: "text" as const,
                text: merged || "请分析这张图片。",
              },
              ...m.images.map((url) => ({
                type: "image_url" as const,
                image_url: { url },
              })),
            ],
          };
        }
        return { role: m.role, content: merged };
      });
    let fullText = "";

    try {
      const result = await streamChat({
        config,
        promptMode: "chat",
        pool: config.modelPool,
        skillEnabled: config.skillEnabled,
        systemExtra: config.systemExtra,
        messages: history,
        signal: controller.signal,
        onDelta: (delta) => {
          fullText += delta;
          buffer += delta;
          schedule();
        },
      });
      if (timer) window.clearTimeout(timer);
      timer = null;
      const tail = buffer;
      buffer = "";
      // One final message update combines the last delta, model and request id.
      // This avoids a second full message-list render right as the structure
      // card is being prepared.
      onMessagesChange((messages) => messages.map((m) => m.id === assistantId
        ? {
            ...m,
            content: m.content + tail,
            model: result.model,
            requestId: result.requestId,
            incomplete: false,
          }
        : m));
      const staged = extractStructureSeed(fullText);
      if (staged) {
        try {
          let skipped: number[] = [];
          const board = await prepareBoardSeed(staged, (steps) => { skipped = steps; });
          if (!controller.signal.aborted) {
            onStageStructure(board);
            notify(skipped.length ? `路线结构已同步；${skippedConditionsNotice(skipped)}` : staged.format === "scheme" ? "整条路线已从同一回答同步到画板，无需再次提问" : "结构已同步到画板");
          }
        } catch (error) {
          // Validation/conversion is not an upstream failure. Keep the answer
          // and never replace an existing board with a partial/invalid scene.
          notify(`解读已保留，画板未更新：${error instanceof Error ? error.message : "结构转换失败"}`);
        }
      }
    } catch (err) {
      if (timer) window.clearTimeout(timer);
      timer = null;
      flush();
      if (isUserCancelled(err)) {
        onMessagesChange((messages) =>
          messages.map((m) =>
            m.id === assistantId ? { ...m, stopped: true, incomplete: true } : m,
          ),
        );
        notify("已停止生成，当前内容为未完成草稿");
      } else {
        const apiError = err as { status?: number; message?: string; requestId?: string };
        const message = formatApiError(err);
        const banned =
          apiError?.status === 403 &&
          /(?:停用|封禁|违规|警告)/.test(message);
        if (
          apiError?.status === 422 ||
          (banned && /内容已拦截|此话题不适用|提示词|辱骂/.test(message))
        ) {
          onMessagesChange((messages) =>
            messages.filter(
              (m) => m.id !== assistantId && m.id !== userMessage.id,
            ),
          );
          setModerationAlert({
            title: banned ? "账号已被停用" : "内容未发送",
            message,
            banned,
          });
        } else {
          if (config.teamMode && apiError?.status === 401) {
            onTeamExpired();
          }
          const upgradeHint =
            config.modelPool === "normal"
              ? "\n\n> 普通池暂时失败。如这道题要求较高，可到设置切换到高级池后重试。"
              : "";
          onMessagesChange((messages) =>
            messages.map((m) => {
              if (m.id !== assistantId) return m;
              const hasContent = Boolean(m.content.trim());
              return {
                ...m,
                content: hasContent
                  ? m.content + "\n\n> 生成中断：" + message + upgradeHint
                  : message + upgradeHint,
                error: !hasContent,
                incomplete: true,
                requestId: apiError.requestId || m.requestId,
              };
            }),
          );
        }
      }
    } finally {
      streamingRef.current = false;
      setStreaming(false);
      setActiveAssistantId(null);
      abortRef.current = null;
      if (stickRef.current && listRef.current) {
        listRef.current.scrollTop = listRef.current.scrollHeight;
      }
      if (config.teamMode && config.teamToken) {
        void onRefreshQuota();
      }
    }
  };

  const stop = () => {
    abortRef.current?.abort();
  };

  const newChatSafe = () => {
    if (streaming) {
      notify("请先停止当前生成");
      return;
    }
    onNewChat();
  };

  const selectSessionSafe = (id: string) => {
    if (streaming) {
      notify("请先停止当前生成，再切换对话");
      return;
    }
    onSelectSession(id);
  };

  const deleteSessionSafe = (id: string) => {
    if (streaming && id === session.id) {
      notify("请先停止当前生成");
      return;
    }
    onDeleteSession(id);
  };

  const submitAuth = async (e: FormEvent) => {
    e.preventDefault();
    if (loginBusy) return;
    const email = loginEmail.trim();
    const password = loginPassword;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setLoginError("请输入有效的邮箱地址。");
      return;
    }
    if (password.length < 8) {
      setLoginError("密码至少需要 8 位。");
      return;
    }
    if (authMode !== "login" && !/^\d{6}$/.test(emailCode.trim())) {
      setLoginError("请输入 6 位邮箱验证码。");
      return;
    }
    setLoginBusy(true);
    setLoginError(null);
    try {
      if (authMode === "login") {
        await onAccountQuick(email, password);
      } else if (authMode === "register") {
        await onRegister(email, password, emailCode.trim(), inviteCode.trim());
      } else {
        await onResetPassword(email, password, emailCode.trim());
      }
      setLoginPassword("");
      setEmailCode("");
      setInviteCode("");
      setAuthMode("login");
    } catch (err) {
      setLoginError((err as Error)?.message || "操作失败，请重试。");
    } finally {
      setLoginBusy(false);
    }
  };

  const requestCode = async () => {
    if (codeBusy || codeCooldown > 0) return;
    const email = loginEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setLoginError("请输入有效的邮箱地址。");
      return;
    }
    setCodeBusy(true);
    setLoginError(null);
    try {
      const purpose = authMode === "reset" ? "reset" : "register";
      const result = await onRequestEmailCode(email, purpose);
      const seconds = Math.max(60, Math.min(600, Number(result.expiresIn) || 600));
      setCodeCooldown(60);
      notify(`验证码已发送，${Math.round(seconds / 60)} 分钟内有效`);
    } catch (err) {
      setLoginError((err as Error)?.message || "验证码发送失败。");
    } finally {
      setCodeBusy(false);
    }
  };

  useEffect(() => {
    if (codeCooldown <= 0) return;
    const timer = window.setTimeout(() => setCodeCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [codeCooldown]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      !e.nativeEvent.isComposing &&
      window.matchMedia("(pointer: fine)").matches
    ) {
      e.preventDefault();
      void send();
    }
  };

  const orderedSessions = [...sessions].sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );

  return (
    <section className={"screen chat-screen" + (config.teamMode && !config.teamToken ? " is-logged-out" : "")} aria-label="对话">
      <header className="app-head">
        <div className="brand">
          <span className="brand-mark">
            <AromaticMark size={30} />
          </span>
          <div className="brand-text">
            <strong>智化小助手</strong>
            <span>有机合成工作台</span>
          </div>
        </div>
        <div className="head-actions">
          <a
            className="icon-btn ipad-entry"
            href="/ipad"
            aria-label="打开 iPad 版"
            title="打开 iPad 版"
            onClick={() => {
              try {
                sessionStorage.removeItem("zhihua.forceMobile");
              } catch {
                // Optional session storage.
              }
            }}
          >
            <Tablet size={18} />
          </a>
          <button
            className={"model-chip " + (configured ? "is-online" : "")}
            onClick={onOpenSettings}
            title="连接设置"
          >
            <i />
            <span>
              {configured
                ? poolLabel(config.modelPool)
                : config.teamMode
                  ? "未登录"
                  : "未连接"}
            </span>
          </button>
          <button
            className="icon-btn"
            onClick={onOpenTour}
            aria-label="新手教程"
            title="新手教程"
          >
            <HelpCircle size={18} />
          </button>
          <button
            className="icon-btn"
            onClick={() => setHistoryOpen(true)}
            aria-label="对话历史"
            title="对话历史"
          >
            <Clock3 size={18} />
          </button>
          <button
            className="icon-btn"
            onClick={newChatSafe}
            aria-label="新建对话"
            title="新建对话"
          >
            <SquarePen size={18} />
          </button>
        </div>
      </header>

      <div className="message-list" ref={listRef} onScroll={onScroll}>
        {!config.teamMode && !configured ? (
          <div className="setup-card">
            <span className="setup-icon">
              <PlugZap size={19} />
            </span>
            <div>
              <strong>还没有接上 NewAPI</strong>
              <p>
                填入团队网关地址和你的令牌，模型就会出现在这里。画板可以先玩。
              </p>
            </div>
            <button className="text-btn" onClick={onOpenSettings}>
              去连接
            </button>
          </div>
        ) : null}

        {session.messages.length === 0 ? (
          <div className="empty-state">
            <div className="reaction-hero" aria-hidden="true">
              <svg viewBox="0 0 220 140" role="img">
                <g
                  stroke="currentColor"
                  strokeWidth="1.4"
                  fill="none"
                  strokeLinejoin="round"
                  className="hero-ink"
                >
                  <path d="M44 37 72 53v32L44 101 16 85V53l28-16Z" />
                  <circle cx="44" cy="69" r="16" opacity=".55" />
                  <path d="M72 53 96 39" />
                  <path d="M44 101v16h-7" />
                </g>
                <g className="hero-arrow" fill="none" stroke="currentColor">
                  <path
                    d="M91 82c22 26 59 24 76-4"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeDasharray="3 4"
                  />
                  <path
                    d="m161 71 8 6-9 5"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
                <g className="hero-symbols">
                  <text x="100" y="34" fontSize="12" fill="currentColor">
                    NO₂
                  </text>
                  <text x="160" y="112" fontSize="12" fill="currentColor">
                    OH
                  </text>
                  <text
                    x="14"
                    y="132"
                    fontSize="9"
                    fill="currentColor"
                    opacity=".62"
                    letterSpacing="1.5"
                  >
                    C₆H₆ → C₆H₅OH
                  </text>
                </g>
                <circle
                  cx="169"
                  cy="78"
                  r="3"
                  className="hero-dot"
                  fill="currentColor"
                />
              </svg>
            </div>
            <h1>把反应画出来。</h1>
            <p className="empty-sub">
              问结构、推机理、设计路线。每条回答都会落到可编辑的结构上，
              而不是停在文字里。
            </p>
            <div className="suggestions">
              {SUGGESTIONS.map((text) => (
                <button
                  key={text}
                  className="suggestion"
                  onClick={() => void send(text)}
                >
                  <span>{text}</span>
                  <ArrowUp size={14} />
                </button>
              ))}
            </div>
            <div className="empty-meta">
              <span>
                <i className="dot" />
                内置 Kekule 结构引擎
              </span>
              <span>{config.skillEnabled ? "有机 Skill 已装载" : "Skill 未启用"}</span>
            </div>
          </div>
        ) : null}

        {session.messages.map((message) =>
          message.role === "user" ? (
            <article className="msg msg-user" key={message.id}>
              {message.images?.length ? (
                <div className="msg-images">
                  {message.images.map((src, index) => (
                    <img
                      key={index}
                      src={src}
                      alt={"题目图片 " + (index + 1)}
                      onClick={() => setViewImage(src)}
                    />
                  ))}
                </div>
              ) : null}
              <div className="user-bubble">
                {displayUserText(message.content)}
              </div>
            </article>
          ) : (
            <article
              className={"msg msg-assistant" + (message.error ? " is-error" : "")}
              key={message.id}
            >
              {message.error ? (
                <div className="assistant-error">
                  <AlertCircle size={18} />
                  <div>
                    <strong>这次没有生成出来</strong>
                    <p>{message.content}</p>
                    <button className="text-btn" onClick={onOpenSettings}>
                      检查连接设置
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {isPendingAssistantMessage(message, activeAssistantId, streaming) ? (
                    <div className="typing">
                      <LoaderCircle size={16} className="spin" />
                      <span>{WAITING_MESSAGE}</span>
                    </div>
                  ) : (
                    <MarkdownView
                      content={message.content}
                      onEditStructure={onEditStructure}
                      onSaveStructure={onSaveStructure}
                      deferStructures={streaming && message.id === activeAssistantId}
                    />
                  )}
                  <footer className="msg-foot">
                    <span>{message.model || config.model}</span>
                    <span>{formatTime(message.createdAt)}</span>
                    {message.stopped ? <span>已停止 · 未完成草稿</span> : message.incomplete ? <span>未完成草稿</span> : null}
                    {message.requestId ? <span title={message.requestId}>请求编号：{message.requestId}</span> : null}
                  </footer>
                </>
              )}
            </article>
          ),
        )}
      </div>

      {config.teamMode && !config.teamToken ? (
        <div className="login-dock">
          <form className="team-login" onSubmit={submitAuth}>
            <div className="team-login-head">
              <span className="team-login-icon">
                <UsersRound size={19} />
              </span>
              <div>
                <strong>{config.teamName || "团队空间"}</strong>
                <p>邮箱注册后可领取普通账号额度，实验和聊天共用。</p>
              </div>
            </div>

            <div className="auth-mode-tabs" role="tablist" aria-label="账号操作">
              <button
                type="button"
                className={authMode === "login" ? "is-active" : ""}
                onClick={() => {
                  setAuthMode("login");
                  setLoginError(null);
                }}
              >
                登录
              </button>
              <button
                type="button"
                className={authMode === "register" ? "is-active" : ""}
                disabled={!registrationOpen}
                onClick={() => {
                  setAuthMode("register");
                  setLoginError(null);
                }}
              >
                注册
              </button>
            </div>

            <div className="team-login-fields auth-fields">
              <label>
                <span>邮箱</span>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@example.com"
                  autoCapitalize="off"
                  spellCheck={false}
                />
              </label>
              <label>
                <span>{authMode === "reset" ? "新密码" : "密码"}</span>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  autoComplete={authMode === "login" ? "current-password" : "new-password"}
                  placeholder="至少 8 位"
                />
              </label>
              {authMode === "register" ? (
                <label>
                  <span>邀请码（选填）</span>
                  <input
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12))}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    placeholder="填写好友邀请码，邀请人获得额外额度"
                  />
                </label>
              ) : null}
              {authMode !== "login" ? (
                <label>
                  <span>邮箱验证码</span>
                  <div className="auth-code-row">
                    <input
                      value={emailCode}
                      onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      placeholder="6 位数字"
                    />
                    <button
                      type="button"
                      className="auth-code-btn"
                      onClick={() => void requestCode()}
                      disabled={codeBusy || codeCooldown > 0}
                    >
                      {codeBusy ? <LoaderCircle size={13} className="spin" /> : null}
                      {codeCooldown > 0 ? `${codeCooldown}s` : "获取验证码"}
                    </button>
                  </div>
                </label>
              ) : null}
            </div>
            {loginError ? (
              <p className="team-login-error">
                <AlertCircle size={13} />
                {loginError}
              </p>
            ) : null}
            <button
              className="team-login-btn"
              type="submit"
              disabled={loginBusy}
            >
              {loginBusy ? (
                <LoaderCircle size={15} className="spin" />
              ) : (
                <LogIn size={15} />
              )}
              {loginBusy
                ? "请稍候"
                : authMode === "login"
                  ? "登录"
                  : authMode === "register"
                    ? "注册账号"
                    : "重置密码并登录"}
            </button>
            <div className="auth-links">
              {authMode === "login" ? (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("reset");
                    setLoginError(null);
                  }}
                >
                  忘记密码
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setLoginError(null);
                  }}
                >
                  返回登录
                </button>
              )}
            </div>
            <p className="team-login-hint">
              {registrationOpen
                ? "新用户使用邮箱验证码注册，默认普通账号；首次注册会显示公告和新手教程。"
                : "管理员暂时关闭了注册；已有账号可直接登录。"}
            </p>
          </form>
        </div>
      ) : null}

      <div className="composer-wrap">
        {attachment ? (
          <div className="attachment-chip">
            <FlaskGlyph />
            <span>已附加结构 · {formatLabel(attachment.format)}</span>
            <button
              className="chip-x"
              onClick={onClearAttachment}
              aria-label="移除附加结构"
            >
              <X size={13} />
            </button>
          </div>
        ) : null}
        {images.length ? (
          <div className="composer-images">
            {images.map((src, index) => (
              <div className="composer-image" key={index}>
                <img src={src} alt={"待发送图片 " + (index + 1)} />
                <button
                  onClick={() =>
                    setImages((prev) => prev.filter((_, i) => i !== index))
                  }
                  aria-label="移除图片"
                >
                  <X size={12} />
                </button>
              </div>
            ))}
            {imageBusy ? (
              <span className="composer-image-busy">
                <LoaderCircle size={14} className="spin" />
                压缩中
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="composer">
          <button
            className="composer-camera"
            onClick={() => cameraRef.current?.click()}
            disabled={streaming || imageBusy || images.length >= 2}
            aria-label="拍照识题"
            title="拍照识题"
          >
            <Camera size={19} />
          </button>
          <button
            className="composer-camera"
            onClick={() => galleryRef.current?.click()}
            disabled={streaming || imageBusy || images.length >= 2}
            aria-label="从相册选择图片"
            title="从相册选择图片"
          >
            <Images size={19} />
          </button>
          <input
            ref={cameraRef}
            className="visually-hidden"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void addImages(e.target.files)}
          />
          <input
            ref={galleryRef}
            className="visually-hidden"
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => void addImages(e.target.files)}
          />
          <textarea
            ref={textareaRef}
            value={input}
            rows={1}
            placeholder={
              configured
                ? "问一个有机化学问题，或拍一张题目照片…"
                : config.teamMode
                  ? "先登录邮箱账号，再开始对话…"
                  : "先连接 NewAPI，再开始对话…"
            }
            onChange={(e) => {
              setInput(e.target.value);
              resizeInput();
            }}
            onPaste={(event) => {
              const files = Array.from(event.clipboardData.items)
                .map((item) => item.getAsFile())
                .filter((file): file is File => Boolean(file));
              if (files.some((file) => file.type.startsWith("image/"))) {
                event.preventDefault();
                void addImages(files);
              }
            }}
            onKeyDown={onKeyDown}
          />
          {streaming ? (
            <button className="send-btn is-stop" onClick={stop} aria-label="停止生成">
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              className="send-btn"
              onClick={() => void send()}
              disabled={imageBusy || (!input.trim() && !attachment && images.length === 0)}
              aria-label="发送"
            >
              <ArrowUp size={19} />
            </button>
          )}
        </div>
        <div className="composer-meta">
          <span className="cm-left">
            <Settings2 size={12} />
            {config.skillEnabled ? "有机 Skill" : "通用模式"}
          </span>
          <span className="cm-right">
            {config.teamMode
              ? config.teamToken
                ? `${config.teamEmail || config.teamUserName} · 剩余 ${formatQuota(
                    config.teamQuotaRemaining,
                  )}`
                : "团队 · 未登录"
              : config.transport === "direct"
                ? "直连"
                : config.transport === "proxy"
                  ? "本地代理"
                  : "自动路由"}
          </span>
        </div>
        <p className="composer-pool-note">
          当前使用{config.modelPool === "normal" ? "普通模型" : "高级模型"}。如果回答效果不佳或结构多次失败，可到设置切换高级模型重试。
        </p>
        <p className="composer-legal">
          仅用于辅助化学学习与教学，禁止用于任何非法用途。AI 内容与实验报告须由教师审核，实际实验前请核对试剂、条件与安全信息。
        </p>
      </div>

      {moderationAlert ? (
        <div
          className="moderation-layer"
          role="dialog"
          aria-modal="true"
          aria-label="内容提醒"
        >
          <div className="moderation-card">
            <span className="moderation-icon">
              <AlertTriangle size={22} />
            </span>
            <strong>{moderationAlert.title}</strong>
            <p>{moderationAlert.message}</p>
            <button
              className="moderation-ok"
              onClick={() => {
                const banned = Boolean(moderationAlert.banned);
                setModerationAlert(null);
                if (banned) onTeamExpired();
              }}
            >
              我知道了
            </button>
          </div>
        </div>
      ) : null}

      {viewImage ? (
        <div
          className="image-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="查看原图"
          onClick={() => setViewImage(null)}
        >
          <button
            className="image-lightbox-close"
            onClick={() => setViewImage(null)}
            aria-label="关闭原图"
          >
            <X size={20} />
          </button>
          <img
            src={viewImage}
            alt="原图"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      ) : null}

      <Sheet
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title="对话历史"
        subtitle="只保存在这台设备上"
      >        <button
          className="sheet-primary"
          onClick={() => {
            if (streaming) {
              notify("请先停止当前生成");
              return;
            }
            onNewChat();
            setHistoryOpen(false);
          }}
        >
          <SquarePen size={16} />
          新建对话
        </button>
        <div className="session-list">
          {orderedSessions.map((item) => (
            <div
              key={item.id}
              className={
                "session-row" + (item.id === session.id ? " is-active" : "")
              }
            >
              <button
                className="session-main"
                onClick={() => {
                  selectSessionSafe(item.id);
                  setHistoryOpen(false);
                }}
              >
                <span>{item.title || "新对话"}</span>
                <small>
                  {formatDateTime(item.updatedAt)} · {item.messages.length} 条
                </small>
              </button>
              <button
                className="icon-btn sm danger"
                onClick={() => deleteSessionSafe(item.id)}
                aria-label="删除对话"
                title="删除对话"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
        {orderedSessions.length === 0 ? (
          <p className="sheet-empty">还没有对话。</p>
        ) : null}
      </Sheet>
    </section>
  );
}

function displayUserText(content: string): string {
  const stripped = content
    .replace(/```(?:kcj|cml|mol|smiles|scheme)[\s\S]*?```/gi, "")
    .trim();
  return stripped || "画板内容已作为后台上下文发送给 AI";
}

function FlaskGlyph() {  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 3h6M10 3v6l-5 8a3 3 0 0 0 2.6 4.5h8.8A3 3 0 0 0 19 17l-5-8V3" />
      <path d="M7.5 15h9" />
    </svg>
  );
}
