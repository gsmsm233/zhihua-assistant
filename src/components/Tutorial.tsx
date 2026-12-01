import { useEffect, useRef, useState } from "react";
import { ArrowRight, Compass, X } from "lucide-react";
import type { Tab } from "./BottomNav";

interface TourStep {
  tab: Tab;
  target: string;
  fallback?: string;
  title: string;
  body: string;
}

const STEPS: TourStep[] = [
  {
    tab: "chat",
    target: ".team-login, .composer",
    fallback: ".app-head",
    title: "先登录，或者直接问",
    body: "邮箱 + 密码继续；登录后输入问题，或点左边相机拍照/选图。电脑版还支持直接粘贴截图。",
  },
  {
    tab: "chat",
    target: ".structure-card button[aria-label='在画板中打开']",
    fallback: ".empty-state",
    title: "结构可以直接进画板",
    body: "AI 给的结构，右上角铅笔就是「去画板编辑」。没有结构时，先让 AI 画一个。",
  },
  {
    tab: "editor",
    target: ".pill-btn",
    fallback: ".editor-screen",
    title: "画板里的修改，AI 能看懂",
    body: "改完结构后点「问 AI」。分子式、SMILES 和 KCJ 会作为后台上下文发送，不会把 KCJ 代码显示在聊天里。",
  },
  {
    tab: "chat",
    target: ".model-chip",
    fallback: ".app-head",
    title: "随时可以再看",
    body: "右上角的「?」可以重新打开教程。普通使用 DeepSeek；需要更强能力时，可在设置切换「高级 · 外国大模型」，常规题由 Claude Haiku 处理，反应机理由 Gemini 处理。",
  },
];

export function Tutorial({
  open,
  onClose,
  onTab,
}: {
  open: boolean;
  onClose: () => void;
  onTab: (tab: Tab) => void;
}) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const onTabRef = useRef(onTab);
  onTabRef.current = onTab;
  const current = STEPS[step];

  useEffect(() => {
    if (!open) return;
    setStep(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    onTabRef.current(current.tab);
    let cancelled = false;
    const locate = () => {
      if (cancelled) return;
      const element =
        document.querySelector(current.target) ||
        (current.fallback ? document.querySelector(current.fallback) : null);
      if (!element) {
        setRect(null);
        return;
      }
      element.scrollIntoView({ block: "center", inline: "center" });
      window.setTimeout(() => {
        if (!cancelled) setRect(element.getBoundingClientRect());
      }, 80);
    };
    const timer = window.setTimeout(locate, 160);
    const onResize = () => setRect(null);
    window.addEventListener("resize", onResize);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [open, step, current.tab, current.target, current.fallback]);

  if (!open) return null;

  const tipOnTop =
    Boolean(rect) &&
    typeof window !== "undefined" &&
    rect!.top > window.innerHeight * 0.52;

  const finish = () => {
    onClose();
    setStep(0);
  };

  return (
    <div className="tour-layer">
      <div className="tour-backdrop" />
      {rect ? (
        <div
          className="tour-ring"
          style={{
            top: Math.max(6, rect.top - 6),
            left: Math.max(6, rect.left - 6),
            width: rect.width + 12,
            height: rect.height + 12,
          }}
        />
      ) : null}
      <div
        className={"tour-tip" + (tipOnTop ? " is-top" : "")}
        style={tipOnTop ? { top: 12, bottom: "auto" } : undefined}
      >
        <div className="tour-tip-head">
          <span className="tour-tip-icon">
            <Compass size={16} />
          </span>
          <small>
            新手教程 {step + 1}/{STEPS.length}
          </small>
          <button onClick={finish} aria-label="关闭教程">
            <X size={15} />
          </button>
        </div>
        <strong>{current.title}</strong>
        <p>{current.body}</p>
        <div className="tour-tip-foot">
          <div className="tour-dots">
            {STEPS.map((_, index) => (
              <i key={index} className={index === step ? "is-on" : ""} />
            ))}
          </div>
          <button
            className="tour-next"
            onClick={() => (step === STEPS.length - 1 ? finish() : setStep(step + 1))}
          >
            {step === STEPS.length - 1 ? "开始使用" : "下一步"}
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

export function shouldShowTutorial(): boolean {
  try {
    return localStorage.getItem("zhihua.tour.v1") !== "done";
  } catch {
    return true;
  }
}

export function markTutorialDone() {
  try {
    localStorage.setItem("zhihua.tour.v1", "done");
  } catch {
    // Ignore storage failures.
  }
}
