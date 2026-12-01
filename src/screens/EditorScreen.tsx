import { useEffect, useRef, useState } from "react";
import {
  BookmarkPlus,
  Download,
  Eraser,
  FlaskConical,
  LoaderCircle,
  Redo2,
  Sparkles,
  Undo2,
  Upload,
  Waypoints,
} from "lucide-react";
import type { EditorSeed, ChemFormat } from "../types";
import {
  attachComposer,
  ChemParseError,
  countAtoms,
  createEmptyMolecule,
  exportSmiles,
  findFormula,
  firstStructure,
  loadKekule,
  parseChem,
} from "../lib/chem";
import { prepareBoardSeed, serializeBoardKcj } from "../lib/boardSeed";
import { downloadText } from "../lib/clipboard";
import { formatDateTime } from "../lib/format";
import { Sheet } from "../components/Sheet";
import { useToast } from "../components/Toast";

interface EditorScreenProps {
  active: boolean;
  seed: EditorSeed | null;
  onSeedConsumed: () => void;
  onAskAi: (seed: EditorSeed) => void;
  onSaveStructure: (format: ChemFormat, data: string, title?: string) => void;
}

const EXT_FORMAT: Record<string, ChemFormat> = {
  kcj: "kcj",
  json: "kcj",
  cml: "cml",
  xml: "cml",
  mol: "mol",
  sdf: "mol",
  smi: "smiles",
  smiles: "smiles",
};

