import { loadKekule } from "../lib/chem";
import { validateBoardKcj } from "../lib/validateBoardKcj";
import type { LabReportFile } from "./templates";

/** Decode only inline PNGs; never ask the browser to load a supplied URL. */
function pngDimensions(src: string): Promise<{ width: number; height: number } | null> {
  if (!/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/i.test(src)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      resolve(image.naturalWidth > 0 && image.naturalHeight > 0
        ? { width: image.naturalWidth, height: image.naturalHeight }
        : null);
    };
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** ImageBlock deserialization/rendering can itself load an external bitmap. */
function checkNativeData(raw: string): void {
  const root: unknown = JSON.parse(raw);
  if (!root || typeof root !== "object" || Array.isArray(root) ||
      typeof (root as Record<string, unknown>).__type__ !== "string" ||
      !String((root as Record<string, unknown>).__type__).startsWith("Kekule.")) {
    throw new Error("缺少原生 Kekule 对象类型。");
  }
  const pending: unknown[] = [root];
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== "object") continue;
    const record = value as Record<string, unknown>;
    if (record.__type__ === "Kekule.ImageBlock" ||
        (typeof record.src === "string" && record.src)) {
      throw new Error("结构中包含嵌入图片；仅支持本地绘制的原生化学对象，不加载外部图片。");
    }
    pending.push(...Object.values(record));
  }
}

/**
 * Complete teacher-report native structure images locally, without mutating the
 * report or native JSON. This is not an HTML sanitizer or a platform import test.
 * Requires the browser DOM/canvas and the bundled Kekule runtime.
 */
export async function completeLabStructureImages(
  report: LabReportFile,
): Promise<LabReportFile> {
  // Template descendants remain inert: no scripts, widgets or remote images are
  // attached to the page. Never pass a report element to Kekule's widget loader.
  const template = document.createElement("template");
  template.innerHTML = report.report.principle;
  const images = template.content.querySelectorAll<HTMLImageElement>("img[data-chem-obj]");
  let changed = false;
  let K: any;

  for (const [index, image] of Array.from(images).entries()) {
    let viewer: any;
    let obj: any;
    try {
      const nativeJson = image.getAttribute("data-chem-obj") || "";
      checkNativeData(nativeJson);
      validateBoardKcj(nativeJson);
      // Existing pixels do not exempt the editable chemistry from validation.
      if (await pngDimensions(image.getAttribute("src") || "")) continue;
      K ||= await loadKekule();
      // JSON.parse above is only a safety preflight. Actual native parsing must
      // succeed in Kekule; preserve the original attribute, not a reserialization.
      obj = K.IO.loadFormatData(nativeJson, "Kekule-JSON");
      if (!obj || !(obj instanceof K.ChemObject)) {
        throw new Error("Kekule 无法解析为原生化学对象。");
      }
      const host = document.createElement("div");
      viewer = new K.ChemWidget.Viewer2D(host);
      viewer.setEnableToolbar(false);
      viewer.setEnableDirectInteraction(false);
      viewer.setDimension(640, 360);
      viewer.setAutoSize(true);
      viewer.setAutofit(false);
      viewer.setPadding(12);
      viewer.setBackgroundColor("#ffffff");
      viewer.setChemObj(obj);
      viewer.repaint();
      const src: unknown = viewer.exportToDataUri("image/png");
      const png = typeof src === "string" ? await pngDimensions(src) : null;
      const dimension = viewer.getContextDimension();
      if (!png || !Number.isFinite(dimension?.width) || !Number.isFinite(dimension?.height) ||
          dimension.width <= 0 || dimension.height <= 0) {
        throw new Error("本地渲染未能导出有效的 PNG 图片和尺寸。");
      }
      const width = Math.max(1, Math.round(dimension.width));
      const height = Math.max(1, Math.round(dimension.height));

      image.setAttribute("src", src as string);
      // A stale responsive source must not override the locally rendered PNG.
      image.removeAttribute("srcset");
      image.removeAttribute("sizes");
      image.setAttribute("width", String(width));
      image.setAttribute("height", String(height));
      image.style.width = `${width}px`;
      image.style.height = `${height}px`;
      image.setAttribute("data-kekule-widget", "Kekule.ChemWidget.Viewer");
      image.setAttribute("data-render-type", String(K.Render.RendererType.R2D));
      image.setAttribute("data-draw-options", JSON.stringify(viewer.getActualDrawOptions() || {}));
      image.setAttribute("data-predefined-setting", "basic");
      image.setAttribute("data-auto-size", "true");
      image.setAttribute("data-autofit", "false");
      image.setAttribute("data-background-color", "#ffffff");
      changed = true;
    } catch (error) {
      const detail = error instanceof Error ? error.message : "未知错误";
      throw new Error(`实验原理第 ${index + 1} 个结构图片生成失败：${detail}`);
    } finally {
      // A failed parser/export must not leak a detached widget or native object.
      try { viewer?.finalize(); } catch { /* Preserve the original error. */ }
      try { obj?.finalize(); } catch { /* Preserve the original error. */ }
    }
  }

  return changed
    ? { ...report, report: { ...report.report, principle: template.innerHTML } }
    : report;
}
