import {
  BookMarked,
  FlaskConical,
  MessageSquareText,
  Settings2,
  type LucideIcon,
} from "lucide-react";

export type Tab = "chat" | "editor" | "library" | "settings";

const ITEMS: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: "chat", label: "对话", icon: MessageSquareText },
  { id: "editor", label: "画板", icon: FlaskConical },
  { id: "library", label: "反应库", icon: BookMarked },
  { id: "settings", label: "设置", icon: Settings2 },
];

export function BottomNav({
  active,
  onChange,
}: {
  active: Tab;
  onChange: (tab: Tab) => void;
}) {
  return (
    <nav className="bottom-nav" aria-label="主导航">
      {ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = active === item.id;
        return (
          <button
            key={item.id}
            className={"nav-item " + (isActive ? "is-active" : "")}
            onClick={() => onChange(item.id)}
            aria-current={isActive ? "page" : undefined}
          >
            <span className="nav-glyph">
              <Icon size={20} strokeWidth={isActive ? 2.1 : 1.7} />
            </span>
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
