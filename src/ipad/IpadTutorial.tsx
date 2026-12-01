import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, BookOpen, X } from "lucide-react";

const STEPS = [
  {
    label: "对话",
    title: "先在左侧提问",
    body: "在左侧输入题目，或者点相机/相册加入题目截图。AI 的回答、结构卡片和附件都留在左侧。",
  },
  {
    label: "画板",
    title: "右侧是常驻 Kekule",
    body: "AI 生成的结构会自动进入右侧画板；也可以直接在右侧绘制、导入 KCJ/SMILES，或从反应库打开收藏结构。",
  },
  {
    label: "联动",
    title: "画板和 AI 可以互相读取",
    body: "修改画板后点「问 AI」，会把当前完整 KCJ 作为上下文发送；左侧结构卡片也可以直接打开到画板。",
  },
  {
    label: "更多",
    title: "功能库和手机版",
    body: "顶部「功能库」放反应库、账号设置和教程；右上角「手机版」可切回竖屏界面。",
  },
];

export function IpadTutorial({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  if (!open) return null;

  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  return (
    <div className="ipad-tour" role="dialog" aria-modal="true" aria-label="iPad 使用教程">
      <div className="ipad-tour-card">
        <button
          className="ipad-tour-close"
          onClick={onClose}
          aria-label="关闭教程"
          title="关闭教程"
        >
          <X size={17} />
        </button>

        <div className="ipad-tour-icon">
          <BookOpen size={22} />
        </div>
        <span className="ipad-tour-step">
          {String(index + 1).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}
          <em>{step.label}</em>
        </span>
        <h2>{step.title}</h2>
        <p>{step.body}</p>

        <div className="ipad-tour-dots" aria-hidden="true">
          {STEPS.map((item, itemIndex) => (
            <span
              key={item.label}
              className={itemIndex === index ? "is-active" : ""}
            />
          ))}
        </div>

        <div className="ipad-tour-actions">
          <button
            className="ipad-tour-ghost"
            onClick={() => setIndex((value) => Math.max(0, value - 1))}
            disabled={index === 0}
          >
            <ArrowLeft size={14} />
            上一步
          </button>
          {last ? (
            <button className="ipad-tour-primary" onClick={onClose}>
              开始使用
              <ArrowRight size={14} />
            </button>
          ) : (
            <button
              className="ipad-tour-primary"
              onClick={() => setIndex((value) => Math.min(STEPS.length - 1, value + 1))}
            >
              下一步
              <ArrowRight size={14} />
            </button>
          )}
        </div>

        <button className="ipad-tour-skip" onClick={onClose}>
          跳过教程
        </button>
      </div>
    </div>
  );
}
