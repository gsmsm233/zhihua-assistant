import originalBlankSource from "./original-blank.json";

export type StudioMode = "molecule" | "lab";

export interface LabForm {
  title: string;
  target: string;
  purpose: string;
  reagents: string;
  apparatus: string;
  dataNotes: string;
  notes: string;
}

export interface QuestionForm {
  title: string;
  topic: string;
  type: string;
  difficulty: string;
  steps: string;
  requirements: string;
  includeAnswer: boolean;
  notes: string;
}

export interface MoleculeStructure {
  kind: "smiles" | "scheme" | "kcj" | "cml";
  data: string;
  parsed?: unknown;
}

export interface MoleculeResult {
  question: string;
  answer: string;
  structures: MoleculeStructure[];
  exportedAt: string;
}

export interface OutputFile {
  name: string;
  mime: string;
  content: string;
  language: string;
  kind: "json" | "md" | "html" | "kcj";
}











export interface StudioMessages {
  user: string;
}

export function buildLabMessages(form: LabForm): StudioMessages {
  const user = [
    "请生成一份完整、全英文的有机化学教师示教标准报告。标题只加 Teacher Demonstration Standard，正文不要加入AI/草稿/平台免责声明。",
    "实验主题：" + form.title,
    "目标产物/反应：" + (form.target || "未指定，请按主题给出合理模板"),
    "实验目的：" + (form.purpose || "未指定"),
    "主要试剂与条件：" + (form.reagents || "未指定"),
    "仪器与装置：" + (form.apparatus || "未指定"),
    "需要学生记录的数据：" + (form.dataNotes || "常规实验数据"),
    "补充要求：" + (form.notes || "无"),
    "",
    "下面是学校后台导出的真实原始空白文档。它不是示意，而是本次必须嵌套的容器：字段名、wrapper、空 HTML 标记、首行编号都必须原样保留。",
    "<original-blank-document>",
    JSON.stringify(originalBlankSource, null, 2),
    "</original-blank-document>",
    "",
    "填写要求：",
    "1. 不要返回空报告；要把 title、purpose、principle、apparatus、data、productAppearance、calculations、discussion、conclusion 中的空 <br>/<p><br></p> 替换为实质英文内容。",
    "2. constants、dosage、procedures 不要返回空数组；先保留原文档第一条记录的编号 7、6、8 并填入内容，需要更多行时再追加。",
    "3. 数字列 MW、mp、bp、density、dosage 只能放纯数字字符串或空字符串；hazards 只能是 H 代码数组。",
    "4. 保留 {student, report, exportedAt} 包装和全部字段；不要改字段名，不要输出 Markdown 围栏或解释。",
    "5. student 中未提供的姓名、学号、课程、日期和 originalWork 不要编造；报告正文使用全英文。",
    "",
    "只输出严格 schema 的 JSON。",
  ].join("\n");
  return {
    user,
  };
}

export function buildMoleculeMessages(
  question: string,
  history: { role: "user" | "assistant"; text: string }[] = [],
): StudioMessages {
  const recent = history
    .slice(-4)
    .map((item) => `${item.role === "user" ? "用户" : "助手"}：${item.text}`)
    .join("\n\n");
  return {
    user:
      (recent ? "最近对话：\n" + recent + "\n\n" : "") +
      "当前问题：" + question,
  };
}

export function parseMoleculeAnswer(
  question: string,
  content: string,
): MoleculeResult {
  const structures: MoleculeStructure[] = [];
  try {
    const native = JSON.parse(content.trim());
    if (native?.__type__ === "Kekule.ChemSpace") {
      return {
        question, answer: content,
        structures: [{ kind: "kcj", data: content.trim(), parsed: native }],
        exportedAt: new Date().toISOString(),
      };
    }
    if (native && Array.isArray(native.steps)) {
      structures.push({
        kind: "scheme",
        data: content.trim(),
        parsed: native,
      });
    }
  } catch { /* Legacy saved conversations may contain fenced structures. */ }
  const fence = /```(smiles|scheme|kcj|cml)\s*([\s\S]*?)```/gi;
  for (const match of content.matchAll(fence)) {
    const kind = match[1].toLowerCase() as MoleculeStructure["kind"];
    const data = (match[2] || "").trim();
    if (!data) continue;
    let parsed: unknown = undefined;
    if (kind === "scheme" || kind === "kcj") {
      try {
        parsed = JSON.parse(data);
      } catch {
        parsed = undefined;
      }
    }
    structures.push({ kind, data, parsed });
  }
  return {
    question,
    answer: content,
    structures,
    exportedAt: new Date().toISOString(),
  };
}

