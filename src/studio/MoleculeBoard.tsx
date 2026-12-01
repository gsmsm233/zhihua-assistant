import { useEffect, useRef, useState } from "react";
import {
  Download,
  Eraser,
  LoaderCircle,
  Redo2,
  Sparkles,
  Undo2,
  Upload,
} from "lucide-react";
import {
  attachComposer,
  createEmptyMolecule,
  exportSmiles,
  loadKekule,
  parseChem,
} from "../lib/chem";
import { prepareBoardSeed, serializeBoardKcj } from "../lib/boardSeed";
import { downloadText } from "../lib/clipboard";
import type { ChemFormat } from "../types";
import type { MoleculeStructure } from "./templates";
import { useExportGuide } from "./ExportGuide";

interface MoleculeBoardProps {
  seed?: MoleculeStructure | null;
  active: boolean;
  onAskAi?: (board: { data: string; context: string }) => void;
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

export function MoleculeBoard({ seed, active, onAskAi }: MoleculeBoardProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<any>(null);
  const editorRef = useRef<any>(null);
  const appliedSeed = useRef<string>("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cleanupRef = useRef<Array<() => void>>([]);
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const { requestExport, exportGuide } = useExportGuide();

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    if (!composerRef.current && canvasRef.current) {
      loadKekule()
        .then(() => {
          if (disposed || !canvasRef.current) return;
          const composer = attachComposer(canvasRef.current, null);
          composerRef.current = composer;
          editorRef.current = composer.getEditor();
          const resize = () => {
            const el = canvasRef.current;
            if (!el) return;
            try {
              const rect = el.getBoundingClientRect();
              composer.setDimension?.(
                Math.max(280, Math.round(rect.width)),
                Math.max(240, Math.round(rect.height)),
              );
              composer.doResize?.();
              composer.getEditor()?.doResize?.();
            } catch {
              // ignore
            }
          };
          const observer =
            typeof ResizeObserver !== "undefined"
              ? new ResizeObserver(resize)
              : null;
          observer?.observe(canvasRef.current);
          cleanupRef.current.push(() => observer?.disconnect());
          window.setTimeout(resize, 120);
          setReady(true);
        })
        .catch((err) => {
          setStatus((err as Error)?.message || "画板加载失败");
          setReady(false);
        });
    }
    return () => {
      disposed = true;
    };
  }, [active]);

  useEffect(() => {
    if (!active || seed) return;
    if (!editorRef.current) return;
    appliedSeed.current = "";
    editorRef.current.setChemObj(createEmptyMolecule());
  }, [seed, active, ready]);

  useEffect(() => {
    if (!active || !seed) return;
    const kind = seed.kind;
    if (
      kind !== "smiles" &&
      kind !== "kcj" &&
      kind !== "cml" &&
      kind !== "scheme"
    ) {
      return;
    }
    const key = kind + ":" + seed.data;
    if (appliedSeed.current === key || !editorRef.current) return;
    prepareBoardSeed({ format: kind, data: seed.data })
      .then(board => parseChem("kcj", board.data))
      .then(({ obj }) => {
        editorRef.current?.setChemObj(obj);
        appliedSeed.current = key;
        setStatus(kind === "scheme" ? "已载入 AI 反应路线" : "已载入 AI 结构");
      })
      .catch(err => {
        appliedSeed.current = "";
        setStatus(err instanceof Error ? err.message : "画板结构载入失败");
      });
  }, [seed, active, ready]);

  useEffect(
    () => () => {
      for (const cleanup of cleanupRef.current) cleanup();
      cleanupRef.current = [];
      try {
        composerRef.current?.finalize?.();
      } catch {
        // ignore
      }
    },
    [],
  );