export function EditorScreen({
  active,
  seed,
  onSeedConsumed,
  onAskAi,
  onSaveStructure,
}: EditorScreenProps) {
  const notify = useToast();
  const canvasRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<any>(null);
  const editorRef = useRef<any>(null);
  const cleanupFns = useRef<Array<() => void>>([]);
  const appliedSeed = useRef<EditorSeed | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  const [meta, setMeta] = useState<{ atoms: number; formula: string | null }>({
    atoms: 0,
    formula: null,
  });
  const [sourceFormat, setSourceFormat] = useState<ChemFormat>("kcj");
  const [smilesOpen, setSmilesOpen] = useState(false);
  const [smilesValue, setSmilesValue] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const refreshMeta = () => {
    const editor = editorRef.current;
    if (!editor) return;
    try {
      const obj = editor.getChemObj();
      const atoms = countAtoms(obj);
      const formula = findFormula(obj);
      setMeta({ atoms, formula });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!active) return;
    let disposed = false;

    if (!composerRef.current && canvasRef.current) {
      loadKekule()
        .then(() => {
          if (disposed || !canvasRef.current) return;
          const composer = attachComposer(canvasRef.current, null);
          composerRef.current = composer;
          const editor = composer.getEditor();
          editorRef.current = editor;
          const handler = () => refreshMeta();
          editor.addEventListener("editObjChanged", handler);
          editor.addEventListener("operChange", handler);
          cleanupFns.current.push(() => {
            try {
              editor.removeEventListener("editObjChanged", handler);
              editor.removeEventListener("operChange", handler);
            } catch {
              // ignore
            }
          });
          const ro =
            typeof ResizeObserver !== "undefined"
              ? new ResizeObserver(() => {
                  const el = canvasRef.current;
                  if (!el) return;
                  try {
                    const rect = el.getBoundingClientRect();
                    composer.setDimension?.(
                      Math.max(320, Math.round(rect.width)),
                      Math.max(320, Math.round(rect.height)),
                    );
                    composer.doResize?.();
                    editor.doResize?.();
                  } catch {
                    // ignore
                  }
                })
              : null;
          if (ro && canvasRef.current) ro.observe(canvasRef.current);
          cleanupFns.current.push(() => ro?.disconnect());
          window.setTimeout(() => {
            try {
              composer.doResize?.();
              editor.doResize?.();
            } catch {
              // ignore
            }
          }, 80);
          setReady(true);
          refreshMeta();
        })
        .catch((err: Error) => notify(err.message || "画板加载失败"));
    } else if (composerRef.current) {
      window.requestAnimationFrame(() => {
        try {
          composerRef.current?.doResize?.();
          editorRef.current?.doResize?.();
        } catch {
          // ignore
        }
      });
    }

    return () => {
      disposed = true;
    };
  }, [active, notify]);

  useEffect(() => {
    return () => {
      cleanupFns.current.forEach((fn) => fn());
      try {
        composerRef.current?.finalize?.();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    if (!active || !ready || !seed || appliedSeed.current === seed) return;
    appliedSeed.current = seed;
    void (async () => {
      try {
        const board = await prepareBoardSeed(seed);
        const { obj } = await parseChem("kcj", board.data);
        editorRef.current?.setChemObj(obj);
        setSourceFormat("kcj");
        setMeta({
          atoms: countAtoms(obj),
          formula: findFormula(obj),
        });
        window.setTimeout(refreshMeta, 240);
        notify(seed.title ? `已载入：${seed.title}` : "结构已载入画板");
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "结构载入失败";
        notify(message);
      } finally {
        onSeedConsumed();
      }
    })();
  }, [active, ready, seed, notify, onSeedConsumed]);

  const applyObject = async (format: ChemFormat, data: string) => {
    setBusy(true);
    try {
      const board = await prepareBoardSeed({ format, data });
      const { obj } = await parseChem("kcj", board.data);
      editorRef.current?.setChemObj(obj);
      setSourceFormat("kcj");
      setMeta({
        atoms: countAtoms(obj),
        formula: findFormula(obj),
      });
      window.setTimeout(refreshMeta, 240);
      return true;
    } catch (err) {
      notify(
        err instanceof ChemParseError
          ? err.message
          : (err as Error)?.message || "结构解析失败",
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  const importSmiles = async () => {
    const value = smilesValue.trim();
    if (!value) return;
    const ok = await applyObject("smiles", value);
    if (ok) {
      setSmilesOpen(false);
      setSmilesValue("");
      notify("SMILES 已转为可编辑结构");
    }
  };

  const onFile = async (file: File) => {
    if (file.size > 4 * 1024 * 1024) {
      notify("文件太大，请控制在 4 MB 内");
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    const format = EXT_FORMAT[ext];
    if (!format) {
      notify("支持 .kcj / .cml / .mol / .smi 文件");
      return;
    }
    const text = await file.text();
    const ok = await applyObject(format, text);
    if (ok) notify("文件已载入画板");
  };

  const exportObject = (kind: "kcj" | "cml" | "mol") => {
    const obj = editorRef.current?.getChemObj();
    if (!obj || countAtoms(obj) === 0) {
      notify("画板还是空的");
      return;
    }
    try {
      const K = window.Kekule;
      const formatId =
        kind === "kcj" ? "Kekule-JSON" : kind === "cml" ? "cml" : "mol";
      const source =
        kind === "kcj" ? obj : firstStructure(obj) || obj;
      if (kind !== "kcj" && obj instanceof K.ChemSpace && obj.getChildCount() > 1) {
        throw new Error("多结构路线请导出 KCJ；CML/MOL只适合单分子参考，不能保留整条画板。");
      }
      const text =
        kind === "kcj"
          ? serializeBoardKcj(obj, { validate: false })
          : K.IO.saveFormatData(source, formatId);
      if (!text) throw new Error("这个格式导出失败");
      const stamp = new Date().toISOString().slice(0, 10);
      downloadText(`zhihua-${stamp}.${kind}`, text);
      setExportOpen(false);
      notify(`已导出 .${kind}`);
    } catch (err) {
      notify((err as Error)?.message || "导出失败");
    }
  };

  const saveCurrent = () => {
    const obj = editorRef.current?.getChemObj();
    if (!obj || countAtoms(obj) === 0) {
      notify("画板还是空的");
      return;
    }
    try {
      const kcj = serializeBoardKcj(obj);
      onSaveStructure(
        "kcj",
        kcj,
        "画板结构 · " + formatDateTime(Date.now()),
      );
      notify("已存入反应库");
    } catch (err) {
      notify((err as Error)?.message || "保存失败");
    }
  };

  const askAi = async () => {
    const obj = editorRef.current?.getChemObj();
    if (!obj || countAtoms(obj) === 0) {
      notify("先画一个结构，或从对话里打开一个");
      return;
    }
    try {
      const kcj = serializeBoardKcj(obj);
      const multiObject = obj instanceof window.Kekule.ChemSpace && obj.getChildCount() > 1;
      let smiles: string | null = null;
      if (!multiObject) {
        try { smiles = await exportSmiles(obj); }
        catch { smiles = null; }
      }
      const context = [
        "【当前画板结构】",
        !multiObject && meta.formula ? "分子式：" + meta.formula : "",
        "全画板原子数：" + meta.atoms,
        smiles ? "单分子SMILES参考：" + smiles : "",
        "下面是用户已修改的当前完整画板KCJ，不是最初AI答案。以其中全部分子、几何、电荷、键和箭头为准继续回答，不要只读取首个分子。", 
      ]
        .filter(Boolean)
        .join("\n");
      onAskAi({ format: "kcj", data: kcj, context, title: "当前画板" });
      notify("结构已附加到对话");
    } catch (err) {
      notify((err as Error)?.message || "结构读取失败");
    }
  };

  const clearCanvas = () => {
    if (!window.confirm("清空画板？这一步不能撤销。")) return;
    try {
      editorRef.current?.setChemObj(createEmptyMolecule());
      setSourceFormat("kcj");
      refreshMeta();
      notify("画板已清空");
    } catch {
      notify("清空失败");
    }
  };

  return (
    <section className="screen editor-screen" aria-label="结构画板">
      <header className="screen-head">
        <div>
          <div className="screen-kicker">
            <FlaskConical size={13} />
            <span>Kekule · 内置结构引擎</span>
          </div>
          <h1>结构画板</h1>
        </div>
        <button className="pill-btn" onClick={() => void askAi()}>
          <Sparkles size={15} />
          问 AI
        </button>
      </header>

      <div className="editor-tools" role="toolbar" aria-label="画板工具">
        <button
          onClick={() => editorRef.current?.undo?.()}
          aria-label="撤销"
        >
          <Undo2 size={15} />
          撤销
        </button>
        <button
          onClick={() => editorRef.current?.redo?.()}
          aria-label="重做"
        >
          <Redo2 size={15} />
          重做
        </button>
        <button onClick={() => fileInputRef.current?.click()}>
          <Upload size={15} />
          导入
        </button>
        <button onClick={() => setSmilesOpen(true)}>
          <Waypoints size={15} />
          SMILES
        </button>
        <button onClick={() => setExportOpen(true)}>
          <Download size={15} />
          导出
        </button>
        <button onClick={saveCurrent}>
          <BookmarkPlus size={15} />
          存库
        </button>
        <button className="is-danger" onClick={clearCanvas}>
          <Eraser size={15} />
          清空
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".kcj,.json,.cml,.xml,.mol,.sdf,.smi,.smiles"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onFile(file);
            e.target.value = "";
          }}
        />
      </div>

      <div className="editor-canvas-wrap">
        <div ref={canvasRef} className="editor-canvas" />
        {!ready ? (
          <div className="editor-loading">
            <LoaderCircle size={20} className="spin" />
            <span>正在装载画板</span>
          </div>
        ) : null}
        {ready && meta.atoms === 0 ? (
          <div className="editor-watermark" aria-hidden="true">
            从左侧工具开始画，或点「SMILES」生成
          </div>
        ) : null}
        <div className="canvas-hint">双指缩放 · 点选原子后使用上方工具</div>
      </div>

      <footer className="editor-foot">
        <span className="meta-chip">{sourceFormat.toUpperCase()}</span>
        <span>{meta.formula || "未绘制"}</span>
        <span>{meta.atoms} 个原子</span>
        <span className="foot-hint">可导出 KCJ / CML / MOL</span>
      </footer>

      <Sheet
        open={smilesOpen}
        onClose={() => setSmilesOpen(false)}
        title="用 SMILES 建结构"
        subtitle="会先转换为 2D 坐标，再放进可编辑画板"
      >
        <textarea
          className="smiles-input"
          value={smilesValue}
          onChange={(e) => setSmilesValue(e.target.value)}
          placeholder="例如：CC(=O)Oc1ccccc1C(=O)O"
          rows={3}
          autoFocus
        />
        <div className="sheet-actions">
          <button
            className="ghost-btn"
            onClick={() => setSmilesOpen(false)}
          >
            取消
          </button>
          <button
            className="sheet-primary compact"
            onClick={() => void importSmiles()}
            disabled={busy || !smilesValue.trim()}
          >
            {busy ? <LoaderCircle size={15} className="spin" /> : null}
            建到画板
          </button>
        </div>
      </Sheet>

      <Sheet
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="导出结构"
        subtitle="KCJ 可回到 Organic / Moodle 反应链编辑器"
      >
        <div className="export-list">
          <button onClick={() => exportObject("kcj")}>
            <strong>.kcj</strong>
            <span>Kekule 原生 JSON，保留坐标与对象</span>
          </button>
          <button onClick={() => exportObject("cml")}>
            <strong>.cml</strong>
            <span>通用化学标记语言，便于交换</span>
          </button>
          <button onClick={() => exportObject("mol")}>
            <strong>.mol</strong>
            <span>MDL Molfile，兼容大多数化学软件</span>
          </button>
        </div>
      </Sheet>
    </section>
  );
}