export function moleculeChatText(content: string): string {
  try {
    const parsed = JSON.parse(content.trim());
    if (parsed?.__type__ === "Kekule.ChemSpace") {
      return "原生解题 JSON 已生成，右侧可查看并编辑。";
    }
    if (parsed && Array.isArray(parsed.steps)) {
      return "反应路线 JSON 已生成，右侧可查看并编辑。";
    }
  } catch { /* Display legacy fenced responses without dumping their code. */ }
  return content
    .replace(
      /```(?:smiles|scheme|kcj|cml)\s*[\s\S]*?```/gi,
      "\n[结构已提取，右侧可查看并编辑]\n",
    )
    .trim();
}

export function buildQuestionMessages(form: QuestionForm): StudioMessages {
  const user = [
    "请生成一份有机化学分步题目模板。",
    "题目主题：" + form.title,
    "知识点：" + (form.topic || "有机合成"),
    "题型：" + form.type,
    "难度：" + form.difficulty,
    "希望步骤数：" + form.steps,
    "题目要求：" + (form.requirements || "围绕主题设计可评分的分步合成题"),
    "教师版是否包含答案：" + (form.includeAnswer ? "包含" : "不包含"),
    "补充要求：" + (form.notes || "无"),
    "",
    "只输出 JSON。",
  ].join("\n");
  return { user };
}



