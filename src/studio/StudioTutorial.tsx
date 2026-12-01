import { ArrowRight, BookOpen, ClipboardPaste, FileText, ImagePlus, X } from "lucide-react";

const STEPS = [
  {
    icon: BookOpen,
    title: "两个工作区",
    body: "分子式解答用于结构、机理和合成路线；实验报告用于生成英文 OpenCpuOrg 报告并直接编辑右侧文档。",
  },
  {
    icon: ClipboardPaste,
    title: "粘贴题目图片",
    body: "在左侧输入框直接 Ctrl/Cmd+V 粘贴截图，或把图片拖进输入区；也可以点图片按钮选择文件。最多 2 张。",
  },
  {
    icon: FileText,
    title: "修改报告",
    body: "右侧字段可以直接编辑；在左侧用自然语言提要求，例如“把第三步改具体”“补充安全注意事项”。",
  },
  {
    icon: ImagePlus,
    title: "导出与更新",
    body: "报告可导出 JSON / Markdown / HTML / ZIP；电脑版也支持 Gemini 4 和图片识题。公告和本教程可随时从右上角重新打开。",
  },
];

export function StudioTutorial({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="studio-tour-layer" role="dialog" aria-modal="true" aria-label="电脑版教程">
      <button className="studio-tour-backdrop" aria-label="关闭教程" onClick={onClose} />
      <section className="studio-tour-card">
        <header>
          <span className="studio-tour-mark">
            <BookOpen size={18} />
          </span>
          <div>
            <small>QUICK START</small>
            <h2>电脑版使用教程</h2>
          </div>
          <button className="studio-tour-close" onClick={onClose} aria-label="关闭教程">
            <X size={16} />
          </button>
        </header>
        <div className="studio-tour-steps">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <article key={step.title}>
                <span className="studio-tour-number">{String(index + 1).padStart(2, "0")}</span>
                <Icon size={17} />
                <div>
                  <strong>{step.title}</strong>
                  <p>{step.body}</p>
                </div>
              </article>
            );
          })}
        </div>
        <footer>
          <span>完整字段说明见报告页右上角“下载空白模板”。</span>
          <button className="studio-primary" onClick={onClose}>
            开始使用
            <ArrowRight size={14} />
          </button>
        </footer>
      </section>
    </div>
  );
}
