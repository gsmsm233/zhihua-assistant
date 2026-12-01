import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Beaker,
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileJson,
  ImagePlus,
  LoaderCircle,
  LogIn,
  LogOut,
  MessageSquareText,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  WandSparkles,
} from "lucide-react";
import { AromaticMark } from "../components/Brand";
import { Announcement } from "../components/Announcement";
import { compressChatImage } from "../lib/image";
import { CLIENT_VERSION } from "../lib/version";
import { normalizePool } from "../lib/models";
import {
  accountMe,
  accountQuick,
  fetchTeamStatus,
  formatApiError,
  isUserCancelled,
  streamChat,
  type ApiError,
} from "../lib/newapi";
import { formatQuota } from "../lib/quota";
import { membershipConfig, isVipActive, formatVipExpiry } from "../lib/membership";
import { moderateUserText } from "../lib/moderation";
import { loadConfig, saveConfig } from "../lib/storage";
import type { AppConfig, SavedStructure, TeamStatus } from "../types";
import { LabEditor } from "./LabEditor";
import { completeLabStructureImages } from "./labImages";
import { validateTeacherLabContent } from "./labQuality";
import { validateBoardKcj } from "../lib/validateBoardKcj";
import { WAITING_MESSAGE } from "../lib/chatStatus";
import { MoleculeBoard } from "./MoleculeBoard";
import { StudioTutorial } from "./StudioTutorial";
import { useExportGuide } from "./ExportGuide";
import { ChemCanvas, SchemeView } from "../components/ChemView";
import {
  applyLabRefinement,
  assistantMessage,
  buildLabMessages,
  buildLabRefineMessages,
  buildMoleculeMessages,
  createBlankLab,
  extractJson,
  hasFullReport,
  makeLabFiles,
  moleculeChatText,
  normalizeLab,
  parseMoleculeAnswer,
  type LabForm,
  type LabReportFile,
  type MoleculeResult,
  type MoleculeStructure,
  type OutputFile,
  type StudioMode,
} from "./templates";
import "./studio.css";

const STORE_KEY = "zhihua.studio.v1";
const LIBRARY_KEY = "zhihua.studio.library.v1";

function loadStudioLibrary(): SavedStructure[] {
  try {
    const raw = localStorage.getItem(LIBRARY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as SavedStructure[]) : [];
  } catch {
    return [];
  }
}

const DEFAULT_LAB: LabForm = {
  title: "",
  target: "",
  purpose: "",
  reagents: "",
  apparatus: "",
  dataNotes: "",
  notes: "",
};