export function buildLabRefineMessages(
  report: LabReportFile,
  request: string,
  focus?: string,
): StudioMessages {
  return {
    user: [
      "当前实验报告 JSON：",
      JSON.stringify(report),
      "",
      focus ? "当前选中字段：" + focus : "",
      "用户的新要求：" + request,
      "报告内容继续使用英文；只修改用户要求的字段。",
      "",
      "只返回 JSON，格式为 {assistantMessage, operations}。",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function buildQuestionRefineMessages(
  question: QuestionFile,
  request: string,
  focus?: string,
): StudioMessages {
  return {
    user: [
      "当前题目模板 JSON：",
      JSON.stringify(question),
      "",
      focus ? "当前选中字段：" + focus : "",
      "用户的新要求：" + request,
      "",
      "只返回 JSON，格式为 {assistantMessage, operations}。",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function assistantMessage(raw: unknown): string {
  const root = objectValue(raw);
  return textValue(root.assistantMessage) || textValue(root.message);
}

const TRANSLATE_RULES = `## English export protocol

You are translating a structured organic-chemistry teaching template from Chinese to English.

Return exactly one JSON object. For a laboratory report:

{"report": { ...same report schema, all human-readable Chinese translated to English... }}

For a question template:

{"question": { ...same question schema, all human-readable Chinese translated to English... }}

Rules:
- Keep all JSON keys, field names, empty strings, numbers, units, SMILES, formulas, identifiers, dates, paths and kcj object untouched.
- Translate title, purpose, principle, hazards, solubility, procedure text, observations, notes, discussion, conclusion, stem, instructions, questions, answers, scoring criteria and answer summary.
- Keep chemical formulas, numeric values, units, and SMILES exactly as they are.
- Do not add or remove fields, do not create measured data, do not fill blank student fields.
- Use concise academic English suitable for a university organic-chemistry lab or exam.
- Do not output Markdown fences or explanations.`;

export function buildLabTranslateMessages(report: LabReportFile): StudioMessages {
  return {
    user:
      "Translate this laboratory report template to English. Return only JSON with a report field.\n\n" +
      JSON.stringify(report),
  };
}

export function buildQuestionTranslateMessages(
  question: QuestionFile,
): StudioMessages {
  return {
    user:
      "Translate this question template to English. Return only JSON with a question field.\n\n" +
      JSON.stringify(question),
  };
}

export function hasFullReport(raw: unknown): boolean {
  return Boolean(objectValue(objectValue(raw).report).title !== undefined);
}

export function hasFullQuestion(raw: unknown): boolean {
  return Boolean(objectValue(objectValue(raw).question).stem !== undefined);
}

function applyOperations(base: unknown, operations: unknown[]): boolean {
  let changed = false;
  for (const operation of operations) {
    const item = objectValue(operation);
    const path = textValue(item.path);
    if (!path.startsWith("/") || path === "/") continue;
    const tokens = path
      .slice(1)
      .split("/")
      .map((token) => token.replace(/~1/g, "/").replace(/~0/g, "~"));
    if (!tokens.length) continue;
    let cursor = base as Record<string, unknown>;
    let valid = true;
    for (let index = 0; index < tokens.length - 1; index += 1) {
      const token = tokens[index];
      const next = (cursor as Record<string, unknown>)[token];
      if (!next || typeof next !== "object") {
        valid = false;
        break;
      }
      cursor = next as Record<string, unknown>;
    }
    if (!valid) continue;
    const last = tokens[tokens.length - 1];
    (cursor as Record<string, unknown>)[last] = item.value;
    changed = true;
  }
  return changed;
}

export function applyLabRefinement(
  base: LabReportFile,
  raw: unknown,
): LabReportFile | null {
  const operations = arrayValue(objectValue(raw).operations).map((operation) => {
    const item = objectValue(operation);
    const path = textValue(item.path);
    if (path.startsWith("/") && !/^\/(?:report|student)\b/.test(path)) {
      return { ...item, path: "/report" + path };
    }
    return item;
  });
  if (!operations.length) return null;
  const clone = structuredClone(base);
  return applyOperations(clone, operations) ? clone : null;
}

export function applyQuestionRefinement(
  base: QuestionFile,
  raw: unknown,
): QuestionFile | null {
  const operations = arrayValue(objectValue(raw).operations).map((operation) => {
    const item = objectValue(operation);
    const path = textValue(item.path);
    if (path.startsWith("/question/")) {
      return { ...item, path: path.slice("/question".length) };
    }
    return item;
  });
  if (!operations.length) return null;
  const clone = structuredClone(base);
  return applyOperations(clone, operations) ? clone : null;
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function textValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function extractJson(raw: string): unknown | null {
  const candidates: string[] = [raw.trim()];
  const fence = /```(?:json|kcj|cml)?\s*([\s\S]*?)```/gi;
  for (const match of raw.matchAll(fence)) {
    if (match[1]) candidates.push(match[1].trim());
  }
  candidates.push(raw.replace(/^[^{[]*/, "").replace(/[^}\]]*$/, ""));
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // try next
    }
  }
  return null;
}

export interface LabStudent {
  name: string;
  id: string;
  course: string;
  date: string;
}

export interface LabConstant {
  number: number;
  compound: string;
  MW: string;
  mp: string;
  bp: string;
  density: string;
  solubility: string;
  hazards: string[];
  dataSource: string;
}

export interface LabDosage {
  number: number;
  name: string;
  formula: string;
  dosage: string;
  unit: string;
  note: string;
}

export interface LabProcedure {
  number: number;
  procedures: string;
  observations: string;
}

export interface LabReportBody {
  title: string;
  purpose: string;
  principle: string;
  constants: LabConstant[];
  dosage: LabDosage[];
  apparatus: string;
  procedures: LabProcedure[];
  data: string;
  productAppearance: string;
  calculations: string;
  discussion: string;
  conclusion: string;
  originalWork: string;
}

export interface LabReportFile {
  student: LabStudent;
  report: LabReportBody;
  exportedAt: string;
}

export function createBlankLab(title = ""): LabReportFile {
  const blank = structuredClone(originalBlankSource) as LabReportFile;
  blank.report.title = title || "<br>";
  blank.exportedAt = new Date().toISOString();
  return blank;
}

export function normalizeLab(raw: unknown, form: LabForm): LabReportFile {
  const root = objectValue(raw);
  const source = objectValue(root.report || root);
  // Normalize schema/types only. Do not silently erase model prose to disguise
  // bad generation; the teacher content gate reports quality failures instead.
  const constants = arrayValue(source.constants).map((row, index) => {
    const item = objectValue(row);
    const hazards = Array.isArray(item.hazards)
      ? item.hazards.map(textValue).filter(Boolean)
      : textValue(item.hazards)
          .split(/[,，、;；\n]/)
          .map((entry) => entry.trim())
          .filter(Boolean);
    return {
      number: Number(item.number) || index + 1,
      compound: textValue(item.compound),
      MW: textValue(item.MW),
      mp: textValue(item.mp),
      bp: textValue(item.bp),
      density: textValue(item.density),
      solubility: textValue(item.solubility),
      hazards,
      dataSource: textValue(item.dataSource),
    };
  });
  const dosage = arrayValue(source.dosage).map((row, index) => {
    const item = objectValue(row);
    return {
      number: Number(item.number) || index + 1,
      name: textValue(item.name),
      formula: textValue(item.formula),
      dosage: textValue(item.dosage),
      unit: textValue(item.unit),
      note: textValue(item.note),
    };
  });
  const procedures = arrayValue(source.procedures).map((row, index) => {
    const item = objectValue(row);
    return {
      number: Number(item.number) || index + 1,
      procedures: textValue(item.procedures),
      observations: textValue(item.observations),
    };
  });
  const apparatus = Array.isArray(source.apparatus)
    ? source.apparatus.map(textValue).filter(Boolean).join(", ")
    : textValue(source.apparatus);
  const data = Array.isArray(source.data)
    ? source.data.map(textValue).filter(Boolean).join("<br>")
    : textValue(source.data);
  const student = objectValue(root.student);

  return {
    student: {
      name: textValue(student.name),
      id: textValue(student.id),
      course: textValue(student.course),
      date: textValue(student.date),
    },
    report: {
      title:
        textValue(source.title) ||
        form.title ||
        "Organic Chemistry Experiment",
      purpose: textValue(source.purpose),
      principle: textValue(source.principle),
      constants,
      dosage,
      apparatus,
      procedures,
      data,
      productAppearance: textValue(source.productAppearance),
      calculations: textValue(source.calculations),
      discussion: textValue(source.discussion),
      conclusion: textValue(source.conclusion),
      originalWork: "",
    },
    exportedAt: new Date().toISOString(),
  };
}

export interface QuestionStep {
  number: number;
  question: string;
  answer: string;
  smiles: string[];
  reagents: string[];
  conditions: string;
  note: string;
}

export interface QuestionFile {
  schema: "zhihua.question.v1";
  title: string;
  type: string;
  difficulty: string;
  stem: string;
  instructions: string[];
  context: { topic: string; constraints: string };
  steps: QuestionStep[];
  scoring: { item: string; points: number; criteria: string }[];
  answerSummary: string;
  kcj: Record<string, unknown> | null;
}

export function normalizeQuestion(
  raw: unknown,
  form: QuestionForm,
): QuestionFile {
  const root = objectValue(objectValue(raw).question || raw);
  const steps = arrayValue(root.steps).map((row, index) => {
    const item = objectValue(row);
    return {
      number: Number(item.number) || index + 1,
      question: textValue(item.question),
      answer: textValue(item.answer),
      smiles: arrayValue(item.smiles).map(textValue).filter(Boolean),
      reagents: arrayValue(item.reagents).map(textValue).filter(Boolean),
      conditions: textValue(item.conditions),
      note: textValue(item.note),
    };
  });
  const scoring = arrayValue(root.scoring).map((row) => {
    const item = objectValue(row);
    return {
      item: textValue(item.item),
      points: Number(item.points) || 0,
      criteria: textValue(item.criteria),
    };
  });
  const kcjCandidate = root.kcj;
  let kcj: Record<string, unknown> | null = null;
  if (typeof kcjCandidate === "string") {
    try {
      const parsed = JSON.parse(kcjCandidate);
      if (objectValue(parsed).__type__) kcj = objectValue(parsed);
    } catch {
      kcj = null;
    }
  } else if (kcjCandidate && typeof kcjCandidate === "object") {
    const candidate = objectValue(kcjCandidate);
    if (String(candidate.__type__ || "").includes("Kekule.ChemSpace")) {
      kcj = candidate;
    }
  }

  return {
    schema: "zhihua.question.v1",
    title: textValue(root.title) || form.title || "有机化学题目",
    type: textValue(root.type) || form.type,
    difficulty: textValue(root.difficulty) || form.difficulty,
    stem: textValue(root.stem),
    instructions: arrayValue(root.instructions).map(textValue).filter(Boolean),
    context: {
      topic: textValue(objectValue(root.context).topic) || form.topic,
      constraints: textValue(objectValue(root.context).constraints),
    },
    steps,
    scoring,
    answerSummary: textValue(root.answerSummary),
    kcj,
  };
}

function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function table(headers: string[], rows: string[][]): string {
  return [
    "<table><thead><tr>",
    ...headers.map((head) => `<th>${escapeHtml(head)}</th>`),
    "</tr></thead><tbody>",
    ...rows.map(
      (row) =>
        "<tr>" +
        row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("") +
        "</tr>",
    ),
    "</tbody></table>",
  ].join("");
}

export function labMarkdown(file: LabReportFile): string {
  const report = file.report;
  return [
    "# " + report.title,
    "",
    "## 1. Purpose",
    report.purpose || "_To be completed._",
    "",
    "## 2. Principle",
    report.principle || "_To be completed._",
    "",
    "## 3. Constants and Hazards",
    report.constants.length
      ? [
          "| # | Compound | MW | mp | bp | Density | Solubility | Hazards | Source |",
          "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
          ...report.constants.map((row) =>
            [
              row.number,
              row.compound,
              row.MW,
              row.mp,
              row.bp,
              row.density,
              row.solubility,
              row.hazards.join(", "),
              row.dataSource,
            ]
              .map(textValue)
              .join(" | "),
          ).map((line) => "| " + line + " |"),
        ].join("\n")
      : "_Not provided._",
    "",
    "## 4. Reagents and Dosage",
    report.dosage.length
      ? [
          "| # | Name | Formula | Dosage | Unit | Note |",
          "| --- | --- | --- | --- | --- | --- |",
          ...report.dosage.map((row) =>
            [row.number, row.name, row.formula, row.dosage, row.unit, row.note]
              .map(textValue)
              .join(" | "),
          ).map((line) => "| " + line + " |"),
        ].join("\n")
      : "_Not provided._",
    "",
    "## 5. Apparatus and Setup",
    report.apparatus || "_To be completed._",
    "",
    "## 6. Procedure",
    report.procedures.length
      ? report.procedures
          .map(
            (row) =>
              `${row.number}. ${row.procedures}\n   - Observations: ${row.observations || "_To be completed._"}`,
          )
          .join("\n")
      : "_To be completed._",
    "",
    "## 7. Data Record",
    report.data || "_Left blank for the student record._",
    "",
    "## 8. Product Appearance",
    report.productAppearance || "_To be completed._",
    "",
    "## 9. Calculations",
    report.calculations || "_To be completed._",
    "",
    "## 10. Discussion",
    report.discussion || "_To be completed._",
    "",
    "## 11. Conclusion",
    report.conclusion || "_To be completed._",
    "",
    "## 12. Original Work",
    report.originalWork || "_Left blank; the student completes this declaration._",
  ].join("\n");
}

export function labHtml(file: LabReportFile): string {
  const report = file.report;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${escapeHtml(report.title)}</title>
<style>
body{font-family:"Georgia","Times New Roman",serif;max-width:900px;margin:36px auto;padding:0 24px;color:#17231d;line-height:1.75}
h1{font-size:28px;border-bottom:2px solid #0c6653;padding-bottom:12px}
h2{font-size:18px;margin-top:28px;color:#0c6653}
table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}
th,td{border:1px solid #b9c9c0;padding:6px 8px;text-align:left}
th{background:#eef4ee}
.muted{color:#6b7b70;font-size:12px}
img{max-width:100%;height:auto}
</style></head><body>
<h1>${escapeHtml(report.title)}</h1>
<h2>1. Purpose</h2><div>${report.purpose || "<em>To be completed.</em>"}</div>
<h2>2. Principle</h2><div>${report.principle || "<em>To be completed.</em>"}</div>
<h2>3. Constants and Hazards</h2>
${table(
  ["#", "Compound", "MW", "mp", "bp", "Density", "Solubility", "Hazards", "Source"],
  report.constants.map((row) =>
    [
      row.number,
      row.compound,
      row.MW,
      row.mp,
      row.bp,
      row.density,
      row.solubility,
      row.hazards.join(", "),
      row.dataSource,
    ].map(textValue),
  ),
)}
<h2>4. Reagents and Dosage</h2>
${table(
  ["#", "Name", "Formula", "Dosage", "Unit", "Note"],
  report.dosage.map((row) =>
    [row.number, row.name, row.formula, row.dosage, row.unit, row.note].map(
      textValue,
    ),
  ),
)}
<h2>5. Apparatus and Setup</h2><div>${report.apparatus || "<em>To be completed.</em>"}</div>
<h2>6. Procedure</h2>
${report.procedures.length ? "<ol>" + report.procedures.map((row) => `<li>${escapeHtml(row.procedures)}<br><span class="muted">Observations: ${escapeHtml(row.observations) || "_To be completed._"}</span></li>`).join("") + "</ol>" : "<p><em>To be completed.</em></p>"}
<h2>7. Data Record</h2><div>${report.data || "<em>Left blank for the student record.</em>"}</div>
<h2>8. Product Appearance</h2><div>${report.productAppearance || "<em>To be completed.</em>"}</div>
<h2>9. Calculations</h2><div>${report.calculations || "<em>To be completed.</em>"}</div>
<h2>10. Discussion</h2><div>${report.discussion || "<em>To be completed.</em>"}</div>
<h2>11. Conclusion</h2><div>${report.conclusion || "<em>To be completed.</em>"}</div>
<h2>12. Original Work</h2><div>${report.originalWork || "<em>Left blank; the student completes this declaration.</em>"}</div>
</body></html>`;
}

export function questionMarkdown(file: QuestionFile, includeAnswer = true): string {
  const lines = [
    "# " + file.title,
    "",
    `> ${file.difficulty} · ${file.type}`,
    "",
    "## 题目",
    file.stem || "（待填写题干）",
    "",
    "## 作答要求",
    ...(file.instructions.length
      ? file.instructions.map((item, index) => `${index + 1}. ${item}`)
      : ["（待填写）"]),
    "",
    "## 分步任务",
    ...(file.steps.length
      ? file.steps.flatMap((step) => [
          `### ${step.number}. ${step.question}`,
          step.reagents.length ? "- 试剂/条件：" + step.reagents.join("、") : "",
          step.conditions ? "- 条件：" + step.conditions : "",
          step.smiles.length ? "- 参考 SMILES：" + step.smiles.join("；") : "",
          step.note ? "- 备注：" + step.note : "",
          includeAnswer ? "- 参考答案：" + (step.answer || "（待填写）") : "",
          "",
        ])
      : ["（待填写）"]),
    "## 评分标准",
    ...(file.scoring.length
      ? file.scoring.map(
          (item) => `- ${item.item}（${item.points} 分）：${item.criteria}`,
        )
      : ["（待填写）"]),
    "",
  ];
  if (includeAnswer && file.answerSummary) {
    lines.push("## 答案摘要", file.answerSummary, "");
  }
  lines.push(
    "---",
    "由智化 Studio 生成的题目模板草稿；请教师审核结构、条件与评分标准后再使用。",
  );
  return lines.filter((line) => line !== undefined).join("\n");
}

export function safeFile(name: string): string {
  return name
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 70) || "模板";
}

export function makeLabFiles(
  file: LabReportFile,
  form: LabForm,
  locale: "zh" | "en" = "zh",
): OutputFile[] {
  const base =
    (locale === "en" ? "Lab-Template-" : "实验模板-") +
    safeFile(form.title || (locale === "en" ? "Organic Lab" : "有机实验"));
  return [
    {
      name: base + ".json",
      mime: "application/json",
      content: JSON.stringify(file, null, 2),
      language: "json",
      kind: "json",
    },
    {
      name: base + ".md",
      mime: "text/markdown",
      content: labMarkdown(file),
      language: "markdown",
      kind: "md",
    },
    {
      name: base + ".html",
      mime: "text/html",
      content: labHtml(file),
      language: "html",
      kind: "html",
    },
  ];
}

export function makeQuestionFiles(
  file: QuestionFile,
  form: QuestionForm,
  locale: "zh" | "en" = "zh",
): OutputFile[] {
  const base =
    (locale === "en" ? "Question-Template-" : "题目模板-") +
    safeFile(form.title || (locale === "en" ? "Organic Question" : "有机题目"));
  const files: OutputFile[] = [
    {
      name: base + ".json",
      mime: "application/json",
      content: JSON.stringify(file, null, 2),
      language: "json",
      kind: "json",
    },
    {
      name: base + ".md",
      mime: "text/markdown",
      content: questionMarkdown(file, form.includeAnswer),
      language: "markdown",
      kind: "md",
    },
  ];
  if (file.kcj) {
    files.push({
      name: base + ".kcj",
      mime: "application/json",
      content: JSON.stringify(file.kcj, null, 2),
      language: "json",
      kind: "kcj",
    });
  }
  return files;
}
