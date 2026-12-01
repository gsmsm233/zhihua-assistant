import { useEffect, useId, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { exportGuideContent, type ExportGuideKind } from "./exportGuideContent";

interface GuideRequest {
  kind: ExportGuideKind;
  exportFile: () => void | Promise<void>;
}

export function ExportGuideDialog({ request, onClose }: {
  request: GuideRequest;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const titleId = useId();
  const descriptionId = useId();
  const content = exportGuideContent(request.kind);

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => { if (node?.open) node.close(); };
  }, []);

  const close = () => { if (!running.current) onClose(); };
  const confirm = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await request.exportFile();
      onClose();
    } catch (cause) {
      setError((cause as Error)?.message || "导出失败，请重试。");
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="studio-export-guide"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const rect = event.currentTarget.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
      }}
    >
      <header className="studio-export-guide-head">
        <div>
          <h2 id={titleId}>{content.title}</h2>
          <p id={descriptionId}>{content.fileLabel}</p>
        </div>
        <button type="button" onClick={close} disabled={busy} aria-label="关闭导出教程"><X size={18} /></button>
      </header>
      <ol className="studio-export-guide-steps">
        {content.steps.map((step) => <li key={step}>{step}</li>)}
      </ol>
      <p className="studio-export-guide-note">{content.note}</p>
      {error ? <p className="studio-export-guide-error" role="alert">{error}</p> : null}
      <footer className="studio-export-guide-actions">
        <button type="button" className="studio-ghost" onClick={close} disabled={busy}>取消</button>
        <button type="button" className="studio-primary" onClick={() => void confirm()} disabled={busy}>
          <Download size={15} />{busy ? "正在准备文件…" : "继续导出"}
        </button>
      </footer>
    </dialog>
  );
}

export function useExportGuide() {
  const [request, setRequest] = useState<GuideRequest | null>(null);
  const requestRef = useRef<GuideRequest | null>(null);
  const close = () => { requestRef.current = null; setRequest(null); };
  const requestExport = (kind: ExportGuideKind, exportFile: GuideRequest["exportFile"]) => {
    if (requestRef.current) return;
    const next = { kind, exportFile };
    requestRef.current = next;
    setRequest(next);
  };
  return {
    requestExport,
    exportGuide: request ? <ExportGuideDialog request={request} onClose={close} /> : null,
  };
}