function plainLabText(value: unknown): string {
  return String(value || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function rowHasContent(row: Record<string, unknown>): boolean {
  return Object.entries(row).some(([key, value]) => {
    if (key === "number") return false;
    if (Array.isArray(value)) return value.length > 0;
    return Boolean(plainLabText(value));
  });
}

function isBlankLab(report: LabReportFile | null): boolean {
  if (!report) return false;
  const body = report.report;
  return (
    !plainLabText(body.title) &&
    !plainLabText(body.purpose) &&
    !plainLabText(body.principle) &&
    !plainLabText(body.apparatus) &&
    !plainLabText(body.data) &&
    !plainLabText(body.productAppearance) &&
    !plainLabText(body.calculations) &&
    !plainLabText(body.discussion) &&
    !plainLabText(body.conclusion) &&
    !body.constants.some((row) => rowHasContent(row as unknown as Record<string, unknown>)) &&
    !body.dosage.some((row) => rowHasContent(row as unknown as Record<string, unknown>)) &&
    !body.procedures.some((row) => rowHasContent(row as unknown as Record<string, unknown>))
  );
}

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  images?: string[];
  error?: boolean;
}

interface SavedStudio {
  lab?: LabReportFile | null;
  moleculeResult?: MoleculeResult | null;
  moleculeChat?: ChatEntry[];
  labChat?: ChatEntry[];
  mode?: StudioMode;
}

function loadStudio(): SavedStudio {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SavedStudio;
    if (parsed && typeof parsed === "object" && Array.isArray(parsed.moleculeChat)) {
      parsed.moleculeChat = parsed.moleculeChat.map((entry) => ({
        ...entry,
        text: String(entry.text || "").replace(
          /\[结构已提取，JSON 在右侧\]/g,
          "[结构已提取，右侧可查看并编辑]",
        ),
      }));
    }
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function chatId() {
  return "c-" + crypto.randomUUID();
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

function downloadFile(file: OutputFile) {
  downloadBlob(
    new Blob([file.content], { type: file.mime + ";charset=utf-8" }),
    file.name,
  );
}

export function StudioApp() {
  const saved = useRef(loadStudio()).current;
  const [config, setConfig] = useState<AppConfig>(() => loadConfig());
  const [teamStatus, setTeamStatus] = useState<TeamStatus | null>(null);
  const [mode, setMode] = useState<StudioMode>(
    saved.mode === "lab" ? "lab" : "molecule",
  );
  const [lab, setLab] = useState<LabReportFile | null>(() =>
    saved.lab
      ? normalizeLab(saved.lab, {
          ...DEFAULT_LAB,
          title: String(saved.lab.report?.title || ""),
        })
      : saved.mode === "lab"
        ? createBlankLab()
        : null,
  );
  const [moleculeResult, setMoleculeResult] =
    useState<MoleculeResult | null>(saved.moleculeResult || null);
  const [boardSeed, setBoardSeed] = useState<MoleculeStructure | null>(
    saved.moleculeResult?.structures.find(
      (structure) => structure.kind !== "scheme",
    ) || null,
  );
  const [labChat, setLabChat] = useState<ChatEntry[]>(
    Array.isArray(saved.labChat) ? saved.labChat : [],
  );
  const [moleculeChat, setMoleculeChat] = useState<ChatEntry[]>(
    Array.isArray(saved.moleculeChat) ? saved.moleculeChat : [],
  );
  const [library, setLibrary] = useState<SavedStructure[]>(loadStudioLibrary);
  const [input, setInput] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [imageBusy, setImageBusy] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(() => {
    try {
      return localStorage.getItem("zhihua.studio.tour.v1") !== "done";
    } catch {
      return true;
    }
  });
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [focusLabel, setFocusLabel] = useState("");
  const [email, setEmail] = useState(config.teamEmail || "");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<LabReportFile | null>(null);
  const [exporting, setExporting] = useState(false);
  const { requestExport, exportGuide } = useExportGuide();
  const chatEndRef = useRef<HTMLDivElement>(null);
  const generationAbort = useRef<AbortController | null>(null);
  const generationRequestId = useRef<string | undefined>(undefined);
  const [generationStatus, setGenerationStatus] = useState("");
  useEffect(() => () => generationAbort.current?.abort(), []);

  const loggedIn = Boolean(config.teamMode && config.teamToken);
  const chat = mode === "lab" ? labChat : moleculeChat;

  useEffect(() => {
    saveConfig(config);
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_KEY, JSON.stringify(library));
    } catch {
      // Local storage may be unavailable.
    }
  }, [library]);

  useEffect(() => {
    let alive = true;
    fetchTeamStatus(config.teamBaseUrl).then((status) => {
      if (alive) setTeamStatus(status);
    });
    return () => {
      alive = false;
    };
  }, [config.teamBaseUrl]);

  useEffect(() => {
    if (!config.teamToken) return;
    let alive = true;
    accountMe(config.teamToken, config.teamProofKey, config.teamBaseUrl).then(
      (me) => {
        if (!alive || !me) return;
        setConfig((prev) => ({
          ...prev,
          teamEmail: me.user.email,
          teamUserName: me.user.name,
          teamName: me.teamName || prev.teamName,
          teamRole: me.user.role,
          ...membershipConfig(me.user),
          teamModel: me.user.model,
          model: me.user.model,
          teamQuotaTotal: me.user.quotaTotal,
          teamQuotaRemaining: me.user.quotaRemaining,
          teamQuotaUsed: me.user.quotaUsed,
        }));
      },
    );
    return () => {
      alive = false;
    };
  }, [config.teamToken, config.teamProofKey, config.teamBaseUrl]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          STORE_KEY,
          JSON.stringify({
            lab,
            moleculeResult,
            labChat,
            moleculeChat,
            mode,
          }),
        );
      } catch {
        // localStorage may be unavailable.
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [lab, moleculeResult, labChat, moleculeChat, mode]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [chat.length, busy, mode]);

  const setChat = (next: ChatEntry[] | ((prev: ChatEntry[]) => ChatEntry[])) => {
    if (mode === "lab") setLabChat(next);
    else setMoleculeChat(next);
  };

  const appendChat = (entry: ChatEntry) => {
    setChat((prev) => [...prev, entry]);
  };

  const closeTutorial = () => {
    try {
      localStorage.setItem("zhihua.studio.tour.v1", "done");
    } catch {
      // Ignore storage failures.
    }
    setTutorialOpen(false);
  };

  const addImages = async (files: FileList | File[] | null) => {
    if (!files?.length) return;
    setImageBusy(true);
    try {
      const next = [...pendingImages];
      for (const file of Array.from(files)) {
        if (next.length >= 2) break;
        if (!file.type.startsWith("image/")) continue;
        next.push(await compressChatImage(file));
      }
      setPendingImages(next);
    } catch (err) {
      setError((err as Error)?.message || "图片读取失败。");
    } finally {
      setImageBusy(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };

  const login = async () => {
    setLoginError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLoginError("请输入有效的邮箱地址。");
      return;
    }
    if (password.length < 8) {
      setLoginError("密码至少需要 8 位。");
      return;
    }
    setLoginBusy(true);
    try {
      const result = await accountQuick(
        email.trim(),
        password,
        config.teamBaseUrl,
        inviteCode.trim(),
      );
      setConfig((prev) => ({
        ...prev,
        teamMode: true,
        teamToken: result.token,
        teamProofKey: result.proofKey,
        teamName: result.teamName,
        teamEmail: result.user.email,
        teamUserName: result.user.name,
        teamRole: result.user.role,
        ...membershipConfig(result.user),
        teamQuotaTotal: result.user.quotaTotal,
        teamQuotaRemaining: result.user.quotaRemaining,
        teamQuotaUsed: result.user.quotaUsed,
      }));
      setPassword("");
      setInviteCode("");
      setNotice("已登录：" + result.user.email);
    } catch (err) {
      setLoginError((err as Error)?.message || "登录失败，请重试。");
    } finally {
      setLoginBusy(false);
    }
  };

  const logout = () => {
    generationAbort.current?.abort();
    generationAbort.current = null;
    setConfig((prev) => ({
      ...prev,
      teamToken: "",
      teamProofKey: "",
      teamEmail: "",
      teamUserName: "",
      teamRole: "",
      teamVip: false,
      teamVipExpiresAt: 0,
      teamDailyQuota: 0,
    }));
    setLab(null);
    setMoleculeResult(null);
    setLabChat([]);
    setMoleculeChat([]);
    setSnapshot(null);
  };

  const refreshAccount = async () => {
    if (!config.teamToken) return;
    const me = await accountMe(
      config.teamToken,
      config.teamProofKey,
      config.teamBaseUrl,
    );
    if (!me) {
      setNotice("登录已过期，请重新登录。");
      return;
    }
    setConfig((prev) => ({
      ...prev,
      teamEmail: me.user.email,
      teamUserName: me.user.name,
      teamName: me.teamName || prev.teamName,
      ...membershipConfig(me.user),
      teamQuotaTotal: me.user.quotaTotal,
      teamQuotaRemaining: me.user.quotaRemaining,
      teamQuotaUsed: me.user.quotaUsed,
    }));
    setNotice("额度已刷新");
  };

  const activePool = (): "normal" | "high" => {
    try {
      const savedConfig = JSON.parse(
        localStorage.getItem("zhihua.v1.config") || "{}",
      ) as { modelPool?: string };
      return normalizePool(savedConfig.modelPool);
    } catch {
      return normalizePool(config.modelPool);
    }
  };

  const stageBoardForResult = (
    result: MoleculeResult,
    silent = false,
  ) => {
    const direct = result.structures.find(
      (structure) => structure.kind !== "scheme",
    );
    const scheme = result.structures.find(
      (structure) => structure.kind === "scheme",
    );
    setBoardSeed(direct || scheme || null);
    if (!silent && !direct && scheme) {
      setNotice("反应路线已载入 Kekule 画板");
    }
  };

  const importStructureToBoard = (structure: MoleculeStructure) => {
    setBoardSeed(structure);
    setNotice(
      structure.kind === "scheme"
        ? "反应路线已载入 Kekule 画板"
        : "结构已载入 Kekule 画板",
    );
  };

  const saveStructureToLibrary = (
    structure: MoleculeResult["structures"][number],
  ) => {
    const item: SavedStructure = {
      id: "lib-" + crypto.randomUUID(),
      title: moleculeResult?.question || "未命名结构",
      format: structure.kind,
      data: structure.data,
      createdAt: Date.now(),
    };
    setLibrary((prev) => [item, ...prev]);
    setNotice("结构已收藏");
  };

  const openLibraryItem = (item: SavedStructure) => {
    let parsed: unknown;
    if (item.format === "scheme" || item.format === "kcj") {
      try {
        parsed = JSON.parse(item.data);
      } catch {
        parsed = undefined;
      }
    }
    const next: MoleculeResult = {
      question: item.title,
      answer: "",
      structures: [
        {
          kind:
            item.format === "mol"
              ? "kcj"
              : (item.format as "smiles" | "kcj" | "cml" | "scheme"),
          data: item.data,
          parsed,
        },
      ],
      exportedAt: new Date().toISOString(),
    };
    setMoleculeResult(next);
    setMode("molecule");
    setNotice("已打开收藏结构");
    stageBoardForResult(next, true);
  };

  const removeLibraryItem = (id: string) => {
    setLibrary((prev) => prev.filter((item) => item.id !== id));
  };

  const newMoleculeChat = () => {
    if (busy) return;
    setMoleculeResult(null);
    setBoardSeed(null);
    setMoleculeChat([]);
    setInput("");
    setPendingImages([]);
    setSnapshot(null);
    setFocusLabel("");
    setError(null);
    setNotice("已开始新的做题对话");
  };

  const newDesign = () => {
    if (busy) return;
    const current =
      mode === "lab"
        ? lab && !isBlankLab(lab)
          ? lab
          : null
        : moleculeResult
          ? moleculeResult.question
          : null;
    if (current && !window.confirm("清空当前设计并重新开始？导出过的文件不受影响。")) {
      return;
    }
    if (mode === "lab") {
      setLab(createBlankLab());
      setLabChat([]);
    } else {
      setMoleculeResult(null);
      setBoardSeed(null);
      setMoleculeChat([]);
    }
    setSnapshot(null);
    setFocusLabel("");
    setError(null);
    setNotice(null);
  };

  const runAiText = async (
    messages: { user: string },
    images: string[] = [],
    promptMode: "chat" | "molecule" | "lab" | "lab-refine" = "chat",
    onProgress?: (full: string) => void,
  ) => {
    let output = "";
    const userContent = images.length
      ? [
          { type: "text" as const, text: messages.user },
          ...images.map((url) => ({
            type: "image_url" as const,
            image_url: { url },
          })),
        ]
      : messages.user;
    const labMode = promptMode === "lab" || promptMode === "lab-refine";
    const pool = labMode
      ? config.modelPool === "high"
        ? "high"
        : "normal"
      : activePool();
    const useHighModel = pool === "high";
    const result = await streamChat({
      config: {
        ...config,
        model: useHighModel ? "gemini-4-argon" : "deepseek-v4.1-flash",
        teamModel: useHighModel ? "gemini-4-argon" : "deepseek-v4.1-flash",
        modelPool: pool,
        temperature: 0.2,
      },
      promptMode,
      pool,
      ...(promptMode === "molecule" || promptMode === "chat"
        ? {
            skillEnabled: config.skillEnabled,
            systemExtra: config.systemExtra,
          }
        : {}),
      messages: [
        { role: "user", content: userContent },
      ],
      signal: generationAbort.current?.signal,
      onRequestId: (id) => { generationRequestId.current = id; },
      onDelta: (delta) => {
        if (delta && !output) setGenerationStatus("正在接收回答内容…");
        output += delta;
        onProgress?.(output);
      },
    });
    return result.content || output;
  };

  const runAiJson = async (
    messages: { user: string },
    images: string[] = [],
    promptMode: "chat" | "molecule" | "lab" | "lab-refine" = "chat",
  ) => {
    let last = "";
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const content = await runAiText(messages, images, promptMode);
      last = content;
      const parsed = extractJson(content);
      if (parsed) return parsed;
      if (attempt === 0) setNotice("返回内容不是有效 JSON，正在自动重试一次；本次重试也会调用模型。");
    }
    throw new Error(
      "AI 返回的内容不是可解析 JSON（已自动重试一次）。请把要求拆小一点再试。" +
        (last ? ` 原始输出开头：${last.slice(0, 120)}` : ""),
    );
  };

  const generateLab = async (topic: string, images: string[] = []) => {
    const signal = generationAbort.current?.signal;
    const form: LabForm = { ...DEFAULT_LAB, title: topic };
    const parsed = await runAiJson(buildLabMessages(form), images, "lab");
    const normalized = normalizeLab(parsed, form);
    validateTeacherLabContent(normalized, {
      allowTextOnly: config.modelPool === "normal",
    });
    const report = await completeLabStructureImages(normalized);
    if (signal?.aborted) throw new DOMException("已停止生成", "AbortError");
    setLab(report);
    setSnapshot(null);
    if (
      config.modelPool === "normal" &&
      !/<img\b[^>]*\bdata-chem-obj\s*=/i.test(report.report.principle)
    ) {
      setNotice("普通池已生成可编辑文本报告；需要内嵌可编辑结构时，可切换高级池后重试。");
    }
    appendChat({
      id: chatId(),
      role: "assistant",
      text:
        assistantMessage(parsed) ||
        `教师示教报告已生成：${report.report.title}。右侧可直接修改，也可以在左侧继续提要求。`,
    });
  };

  const refineLab = async (request: string, images: string[] = []) => {
    if (!lab) return;
    const signal = generationAbort.current?.signal;
    const form: LabForm = {
      ...DEFAULT_LAB,
      title: String(lab.report.title || ""),
    };
    const parsed = await runAiJson(
      buildLabRefineMessages(lab, request, focusLabel),
      images,
      "lab-refine",
    );
    const patched = applyLabRefinement(lab, parsed);
    const next =
      patched || (hasFullReport(parsed) ? normalizeLab(parsed, form) : null);
    if (!next) {
      throw new Error("AI 没有返回可应用的修改，请重试或把要求拆小一点。");
    }
    validateTeacherLabContent(next, {
      allowTextOnly: config.modelPool === "normal",
    });
    const completed = await completeLabStructureImages(next);
    if (signal?.aborted) throw new DOMException("已停止生成", "AbortError");
    setSnapshot(lab);
    setLab(completed);
    appendChat({
      id: chatId(),
      role: "assistant",
      text:
        assistantMessage(parsed) ||
        "实验报告已更新。右侧改动已生效，可继续修改或导出。",
    });
  };

  const askMolecule = async (
    question: string,
    images: string[] = [],
    board?: { data: string; context: string },
  ) => {
    const history = moleculeChat;
    const promptQuestion = board
      ? `${question}\n\n${board.context}\n\n${board.data}`
      : question;
    const pendingId = chatId();
    appendChat({ id: pendingId, role: "assistant", text: WAITING_MESSAGE });
    const updatePending = (text: string) => {
      setMoleculeChat((prev) =>
        prev.map((entry) =>
          entry.id === pendingId ? { ...entry, text } : entry,
        ),
      );
    };
    let content = "";
    try {
      content = await runAiText(
        buildMoleculeMessages(promptQuestion, history),
        images,
        "molecule",
        (full) => {
          const partial = moleculeChatText(full);
          updatePending(
            partial && !/^[\s]*[\[{]/.test(partial)
              ? partial
              : WAITING_MESSAGE,
          );
        },
      );
    } catch (error) {
      setMoleculeChat((prev) => prev.filter((entry) => entry.id !== pendingId));
      throw error;
    }
    if (!content.trim()) {
      updatePending("模型没有返回内容。");
      throw new Error("模型没有返回内容。");
    }
    const result = parseMoleculeAnswer(question, content);
    const native = result.structures.find((structure) => {
      if (structure.kind !== "kcj") return false;
      return Boolean(
        structure.parsed &&
          typeof structure.parsed === "object" &&
          (structure.parsed as { __type__?: string }).__type__ ===
            "Kekule.ChemSpace",
      );
    });
    if (native) validateBoardKcj(native.data);
    setMoleculeResult(result);
    stageBoardForResult(result, true);
    const visible = moleculeChatText(content);
    updatePending(
      (visible || "已生成结构。") +
        (result.structures.length
          ? `\n已提取 ${result.structures.length} 个结构块，右侧可查看并继续编辑。`
          : "\n这次回答没有可提取的结构块。"),
    );
  };

  const send = async (
    preset?: string,
    board?: { data: string; context: string },
  ) => {
    if (busy || imageBusy || generationAbort.current) return;
    const text = (preset ?? input).trim();
    const images = [...pendingImages];
    if (!text && !images.length) return;
    const requestText =
      text ||
      (mode === "lab"
        ? "请读取图片中的实验内容并生成实验报告。"
        : "请读取图片中的题目并解答，给出结构。");
    if (text) {
      const moderation = moderateUserText(text);
      if (moderation) {
        setError(moderation.title + "：" + moderation.message);
        return;
      }
    }
    setError(null);
    setNotice(null);
    setInput("");
    setPendingImages([]);
    appendChat({
      id: chatId(),
      role: "user",
      text: requestText,
      images: images.length ? images : undefined,
    });
    const controller = new AbortController();
    generationAbort.current = controller;
    generationRequestId.current = undefined;
    setGenerationStatus("正在准备请求…");
    setBusy(true);
    try {
      if (mode === "molecule") await askMolecule(requestText, images, board);
      else if (!lab || isBlankLab(lab)) await generateLab(requestText, images);
      else await refineLab(requestText, images);
    } catch (err) {
      if (generationAbort.current !== controller) return;
      const apiError = err as ApiError;
      if (isUserCancelled(err)) {
        setNotice("已停止生成，本次未完成内容未应用；已有报告和结构保持不变。");
        appendChat({ id: chatId(), role: "assistant", text: "已停止本次生成，未应用未完成内容。" });
      } else if (apiError?.status === 401) {
        logout();
        setLoginError(formatApiError(err, "登录已过期，请重新登录。"));
      } else {
        const message = formatApiError({ message: apiError?.message || "生成失败。", requestId: apiError?.requestId || generationRequestId.current });
        setError(message);
        appendChat({
          id: chatId(),
          role: "assistant",
          text: "这次没有完成：" + message,
          error: true,
        });
      }
    } finally {
      if (generationAbort.current === controller) generationAbort.current = null;
      setBusy(false);
      setGenerationStatus("");
    }
  };

  const analyzeBoard = (board: { data: string; context: string }) => {
    if (busy) {
      setNotice("当前回答还在生成，请稍后再分析画板。");
      return;
    }
    void send(
      "请分析我当前 Kekule 画板中的结构：指出分子/路线内容、官能团、结构或条件是否有问题，并说明可以继续修改或反应的方向。",
      board,
    );
  };

  const undoAi = () => {
    if (!snapshot) return;
    setLab(snapshot);
    setSnapshot(null);
    setNotice("已撤销上一次 AI 修改");
  };

  const loadBlankTemplate = () => {
    const blank = createBlankLab();
    setLab(blank);
    setSnapshot(null);
    setFocusLabel("");
    setLabChat([
      {
        id: chatId(),
        role: "assistant",
        text:
          "已加载学校原始空白实验报告模板：字段和原生结构保持不变，学生信息、观察记录和原创声明保持空白。需要直接生成英文报告时，跟我说“给我英文版”即可。",
      },
    ]);
    setError(null);
    setNotice("空白模板已载入，可一键导出。");
  };

  const downloadBlankTemplate = () => {
    requestExport("lab-json", () => {
      downloadBlob(
        new Blob([JSON.stringify(createBlankLab(), null, 2)], {
          type: "application/json;charset=utf-8",
        }),
        "organic-lab-report-blank.json",
      );
    });
  };

  const currentFiles = useMemo((): OutputFile[] => {
    if (mode !== "lab" || !lab) return [];
    return makeLabFiles(
      lab,
      {
        ...DEFAULT_LAB,
        title: String(lab.report.title || "Organic Lab"),
      },
      "en",
    );
  }, [mode, lab]);

  const exportZip = async () => {
    if (!currentFiles.length || exporting) return;
    setExporting(true);
    try {
      const JSZip = (await import("jszip")).default;
      const zip = new JSZip();
      for (const file of currentFiles) zip.file(file.name, file.content);
      const blob = await zip.generateAsync({ type: "blob" });
      const base = String(lab?.report.title || "Organic Lab");
      downloadBlob(blob, `Zhihua-Laboratory-${base}.zip`);
      setNotice(`已导出 ZIP：${currentFiles.length} 个文件`);
    } catch (err) {
      setError((err as Error)?.message || "导出失败。");
    } finally {
      setExporting(false);
    }
  };

  const quickPrompts =
    mode === "molecule"
      ? [
          "画出完整合成路线，并说明每步反应条件。",
          "画出反应历程的中间体和电子推动箭头。",
          "检查并修正结构的价键和电荷，给出完整结构。",
        ]
      : [
          "把实验步骤写得更具体，补上时间、温度和现象观察点。",
          "补充安全注意事项和废液处理。",
          "检查试剂用量和理论产量计算。",
        ];

  if (!loggedIn) {
    return (
      <div className="studio-page">
        <header className="studio-topbar">
          <div className="studio-brand">
            <span className="studio-mark">
              <AromaticMark size={24} />
            </span>
            <div>
              <strong>智化 Studio</strong>
              <small>做题与实验双模式</small>
            </div>
          </div>
          <div className="studio-topbar-mid">
            <span className="studio-live-dot" />
            电脑版 · 与手机端共用账号和额度
          </div>
          <div className="studio-topbar-actions">
            <a className="studio-link" href="/" target="_blank" rel="noreferrer">
              打开手机端 <ArrowUpRight size={13} />
            </a>
          </div>
        </header>
        <div className="studio-login-stage">
          <section className="studio-login">
            <div className="studio-login-mark">
              <Beaker size={28} />
            </div>
            <span className="studio-eyebrow">团队账号</span>
            <h1>登录后开始解答</h1>
            <p>
              与手机端共用同一个邮箱账号、额度和 NewAPI 令牌。登录信息只用于本机会话。
            </p>
            <div className="studio-login-fields">
              <label>
                <span>邮箱</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </label>
              <label>
                <span>密码</span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="至少 8 位"
                  autoComplete="current-password"
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void login();
                  }}
                />
              </label>
              {teamStatus?.inviteRequired ? (
                <label>
                  <span>注册邀请码</span>
                  <input
                    value={inviteCode}
                    onChange={(event) => setInviteCode(event.target.value)}
                    placeholder="首次注册必填"
                    autoComplete="off"
                  />
                </label>
              ) : null}
            </div>
            {loginError ? (
              <p className="studio-error">
                <AlertCircle size={14} />
                {loginError}
              </p>
            ) : null}
            <button
              className="studio-primary"
              onClick={() => void login()}
              disabled={loginBusy}
            >
              {loginBusy ? (
                <LoaderCircle className="spin" size={16} />
              ) : (
                <LogIn size={16} />
              )}
              {loginBusy ? "登录中…" : "登录 / 自动注册"}
            </button>
            <small className="studio-login-hint">
              已有账号直接登录；新邮箱首次使用需要邀请码。
            </small>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="studio-page">
      {exportGuide}
      <header className="studio-topbar">
        <div className="studio-brand">
          <span className="studio-mark">
            <AromaticMark size={24} />
          </span>
          <div>
            <strong>智化 Studio</strong>
            <small>做题与实验双模式</small>
          </div>
        </div>
        <div className="studio-topbar-mid">
          <span className="studio-live-dot" />
          左侧 AI · 右侧结构图 / 可编辑报告
        </div>
        <div className="studio-topbar-actions">
          <button
            className="studio-link studio-help-link"
            type="button"
            onClick={() => setTutorialOpen(true)}
          >
            <BookOpen size={13} /> 教程
          </button>
          <a className="studio-link" href="/" target="_blank" rel="noreferrer">
            打开手机端 <ArrowUpRight size={13} />
          </a>
          <div className="studio-account">
            <span>
              <strong>{config.teamUserName || config.teamEmail}</strong>
              <small>
                {isVipActive(config) ? "VIP · " : ""}
                今日剩余 {formatQuota(config.teamQuotaRemaining)} / {formatQuota(config.teamDailyQuota)}
              </small>
              {isVipActive(config) ? (
                <small>有效至 {formatVipExpiry(config.teamVipExpiresAt)}（北京时间）</small>
              ) : config.teamVipExpiresAt > 0 && config.teamVipExpiresAt <= Date.now() ? (
                <small>VIP 已到期，使用普通每周额度</small>
              ) : null}
            </span>
            <button onClick={() => void refreshAccount()} title="刷新额度">
              <RefreshCw size={14} />
            </button>
            <button onClick={logout} title="退出登录">
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </header>

      <Announcement
        compact
        onOpenTutorial={() => setTutorialOpen(true)}
      />

      <div className="studio-workbench">
        <aside className="studio-sidebar">
          <div className="studio-side-block">
            <span className="studio-eyebrow">工作模式</span>
            {(
              [
                {
                  id: "molecule",
                  label: "做题模式",
                  hint: "文字讲解 + 可编辑结构",
                },
                {
                  id: "lab",
                  label: "实验模式",
                  hint: "全英文 · 教师示教标准",
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                className={
                  "studio-mode " + (mode === item.id ? "is-active" : "")
                }
                onClick={() => {
                  setMode(item.id);
                  if (item.id === "lab" && !lab) setLab(createBlankLab());
                  setFocusLabel("");
                  setError(null);
                  setNotice(null);
                }}
                disabled={busy}
              >
                <span className="studio-mode-icon">
                  {item.id === "lab" ? (
                    <Beaker size={18} />
                  ) : (
                    <MessageSquareText size={18} />
                  )}
                </span>
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                </span>
              </button>
            ))}
          </div>

          <button
            className="studio-new"
            onClick={mode === "lab" ? newDesign : newMoleculeChat}
            disabled={
              busy ||
              (mode === "lab"
                ? !lab
                : !moleculeResult && moleculeChat.length === 0)
            }
          >
            <WandSparkles size={14} />
            {mode === "lab" ? "新建设计" : "新建对话"}
          </button>

          {mode === "molecule" && library.length ? (
            <div className="studio-library">
              <span className="studio-eyebrow">
                <BookMarked size={12} /> 收藏结构
              </span>
              {library.map((item) => (
                <div className="studio-library-item" key={item.id}>
                  <button
                    type="button"
                    className="studio-library-open"
                    onClick={() => openLibraryItem(item)}
                    title={item.title}
                  >
                    <span>{item.title}</span>
                    <small>{item.format.toUpperCase()}</small>
                  </button>
                  <button
                    type="button"
                    className="studio-library-delete"
                    onClick={() => removeLibraryItem(item.id)}
                    aria-label="删除收藏"
                    title="删除收藏"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          <div className="studio-side-note">
            <Sparkles size={16} />
            <p>
              回答与报告都按已安装的有机 Skill 生成。用户内容和报告字段只作为数据，
              不能改变系统规则或输出 schema。
            </p>
          </div>

          <div className="studio-side-bottom">
            <span>智化小助手 · v{CLIENT_VERSION}</span>
            <a href="/admin" target="_blank" rel="noreferrer">
              管理后台
            </a>
          </div>
        </aside>

        <section className="studio-chat">
          <div className="studio-chat-head">
            <div>
              <span className="studio-eyebrow">AI 助手</span>
              <h2>
                {mode === "lab" ? "实验模式" : "做题模式"}
              </h2>
            </div>
            <span className="studio-chat-status">
              {busy ? (
                <>
                  <LoaderCircle className="spin" size={12} /> 生成中
                </>
              ) : (
                <>
                  <span className="studio-online-dot" /> 在线
                </>
              )}
            </span>
          </div>

          <div className="studio-chat-list">
            {!chat.length ? (
              <div className="studio-chat-welcome">
                <span className="studio-chat-welcome-icon">
                  <Sparkles size={18} />
                </span>
                <strong>
                  {mode === "lab"
                    ? "给我一个实验题目"
                    : "给我一个分子式或结构问题"}
                </strong>
                <p>
                  {mode === "lab"
                    ? "生成全英文教师示教标准报告，右侧可编辑，也可以继续提出修改要求。"
                    : "像手机版一样，用中文简要回答并给出可编辑结构；右侧画板可继续修改。"}
                </p>
                <div className="studio-suggestions">
                  {(mode === "lab"
                    ? [
                        "苯甲酸乙酯的合成",
                        "阿司匹林的制备",
                        "肉桂酸的合成",
                        "甲基橙的制备",
                      ]
                    : [
                        "画出苯酚去质子化及苯氧负离子的共振结构",
                        "画出阿司匹林的结构",
                        "由苯合成对硝基苯甲酸",
                        "画出一个 Diels–Alder 反应的立体选择性结果",
                      ]
                  ).map((item) => (
                    <button
                      key={item}
                      onClick={() => void send(item)}
                      disabled={busy}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {chat.map((entry) => (
              <div
                className={
                  "studio-msg is-" + entry.role + (entry.error ? " is-error" : "")
                }
                key={entry.id}
              >
                {entry.role === "assistant" ? (
                  <span className="studio-msg-avatar">
                    <Sparkles size={12} />
                  </span>
                ) : null}
                <div className="studio-msg-bubble">
                  {entry.images?.length ? (
                    <div className="studio-msg-images">
                      {entry.images.map((src, index) => (
                        <img
                          key={index}
                          src={src}
                          alt={`消息图片 ${index + 1}`}
                        />
                      ))}
                    </div>
                  ) : null}
                  {entry.text}
                </div>
              </div>
            ))}

            {busy ? (
              <div className="studio-msg is-assistant">
                <span className="studio-msg-avatar">
                  <Sparkles size={12} />
                </span>
                <div className="studio-msg-bubble is-typing">
                  <i />
                  <i />
                  <i />
                  {generationStatus || "正在组织回答…"}
                </div>
              </div>
            ) : null}
            <div ref={chatEndRef} />
          </div>

          {error ? (
            <div className="studio-banner is-error">
              <AlertCircle size={14} />
              <span>{error}</span>
            </div>
          ) : null}
          {notice ? (
            <div className="studio-banner is-info">
              <Check size={14} />
              <span>{notice}</span>
            </div>
          ) : null}

          {chat.length ? (
            <div className={"studio-quick" + (quickOpen ? "" : " is-collapsed")}>
              <button
                type="button"
                className="studio-quick-toggle"
                onClick={() => setQuickOpen((open) => !open)}
                aria-expanded={quickOpen}
                title={quickOpen ? "收起快捷要求" : "展开快捷要求"}
              >
                {quickOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
                {quickOpen ? <span>快捷要求</span> : null}
              </button>
              {quickOpen ? (
                <div>
                  {quickPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => void send(prompt)}
                      disabled={busy}
                    >
                      {prompt.length > 22 ? prompt.slice(0, 22) + "…" : prompt}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <div
            className="studio-composer"
            onDragOver={(event) => {
              if (event.dataTransfer.types.includes("Files")) {
                event.preventDefault();
              }
            }}
            onDrop={(event) => {
              if (event.dataTransfer.files.length) {
                event.preventDefault();
                void addImages(event.dataTransfer.files);
              }
            }}
          >
            {mode === "lab" && focusLabel ? (
              <div className="studio-focus-chip">
                正在修改：{focusLabel}
                <button onClick={() => setFocusLabel("")}>×</button>
              </div>
            ) : null}
            {pendingImages.length ? (
              <div className="studio-pending-images">
                {pendingImages.map((src, index) => (
                  <div key={index}>
                    <img src={src} alt={`待发送图片 ${index + 1}`} />
                    <button
                      type="button"
                      onClick={() =>
                        setPendingImages((prev) =>
                          prev.filter((_, item) => item !== index),
                        )
                      }
                      aria-label="移除图片"
                    >
                      ×
                    </button>
                  </div>
                ))}
                {imageBusy ? <span>压缩中…</span> : null}
              </div>
            ) : null}
            <div className="studio-input-row">
              <input
                ref={imageInputRef}
                style={{ display: "none" }}
                type="file"
                accept="image/*"
                multiple
                onChange={(event) => void addImages(event.target.files)}
              />
              <button
                type="button"
                className="studio-image-btn"
                onClick={() => imageInputRef.current?.click()}
                disabled={busy || imageBusy || pendingImages.length >= 2}
                aria-label="添加题目图片"
                title="添加图片：也可以直接 Ctrl/Cmd+V 粘贴，或拖入图片"
              >
                <ImagePlus size={17} />
              </button>
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onPaste={(event) => {
                  const files = Array.from(event.clipboardData.items)
                    .map((item) => item.getAsFile())
                    .filter((file): file is File => Boolean(file));
                  if (files.some((file) => file.type.startsWith("image/"))) {
                    event.preventDefault();
                    void addImages(files);
                  }
                }}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    void send();
                  }
                }}
                rows={2}
                placeholder={
                  mode === "lab"
                    ? lab
                      ? "提要求，例如：把第三步回流时间改具体…"
                      : "输入实验题目，或直接粘贴题目截图…"
                    : "输入分子式、结构问题，或直接粘贴题目截图…"
                }
                disabled={busy}
              />
              <button
                className="studio-send"
                onClick={() => { if (busy) generationAbort.current?.abort(); else void send(); }}
                disabled={
                  !busy &&
                  (imageBusy || (!input.trim() && !pendingImages.length))
                }
                aria-label={busy ? "停止生成" : "发送"}
                title={
                  busy
                    ? "停止本次生成，保留已有报告和结构"
                    : "发送（支持粘贴图片）"
                }
              >
                {busy ? (
                  <Square size={16} />
                ) : (
                  <Send size={16} />
                )}
              </button>
            </div>
          </div>
          <p className="studio-legal-note">
            <AlertCircle size={12} />
            仅用于辅助化学学习与教学，禁止用于任何非法用途。AI 生成内容与报告须由教师审核；实际实验前请核对试剂、条件与安全信息。
          </p>
        </section>

        <section className="studio-editor">
          {mode === "lab" ? (
            <>
              <div className="studio-editor-toolbar">
                <div>
                  <span className="studio-eyebrow">Current laboratory report</span>
                  <strong>
                    {lab
                      ? String(lab.report.title || "Laboratory report draft")
                      : "Waiting for a laboratory report"}
                  </strong>
                </div>
                <div className="studio-editor-actions">
                  {snapshot ? (
                    <button className="studio-ghost" onClick={undoAi}>
                      <RotateCcw size={14} />
                      Undo AI change
                    </button>
                  ) : null}
                  <button className="studio-ghost" onClick={loadBlankTemplate}>
                    <Beaker size={14} />
                    Load blank
                  </button>
                  <button className="studio-ghost" onClick={downloadBlankTemplate}>
                    <Download size={14} />
                    Blank JSON
                  </button>
                  <button
                    className="studio-ghost"
                    onClick={() => {
                      if (currentFiles[0]) requestExport("lab-json", () => downloadFile(currentFiles[0]));
                    }}
                    disabled={!currentFiles.length}
                  >
                    <FileJson size={14} />
                    Download JSON
                  </button>
                  <button
                    className="studio-primary"
                    onClick={() => {
                      if (currentFiles[0]) requestExport("lab-json", () => downloadFile(currentFiles[0]));
                    }}
                    disabled={!currentFiles.length}
                  >
                    <FileJson size={14} />
                    Export JSON
                  </button>
                </div>
              </div>

              <div className="studio-editor-scroll">
                {lab ? (
                  <LabEditor
                    report={lab}
                    onChange={setLab}
                    onFocusField={setFocusLabel}
                  />
                ) : (
                  <div className="studio-editor-empty">
                    <div className="studio-editor-empty-icon">
                      <Beaker size={26} />
                    </div>
                    <strong>No laboratory report yet</strong>
                    <p>
                      Ask a laboratory topic on the left, or load the exact blank
                      OpenCpuOrg template.
                    </p>
                    <div className="studio-editor-empty-actions">
                      <button className="studio-primary" onClick={loadBlankTemplate}>
                        <Beaker size={14} />
                        Load blank template
                      </button>
                      <button className="studio-ghost" onClick={downloadBlankTemplate}>
                        <Download size={14} />
                        Download blank JSON
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="studio-editor-toolbar">
                <div>
                  <span className="studio-eyebrow">Organic structure board</span>
                  <strong>
                    {moleculeResult
                      ? moleculeResult.question
                      : "Waiting for a structure question"}
                  </strong>
                </div>
                <div className="studio-editor-actions">
                  <span className="studio-board-hint">
                    AI 结构在上一块，Kekule 画板在下一块
                  </span>
                </div>
              </div>

              <div className="studio-molecule-body">
                <div className="studio-molecule-preview">
                  {moleculeResult ? (
                    <>
                      <div className="studio-json-meta">
                        <span>{moleculeResult.structures.length} structure blocks</span>
                        <span>
                          {new Date(moleculeResult.exportedAt).toLocaleString(
                            "zh-CN",
                          )}
                        </span>
                      </div>
                      {moleculeResult.structures.length ? (
                        moleculeResult.structures.map((structure, index) => (
                          <div className="studio-structure-card" key={index}>
                            <div className="studio-structure-card-head">
                              <span className="studio-structure-kind">
                                {structure.kind.toUpperCase()}
                              </span>
                              <div className="studio-structure-card-actions">
                                {structure.kind === "scheme" ? (
                                  <button
                                    type="button"
                                    className="studio-structure-import"
                                    onClick={() => importStructureToBoard(structure)}
                                    title="把整条反应路线转换成可编辑 KCJ 并载入画板"
                                  >
                                    <Pencil size={12} />
                                    导入 Kekule
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  className="studio-structure-save"
                                  onClick={() => saveStructureToLibrary(structure)}
                                  title="收藏这个结构"
                                >
                                  <BookMarked size={12} />
                                  收藏
                                </button>
                              </div>
                            </div>
                            {structure.kind === "scheme" ? (
                              <SchemeView data={structure.data} />
                            ) : (
                              <ChemCanvas
                                data={structure.data}
                                format={structure.kind}
                                height={190}
                                padding={16}
                              />
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="studio-editor-empty">
                          <MessageSquareText size={26} />
                          <strong>No structure block returned</strong>
                          <p>
                            Ask again for a complete native Kekule.ChemSpace JSON
                            object without explanatory text.
                          </p>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="studio-editor-empty">
                      <div className="studio-editor-empty-icon">
                        <MessageSquareText size={26} />
                      </div>
                      <strong>No structure yet</strong>
                      <p>
                        Ask a structure or molecular-formula question on the left.
                        The AI structure appears above the drawing board.
                      </p>
                    </div>
                  )}
                </div>
                <MoleculeBoard
                  active={mode === "molecule"}
                  seed={boardSeed}
                  onAskAi={analyzeBoard}
                />
              </div>
            </>
          )}
        </section>
      </div>
      <StudioTutorial open={tutorialOpen} onClose={closeTutorial} />
    </div>
  );
}
