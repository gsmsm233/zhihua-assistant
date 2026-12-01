import type { ChemFormat, SchemeData } from "../types";
import { validateBoardKcj } from "./validateBoardKcj";

declare global {
  interface Window {
    Kekule?: any;
  }
}

const KEKULE_BASE = `${import.meta.env.BASE_URL}vendor/kekule/`;

let kekulePromise: Promise<any> | null = null;

export class ChemParseError extends Error {
  detail?: string;

  constructor(message: string, detail?: string) {
    super(message);
    this.name = "ChemParseError";
    this.detail = detail;
  }
}

export function loadKekule(): Promise<any> {
  if (window.Kekule) return Promise.resolve(window.Kekule);
  if (kekulePromise) return kekulePromise;

  kekulePromise = new Promise((resolve, reject) => {
    if (!document.querySelector("link[data-kekule-theme]")) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = KEKULE_BASE + "kekule.css";
      link.dataset.kekuleTheme = "true";
      document.head.appendChild(link);
    }

    const existing = document.querySelector<HTMLScriptElement>(
      "script[data-kekule-engine]",
    );
    const finish = () => {
      const K = window.Kekule;
      if (!K) {
        reject(new ChemParseError("化学引擎加载失败。"));
        return;
      }
      try {
        K.globalOptions.add("chemWidget.viewer", {
          enableToolbar: false,
          enableDirectInteraction: false,
        });
        const names = K.ChemWidget?.ComponentWidgetNames;
        if (names) {
          K.globalOptions.add("chemWidget.composer", {
            commonToolButtons: [
              names.undo,
              names.redo,
              names.zoomIn,
              names.zoomOut,
            ],
          });
        }
      } catch {
        // Non-fatal: defaults are fine.
      }
      try {
        if (K.X && K.X.domReady) K.X.domReady(() => resolve(K));
        else resolve(K);
      } catch {
        resolve(K);
      }
    };

    if (existing) {
      if (window.Kekule) finish();
      else existing.addEventListener("load", finish, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = KEKULE_BASE + "kekule.min.js";
    script.async = true;
    script.dataset.kekuleEngine = "true";
    script.onload = finish;
    script.onerror = () =>
      reject(new ChemParseError("无法加载内置的 Kekule 化学引擎。"));
    document.head.appendChild(script);
  });

  return kekulePromise;
}

async function smilesToMolfile(smiles: string): Promise<string> {
  const normalized = String(smiles || "")
    .trim()
    .replace(/[`"'“”‘’]/g, "")
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/·/g, ".")
    .replace(/\s+/g, "")
    .replace(/[，,;；]+$/g, "");
  if (normalized.includes(">")) {
    throw new ChemParseError(
      "反应 SMILES 不能直接渲染，请让 AI 改用 scheme 结构。",
      normalized,
    );
  }
  const ocl = await import("openchemlib");
  const mol = ocl.Molecule.fromSmiles(normalized);
  if (!mol || mol.getAllAtoms() === 0) {
    throw new ChemParseError("这条 SMILES 解析不出原子。", normalized);
  }
  mol.inventCoordinates();
  return mol.toMolfile();
}

function cleanPayload(data: string): string {
  return data
    .replace(/^\uFEFF/, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim();
}

export interface ParsedChem {
  obj: any;
  formula: string | null;
  atomCount: number;
}

export async function parseChem(
  format: ChemFormat,
  raw: string,
): Promise<ParsedChem> {
  const K = await loadKekule();
  const data = cleanPayload(raw);
  if (!data) throw new ChemParseError("结构内容为空。");
  if (format === "kcj") validateBoardKcj(data);

  let obj: any = null;
  try {
    if (format === "smiles") {
      const molfile = await smilesToMolfile(data);
      obj = K.IO.loadFormatData(molfile, "mol");
    } else if (format === "kcj") {
      obj = K.IO.loadFormatData(data, "Kekule-JSON");
    } else if (format === "cml") {
      obj = K.IO.loadFormatData(data, "cml");
    } else if (format === "mol") {
      obj = K.IO.loadFormatData(data, "mol");
    } else {
      throw new ChemParseError("这种结构类型需要单独的渲染方式。");
    }
  } catch (err) {
    if (err instanceof ChemParseError) throw err;
    throw new ChemParseError(
      "结构解析失败。AI 生成的内容可能不是合法的 " + format.toUpperCase() + "。",
      (err as Error)?.message,
    );
  }

  if (!obj) {
    throw new ChemParseError(
      "结构解析失败。请检查 " + format.toUpperCase() + " 的格式。",
    );
  }

  const atomCount = countAtoms(obj);
  if (atomCount === 0 && format !== "cml" && format !== "kcj") {
    throw new ChemParseError("结构里没有原子。");
  }

  const formula = findFormula(obj);

  return { obj, formula, atomCount };
}

export function saveKcj(obj: any): string {
  const K = window.Kekule;
  return K.IO.saveFormatData(obj, "Kekule-JSON");
}

export async function exportSmiles(obj: any): Promise<string | null> {
  const K = window.Kekule;
  const source = firstStructure(obj) || obj;
  const mol = K.IO.saveFormatData(source, "mol");
  if (!mol) return null;
  const ocl = await import("openchemlib");
  const molecule = ocl.Molecule.fromMolfile(mol);
  return molecule.toSmiles() || null;
}

function visitChemObjects(
  obj: any,
  visitor: (child: any) => boolean,
  depth = 0,
): boolean {
  if (!obj || depth > 8) return false;
  if (visitor(obj)) return true;
  let count = 0;
  try {
    count = typeof obj.getChildCount === "function" ? obj.getChildCount() : 0;
  } catch {
    count = 0;
  }
  for (let i = 0; i < count; i += 1) {
    let child: any = null;
    try {
      child = obj.getChildAt(i);
    } catch {
      child = null;
    }
    if (child && visitChemObjects(child, visitor, depth + 1)) return true;
  }
  return false;
}

export function countAtoms(obj: any): number {
  let total = 0;
  visitChemObjects(obj, (child) => {
    if (
      child &&
      typeof child.getNodeCount === "function" &&
      typeof child.getChildCount === "function" &&
      child.getNodeCount() > 0
    ) {
      total = child.getNodeCount();
      return true;
    }
    return false;
  });
  return total;
}

function hillFormula(formula: any): string | null {
  if (!formula || typeof formula.getSections !== "function") return null;
  const counts = new Map<string, number>();

  const addFormula = (node: any, multiplier: number) => {
    const sections = node.getSections?.() || [];
    for (const section of sections) {
      const obj = section?.obj;
      const count = Number(section?.count || 1) * multiplier;
      if (!obj || !count) continue;
      if (typeof obj.getSections === "function") {
        addFormula(obj, count);
      } else if (typeof obj.getSymbol === "function") {
        const symbol = obj.getSymbol();
        counts.set(symbol, (counts.get(symbol) || 0) + count);
      }
    }
  };

  try {
    addFormula(formula, 1);
  } catch {
    return null;
  }
  if (counts.size === 0) return null;

  const symbols = [...counts.keys()];
  const hasCarbon = counts.has("C");
  const ordered = symbols.sort((a, b) => {
    if (hasCarbon) {
      if (a === "C") return -1;
      if (b === "C") return 1;
      if (a === "H") return -1;
      if (b === "H") return 1;
    }
    return a.localeCompare(b);
  });

  let text = ordered
    .map((symbol) => {
      const count = counts.get(symbol) || 0;
      return symbol + (count === 1 ? "" : String(count));
    })
    .join("");

  try {
    const charge = formula.getTotalCharge?.() || 0;
    if (charge) {
      const magnitude = Math.abs(charge);
      text +=
        (magnitude > 1 ? String(magnitude) : "") + (charge > 0 ? "+" : "−");
    }
  } catch {
    // Ignore charge formatting failures.
  }
  return text;
}

export function findFormula(obj: any): string | null {
  let result: string | null = null;
  visitChemObjects(obj, (child) => {
    if (child && typeof child.calcFormula === "function") {
      try {
        const formula = child.calcFormula();
        const text = hillFormula(formula) || formula?.getText?.();
        if (text) {
          result = text;
          return true;
        }
      } catch {
        // Keep looking at children.
      }
    }
    return false;
  });
  return result;
}

export function createEmptyMolecule(): any {
  const K = window.Kekule;
  return new K.Molecule();
}

export function firstStructure(obj: any): any {
  let result: any = null;
  visitChemObjects(obj, (child) => {
    if (
      child &&
      typeof child.getNodeCount === "function" &&
      child.getNodeCount() > 0 &&
      typeof child.calcFormula === "function"
    ) {
      result = child;
      return true;
    }
    return false;
  });
  return result;
}

export function attachViewer(
  element: HTMLElement,
  obj: any,
  options?: { interactive?: boolean; padding?: number },
): () => void {
  const K = window.Kekule;
  const host = document.createElement("div");
  host.className = "kekule-host";
  element.replaceChildren(host);
  const viewer = new K.ChemWidget.Viewer(host, null, null, null);
  const initial = element.getBoundingClientRect();
  const setSize = () => {
    const rect = element.getBoundingClientRect();
    const width = Math.max(48, Math.round(rect.width || initial.width || 180));
    const height = Math.max(48, Math.round(rect.height || initial.height || 120));
    try {
      viewer.setDimension(width, height);
      viewer.setPadding(options?.padding ?? 10);
      viewer.setAutoShrink(true);
      viewer.setAutofit(false);
      viewer.refitDrawContext?.(true);
      viewer.repaint?.();
    } catch {
      // ignore
    }
  };
  try {
    viewer.setEnableToolbar(false);
    viewer.setEnableDirectInteraction(Boolean(options?.interactive));
    viewer.setChemObj(obj);
    setSize();
  } catch {
    // Some Kekule builds differ slightly; still return the cleanup.
  }

  let frame = 0;
  const refit = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      setSize();
      try {
        viewer.doResize?.();
      } catch {
        // ignore
      }
    });
  };
  const observer =
    typeof ResizeObserver !== "undefined" ? new ResizeObserver(refit) : null;
  observer?.observe(element);
  refit();

  return () => {
    cancelAnimationFrame(frame);
    observer?.disconnect();
    try {
      viewer.finalize?.();
    } catch {
      // ignore
    }
  };
}

export function attachComposer(element: HTMLElement, obj: any | null): any {
  const K = window.Kekule;
  const host = document.createElement("div");
  host.className = "kekule-host";
  element.replaceChildren(host);
  const composer = new K.Editor.Composer(host);
  const editor = composer.getEditor();
  editor.setChemObj(obj || createEmptyMolecule());
  try {
    composer.setAutoSetMinDimension?.(false);
    composer.setMinDimension?.({ width: 360, height: 300 });
    const rect = element.getBoundingClientRect();
    composer.setDimension(
      Math.max(320, Math.round(rect.width || 360)),
      Math.max(320, Math.round(rect.height || 520)),
    );
    composer.setEnableStyleToolbar?.(false);
    composer.setEnableObjModifierToolbar?.(true);
  } catch {
    // ignore
  }
  return composer;
}

export function parseScheme(raw: string): SchemeData {
  let data: SchemeData;
  try {
    data = JSON.parse(cleanPayload(raw)) as SchemeData;
  } catch (err) {
    throw new ChemParseError(
      "scheme 不是合法 JSON，无法排版这条反应。",
      (err as Error)?.message,
    );
  }
  if (!data || !Array.isArray(data.steps) || data.steps.length === 0) {
    throw new ChemParseError("scheme 里没有 steps。");
  }
  if (data.title !== undefined && typeof data.title !== "string") {
    throw new ChemParseError("scheme 的 title 必须是文字。");
  }
  for (const [index, step] of data.steps.entries()) {
    if (!step || typeof step !== "object") throw new ChemParseError(`第${index + 1}步不是有效对象。`);
    for (const key of ["reactants", "products", "reagents"] as const) {
      if (step[key] !== undefined && (!Array.isArray(step[key]) || step[key]!.some(value => typeof value !== "string" || !value.trim()))) {
        throw new ChemParseError(`第${index + 1}步 ${key} 必须是非空文字数组。`);
      }
    }
    if (step.reagentStructures !== undefined && (!Array.isArray(step.reagentStructures) || step.reagentStructures.some(value => !value || typeof value.label !== "string" || !value.label.trim() || typeof value.smiles !== "string" || !value.smiles.trim()))) {
      throw new ChemParseError(`第${index + 1}步试剂结构需要 label 和 smiles。`);
    }
    for (const key of ["conditions", "note"] as const) {
      if (step[key] !== undefined && typeof step[key] !== "string") throw new ChemParseError(`第${index + 1}步 ${key} 必须是文字。`);
    }
  }
  return data;
}

export function formatLabel(format: ChemFormat): string {
  switch (format) {
    case "smiles":
      return "SMILES";
    case "kcj":
      return "KCJ";
    case "cml":
      return "CML";
    case "mol":
      return "MOL";
    case "scheme":
      return "反应路线";
  }
}
