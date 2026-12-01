import type { ChemFormat, EditorSeed } from "../types";

const FORMATS: Record<string, ChemFormat> = {
  smiles: "smiles",
  smi: "smiles",
  kcj: "kcj",
  cml: "cml",
  mol: "mol",
  scheme: "scheme",
};

export function extractStructureSeed(content: string): EditorSeed | null {
  const pattern = /```([\w-]+)\s*\n([\s\S]*?)```/g;
  let match: RegExpExecArray | null;
  const seeds: EditorSeed[] = [];
  while ((match = pattern.exec(content))) {
    const lang = match[1].toLowerCase();
    const data = match[2].trim();
    if (!data) continue;
    if (lang === "json" && data.includes('"__type__"') && data.includes("Kekule")) {
      seeds.push({ format: "kcj", data, title: "AI 结构" });
      continue;
    }
    const format = FORMATS[lang];
    if (format) seeds.push({ format, data, title: format === "scheme" ? "AI 路线" : "AI 结构" });
  }
  // Prefer a complete native scene (mechanisms may include electron arrows),
  // then a full route, instead of silently staging only the first SMILES.
  return seeds.find(seed => seed.format === "kcj") ||
    seeds.find(seed => seed.format === "scheme") || seeds[0] || null;
}
