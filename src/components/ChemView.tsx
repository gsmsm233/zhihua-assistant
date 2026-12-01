import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  Copy,
  Download,
  FlaskConical,
  LoaderCircle,
  Pencil,
  X,
} from "lucide-react";
import type { ChemFormat, SchemeData } from "../types";
import {
  attachViewer,
  ChemParseError,
  formatLabel,
  parseChem,
  parseScheme,
} from "../lib/chem";
import { copyToClipboard, downloadText } from "../lib/clipboard";
import { prepareBoardSeed, skippedConditionsNotice } from "../lib/boardSeed";
import { useToast } from "./Toast";

interface ParsedInfo {
  formula: string | null;
  atomCount: number;
}

export function ChemCanvas({
  data,
  format,
  height = 168,
  interactive = false,
  compact = false,
  padding = 10,
  onParsed,
  onError,
}: {
  data: string;
  format: ChemFormat;
  height?: number;
  interactive?: boolean;
  compact?: boolean;
  padding?: number;
  onParsed?: (info: ParsedInfo) => void;
  onError?: (message: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const onParsedRef = useRef(onParsed);
  const onErrorRef = useRef(onError);
  onParsedRef.current = onParsed;
  onErrorRef.current = onError;
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = useState<{ message: string; detail?: string } | null>(
    null,
  );

  useEffect(() => {
    let disposed = false;
    let cleanup: () => void = () => undefined;
    setStatus("loading");
    setError(null);

    parseChem(format, data)
      .then(({ obj, formula, atomCount }) => {
        if (disposed || !hostRef.current) return;
        hostRef.current.innerHTML = "";
        cleanup = attachViewer(hostRef.current, obj, {
          interactive,
          padding,
        });
        setStatus("ready");
        onParsedRef.current?.({ formula, atomCount });
      })
      .catch((err: unknown) => {
        if (disposed) return;
        const parseError = err instanceof ChemParseError ? err : null;
        setError({
          message: parseError?.message || "结构渲染失败。",
          detail: parseError?.detail || (err as Error)?.message,
        });
        onErrorRef.current?.(parseError?.message || "结构渲染失败。");
        setStatus("error");
      });

    return () => {
      disposed = true;
      cleanup();
    };
  }, [data, format, interactive, padding]);

  const style: CSSProperties = { height };

  return (
    <div className={"chem-canvas " + (compact ? "is-compact" : "")} style={style}>
      <div ref={hostRef} className="chem-stage" aria-label="化学结构图" />
      {status === "loading" ? (
        <div className="chem-overlay">
          <LoaderCircle size={18} className="spin" />
          <span>正在建立结构</span>
        </div>
      ) : null}
      {status === "error" && error ? (
        <div className="chem-overlay chem-error">
          <AlertTriangle size={17} />
          <div>
            <strong>{error.message}</strong>
            {!compact && error.detail ? (
              <details>
                <summary>查看技术细节</summary>
                <code>{error.detail}</code>
              </details>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function SafeSchemeStructure({ smiles }: { smiles: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className="scheme-invalid" title={smiles}>
        <span>结构无法解析</span>
        <small>可切换高级池重试</small>
        <code>{smiles.length > 48 ? smiles.slice(0, 48) + "…" : smiles}</code>
      </div>
    );
  }
  return (
    <ChemCanvas
      data={smiles}
      format="smiles"
      height={94}
      padding={22}
      compact
      onError={() => setFailed(true)}
    />
  );
}

export function SchemeView({ data }: { data: string }) {
  const parsed = useMemo(() => {
    try {
      return { data: parseScheme(data), error: null as string | null };
    } catch (err) {
      return {
        data: null as SchemeData | null,
        error: err instanceof Error ? err.message : "反应路线解析失败。",
      };
    }
  }, [data]);

  if (parsed.error || !parsed.data) {
    return (
      <div className="scheme-error">
        <AlertTriangle size={17} />
        <div>
          <strong>{parsed.error}</strong>
          <p>反应路线需要 scheme JSON。可以复制原文让 AI 重新输出。</p>
        </div>
      </div>
    );
  }

  const scheme = parsed.data;
  const steps = scheme.steps || [];

  return (
    <div className="scheme">
      {scheme.title ? <div className="scheme-title">{scheme.title}</div> : null}
      {steps.map((step, index) => (
        <div className="scheme-step" key={index}>
          {steps.length > 1 ? (
            <div className="scheme-step-no">{index + 1}</div>
          ) : null}
          <div className="scheme-row">
            <div className="scheme-side">
              {(step.reactants || []).map((smiles, i) => (
                <div className="scheme-mol" key={"r" + i}>
                  <SafeSchemeStructure smiles={smiles} />
                </div>
              ))}
              {!(step.reactants || []).length ? (
                <span className="scheme-empty">未给出反应物</span>
              ) : null}
            </div>

            <div className="scheme-arrow" aria-hidden="true">
              {(step.reagentStructures?.length || step.reagents?.length) ? (
                <span className="scheme-reagent">
                  {(step.reagentStructures?.length ? step.reagentStructures.map(item => item.label) : step.reagents || []).join(" / ")}
                </span>
              ) : (
                <span className="scheme-reagent is-empty"> </span>
              )}
              <svg viewBox="0 0 64 18" width="58" height="16">
                <path
                  d="M2 9h54"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <path
                  d="m51 3 6 6-6 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {step.conditions ? (
                <span className="scheme-condition">{step.conditions}</span>
              ) : (
                <span className="scheme-condition is-empty"> </span>
              )}
            </div>

            <div className="scheme-side">
              {(step.products || []).map((smiles, i) => (
                <div className="scheme-mol" key={"p" + i}>
                  <SafeSchemeStructure smiles={smiles} />
                </div>
              ))}
              {!(step.products || []).length ? (
                <span className="scheme-empty">未给出产物</span>
              ) : null}
            </div>
          </div>
          {step.note ? <p className="scheme-note">{step.note}</p> : null}
        </div>
      ))}
    </div>
  );
}

export function StructureCard({
  format,
  data,
  title,
  onEdit,
  onSave,
}: {
  format: ChemFormat;
  data: string;
  title?: string;
  onEdit?: (format: ChemFormat, data: string) => void;
  onSave?: (info: ParsedInfo) => void;
}) {
  const notify = useToast();
  const [info, setInfo] = useState<ParsedInfo | null>(null);
  const [saved, setSaved] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const touchMoved = useRef(false);
  const [preparingBoard, setPreparingBoard] = useState(false);
  const preparingRef = useRef(false);
  const nativeCache = useRef<{ source: string; data: string; skipped: number[] } | null>(null);
  const sourceRef = useRef("");
  const sourceKey = format + ":" + data;
  sourceRef.current = sourceKey;

  const useBoardVersion = async (action: "open" | "download") => {
    if (preparingRef.current) return;
    preparingRef.current = true;
    setPreparingBoard(true);
    const source = sourceKey;
    try {
      let entry = nativeCache.current;
      if (entry?.source !== source) {
        let skipped: number[] = [];
        const native = await prepareBoardSeed({ format, data }, (steps) => { skipped = steps; });
        entry = { source, data: native.data, skipped };
      }
      if (sourceRef.current !== source) return;
      nativeCache.current = entry;
      if (action === "download") {
        downloadText("reaction-route.kcj", entry.data);
        notify(entry.skipped.length ? `KCJ 已下载；${skippedConditionsNotice(entry.skipped)}` : "同源画板 KCJ 已下载；没有再次调用模型");
      } else {
        onEdit?.("kcj", entry.data);
        if (entry.skipped.length) notify(skippedConditionsNotice(entry.skipped));
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "画板版本生成失败，请检查路线数据");
    } finally {
      preparingRef.current = false;
      setPreparingBoard(false);
    }
  };

  const openZoom = () => {
    if (touchMoved.current) {
      touchMoved.current = false;
      return;
    }
    setZoomed(true);
  };

  const copy = async () => {
    const ok = await copyToClipboard(data);
    notify(ok ? "结构原文已复制" : "复制失败，请手动选择");
  };

  return (
    <figure className="structure-card">
      <header className="structure-head">
        <div className="structure-label">
          <FlaskConical size={14} />
          <span>{formatLabel(format)}</span>
          {title ? <em>{title}</em> : null}
        </div>
        <div className="structure-actions">
          <button
            className="icon-btn sm"
            onClick={copy}
            aria-label="复制结构原文"
            title="复制结构原文"
          >
            <Copy size={15} />
          </button>
          {format === "scheme" ? (
            <button
              className="icon-btn sm"
              onClick={() => void useBoardVersion("download")}
              disabled={preparingBoard}
              aria-label="下载同源画板 KCJ"
              title="由本路线直接生成可编辑 KCJ，不再调用模型"
            >
              {preparingBoard ? <LoaderCircle size={15} className="spin" /> : <Download size={15} />}
            </button>
          ) : null}
          {onSave ? (
            <button
              className="icon-btn sm"
              onClick={() => {
                onSave(info || { formula: null, atomCount: 0 });
                setSaved(true);
                notify("已存入反应库");
                window.setTimeout(() => setSaved(false), 1600);
              }}
              aria-label="存入反应库"
              title="存入反应库"
            >
              <BookmarkPlus size={15} />
            </button>
          ) : null}
          {onEdit ? (
            <button
              className="icon-btn sm"
              onClick={() => void useBoardVersion("open")}
              disabled={preparingBoard}
              aria-label={format === "scheme" ? "整条路线导入画板" : "在画板中打开"}
              title={format === "scheme" ? "整条路线导入画板，与解读使用同一套结构" : "在画板中打开"}
            >
              <Pencil size={15} />
            </button>
          ) : null}
        </div>
      </header>

      <div
        className="structure-body is-zoomable"
        onClick={openZoom}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          touchStart.current = { x: touch.clientX, y: touch.clientY };
          touchMoved.current = false;
        }}
        onTouchMove={(event) => {
          if (!touchStart.current) return;
          const touch = event.touches[0];
          if (
            Math.abs(touch.clientX - touchStart.current.x) > 12 ||
            Math.abs(touch.clientY - touchStart.current.y) > 12
          ) {
            touchMoved.current = true;
          }
        }}
        onTouchEnd={() => {
          touchStart.current = null;
        }}
        title="点击查看大图"
      >
        {format === "scheme" ? (
          <SchemeView data={data} />
        ) : (
          <ChemCanvas
            data={data}
            format={format}
            height={format === "kcj" ? 200 : 172}
            onParsed={setInfo}
          />
        )}
      </div>

      <figcaption className="structure-foot">
        <span>{info?.formula ? info.formula : "结构式"}</span>
        {info && info.atomCount > 0 ? (
          <span>{info.atomCount} 个原子</span>
        ) : null}
        <span className="structure-ai">AI 可读取画板内容</span>
        <span className="structure-hint">
          {saved ? "已收藏" : preparingBoard ? "正在生成同源画板…" : format === "scheme" ? "解读与画板同源 · 可横向滑动" : "可编辑"}
        </span>
      </figcaption>

      {zoomed ? (
        <div
          className="structure-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="查看结构大图"
          onClick={() => setZoomed(false)}
        >
          <div
            className="structure-lightbox-panel"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="structure-lightbox-close"
              onClick={() => setZoomed(false)}
              aria-label="关闭大图"
            >
              <X size={18} />
            </button>
            {format === "scheme" ? (
              <SchemeView data={data} />
            ) : (
              <ChemCanvas
                data={data}
                format={format}
                height={520}
                padding={28}
              />
            )}
          </div>
        </div>
      ) : null}
    </figure>
  );
}