  const askAi = async () => {
    if (!onAskAi) return;
    const obj = editorRef.current?.getChemObj();
    if (!obj) {
      setStatus("画板还没有结构");
      return;
    }
    setBusy(true);
    try {
      const data = serializeBoardKcj(obj);
      let smiles = "";
      try {
        smiles = (await exportSmiles(obj)) || "";
      } catch {
        smiles = "";
      }
      const context = [
        "【当前 Kekule 画板】",
        smiles ? "单分子 SMILES 参考：" + smiles : "",
        "下面是用户在画板中实际编辑后的完整 KCJ，不是最初 AI 答案。请以其中全部分子、几何、电荷、键和箭头为准继续分析，不要只读取首个分子。",
      ]
        .filter(Boolean)
        .join("\n");
      onAskAi({ data, context });
      setStatus("画板内容已交给 AI 分析");
    } catch (err) {
      setStatus((err as Error)?.message || "读取画板失败");
    } finally {
      setBusy(false);
    }
  };

  const exportKcj = () => {
    try {
      const obj = editorRef.current?.getChemObj();
      if (!obj) return;
      const data = serializeBoardKcj(obj);
      requestExport("structure-kcj", () => {
        downloadText("zhihua-structure.kcj", data);
        setStatus("已导出 .kcj");
      });
    } catch (err) {
      setStatus((err as Error)?.message || "导出失败");
    }
  };

  const exportSmilesFile = async () => {
    setBusy(true);
    try {
      const obj = editorRef.current?.getChemObj();
      if (!obj) return;
      const smiles = await exportSmiles(obj);
      if (!smiles) {
        setStatus("画板里没有可导出的结构");
        return;
      }
      requestExport("structure-smiles", () => {
        downloadText("zhihua-structure.smi", smiles);
        setStatus("已导出 .smi");
      });
    } catch (err) {
      setStatus((err as Error)?.message || "导出失败");
    } finally {
      setBusy(false);
    }
  };

  const importFile = async (file: File) => {
    setBusy(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const format = EXT_FORMAT[ext] || "kcj";
      const text = await file.text();
      const board = await prepareBoardSeed({ format, data: text });
      const { obj } = await parseChem("kcj", board.data);
      editorRef.current?.setChemObj(obj);
      setStatus("已导入 " + file.name);
    } catch (err) {
      setStatus((err as Error)?.message || "导入失败");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="studio-board">
      {exportGuide}
      <header className="studio-board-head">
        <div>
          <span className="studio-eyebrow">手机版画板 · Kekule</span>
          <strong>Structure board</strong>
        </div>
        <div className="studio-board-actions">
          {onAskAi ? (
            <button
              className="studio-board-ask"
              onClick={() => void askAi()}
              disabled={!ready || busy}
              title="让 AI 读取当前画板并分析"
            >
              {busy ? <LoaderCircle className="spin" size={14} /> : <Sparkles size={14} />}
              问 AI
            </button>
          ) : null}
          <button onClick={() => editorRef.current?.undo?.()} title="撤销">
            <Undo2 size={14} />
            撤销
          </button>
          <button onClick={() => editorRef.current?.redo?.()} title="重做">
            <Redo2 size={14} />
            重做
          </button>
          <button onClick={() => fileInputRef.current?.click()} title="导入结构">
            <Upload size={14} />
            导入
          </button>
          <button onClick={exportKcj} disabled={!ready}>
            <Download size={14} />
            KCJ
          </button>
          <button onClick={() => void exportSmilesFile()} disabled={!ready || busy}>
            {busy ? <LoaderCircle className="spin" size={14} /> : <Download size={14} />}
            SMILES
          </button>
          <button
            className="is-danger"
            onClick={() => {
              if (!window.confirm("清空画板？")) return;
              editorRef.current?.setChemObj(createEmptyMolecule());
              setStatus("画板已清空");
            }}
            title="清空"
          >
            <Eraser size={14} />
          </button>
        </div>
      </header>
      <div className="studio-board-canvas" ref={canvasRef} />
      <input
        ref={fileInputRef}
        type="file"
        style={{ display: "none" }}
        accept=".kcj,.json,.cml,.xml,.mol,.sdf,.smi,.smiles"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void importFile(file);
          event.target.value = "";
        }}
      />
      {status ? <p className="studio-board-status">{status}</p> : null}
    </section>
  );
}
