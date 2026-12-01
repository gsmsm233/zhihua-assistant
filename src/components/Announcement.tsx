import { useEffect, useState } from "react";
import { BookOpen, Megaphone, X } from "lucide-react";

const ANNOUNCEMENT_KEY = "zhihua.announcement.v3";

export const ANNOUNCEMENT_TEXT =
  "5.0 更新：新增个人 API 模式，可填写自己的 Base URL 和 API Key；团队账号保持不变。Claude Haiku 5.5、Muse Spark 1.3 可选择使用完整高级提示词。";

export function Announcement({
  onOpenTutorial,
  compact = false,
}: {
  onOpenTutorial?: () => void;
  compact?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(localStorage.getItem(ANNOUNCEMENT_KEY) !== "dismissed");
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    try {
      localStorage.setItem(ANNOUNCEMENT_KEY, "dismissed");
    } catch {
      // Ignore storage failures.
    }
    setVisible(false);
  };

  return (
    <div
      className={`announcement-bar${compact ? " is-compact" : ""}`}
      role="status"
    >
      <span className="announcement-icon" aria-hidden="true">
        <Megaphone size={15} />
      </span>
      <p>
        <strong>公告</strong>
        <span>{ANNOUNCEMENT_TEXT}</span>
      </p>
      {onOpenTutorial ? (
        <button
          type="button"
          className="announcement-action"
          onClick={onOpenTutorial}
        >
          <BookOpen size={13} />
          教程
        </button>
      ) : null}
      <button
        type="button"
        className="announcement-close"
        onClick={dismiss}
        aria-label="关闭公告"
      >
        <X size={14} />
      </button>
    </div>
  );
}
