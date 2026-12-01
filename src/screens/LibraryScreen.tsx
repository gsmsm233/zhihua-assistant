import { useState } from "react";
import {
  BookMarked,
  MessageSquareText,
  Pencil,
  Trash2,
  Waypoints,
} from "lucide-react";
import type { SavedStructure } from "../types";
import { formatLabel } from "../lib/chem";
import { formatDateTime } from "../lib/format";
import { ChemCanvas, StructureCard } from "../components/ChemView";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";

interface LibraryScreenProps {
  items: SavedStructure[];
  onOpenEditor: (item: SavedStructure) => void;
  onDelete: (id: string) => void;
  onGoChat: () => void;
}

export function LibraryScreen({
  items,
  onOpenEditor,
  onDelete,
  onGoChat,
}: LibraryScreenProps) {
  const notify = useToast();
  const [selected, setSelected] = useState<SavedStructure | null>(null);
  const ordered = [...items].sort((a, b) => b.createdAt - a.createdAt);

  const remove = (item: SavedStructure) => {
    if (!window.confirm("从反应库删除这条结构？")) return;
    onDelete(item.id);
    setSelected(null);
    notify("已删除");
  };

  return (
    <section className="screen library-screen" aria-label="反应库">
      <header className="screen-head">
        <div>
          <div className="screen-kicker">
            <BookMarked size={13} />
            <span>只保存在本机</span>
          </div>
          <h1>反应库</h1>
        </div>
        <span className="count-chip">{items.length} 条</span>
      </header>

      {ordered.length === 0 ? (
        <div className="library-empty">
          <div className="empty-badge">
            <Waypoints size={30} strokeWidth={1.4} />
          </div>
          <h2>还没有收藏结构</h2>
          <p>
            在对话里点结构卡片右上角的书签，或在画板里点「存库」，
            结构就会留在这里。
          </p>
          <button className="sheet-primary compact" onClick={onGoChat}>
            <MessageSquareText size={15} />
            去对话里生成
          </button>
        </div>
      ) : (
        <div className="library-list">
          {ordered.map((item) => (
            <button
              key={item.id}
              className="library-card"
              onClick={() => setSelected(item)}
            >
              <div className="library-preview">
                {item.format === "scheme" ? (
                  <div className="scheme-thumb">
                    <Waypoints size={22} />
                    <span>
                      {(() => {
                        try {
                          const data = JSON.parse(item.data) as {
                            steps?: unknown[];
                          };
                          return `反应路线 · ${data.steps?.length || 0} 步`;
                        } catch {
                          return "反应路线";
                        }
                      })()}
                    </span>
                  </div>
                ) : (
                  <ChemCanvas
                    data={item.data}
                    format={item.format}
                    height={112}
                    compact
                  />
                )}
              </div>
              <div className="library-meta">
                <strong>{item.title || "未命名结构"}</strong>
                <span>
                  {formatLabel(item.format)} · {formatDateTime(item.createdAt)}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      <Sheet
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || "结构"}
        subtitle={
          selected
            ? `${formatLabel(selected.format)} · ${formatDateTime(selected.createdAt)}`
            : undefined
        }
      >
        {selected ? (
          <>
            <StructureCard
              format={selected.format}
              data={selected.data}
              onEdit={(format, data) => {
                onOpenEditor({ ...selected, format, data });
                setSelected(null);
              }}
            />
            <div className="sheet-row-actions">
              <button
                className="sheet-primary compact"
                onClick={() => {
                  onOpenEditor(selected);
                  setSelected(null);
                }}
                disabled={selected.format === "scheme"}
              >
                <Pencil size={15} />
                在画板中打开
              </button>
              <button
                className="ghost-btn danger"
                onClick={() => remove(selected)}
              >
                <Trash2 size={15} />
                删除
              </button>
            </div>
            {selected.format === "scheme" ? (
              <p className="sheet-note">
                反应路线由多条 SMILES 组成，整条路线暂不支持直接编辑；
                可以单独复制每个分子。
              </p>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </section>
  );
}
