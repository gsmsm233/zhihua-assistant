import type { LabReportFile } from "./templates";
import hazardOptions from "./lab-hazard-options.json";

/** Production content gate, not a chemistry/SDS/import certification. Never rewrites output. */
export function validateTeacherLabContent(
  file: LabReportFile,
  options: { allowTextOnly?: boolean } = {},
): void {
  const report = file.report;
  if (!/<img\b[^>]*\bdata-chem-obj\s*=/i.test(report.principle)) {
    if (!options.allowTextOnly) {
      throw new Error("实验原理缺少可编辑原生画板；保留英文原理文字，并添加真实分子/箭头组成的KCJ，不能只写文字方程。");
    }
  }
  if (!report.title.endsWith(" — Teacher Demonstration Standard")) {
    throw new Error("实验报告标题需以英文 Teacher Demonstration Standard 标注教师示教版，请重新生成或修改标题。");
  }
  const fields = [report.title, report.purpose, report.principle, report.apparatus,
    report.data, report.productAppearance, report.calculations, report.discussion, report.conclusion,
    ...report.constants.flatMap(row => [row.compound, row.solubility, row.dataSource]),
    ...report.dosage.flatMap(row => [row.name, row.formula, row.unit, row.note]),
    ...report.procedures.flatMap(row => [row.procedures, row.observations])];
  // Inspect visible prose, not native JSON IDs/pixel bytes in HTML attributes.
  const prose = fields.map(value => value.replace(/<[^>]*>/g, " ")).join("\n");
  if (/[\u3400-\u9fff]/u.test(prose)) {
    throw new Error("实验报告中仍有中文，尚未达到全英文标准。请要求模型翻译报告正文后再导出。");
  }
  if (/\bVersion\s*\d|format[- ]review\s+draft|draft\s+for\s+(?:format\s+)?review|not an experimental record|this draft alone|not sufficient to carry out|not an approved operating procedure|cannot be implemented/i.test(prose)) {
    throw new Error("报告中仍有版本或草稿免责声明，请要求模型按教师示教标准修改；不自动删除化学内容。");
  }
  const numeric = /^[+-]?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
  for (const row of report.constants) {
    for (const key of ["MW", "mp", "bp", "density"] as const) {
      if (row[key] !== "" && !numeric.test(row[key])) throw new Error(`物性表第${row.number}行 ${key} 不是单一数字。`);
    }
    if (row.hazards.some(code => !hazardOptions.includes(code))) {
      throw new Error(`物性表第${row.number}行有目标选择器不支持的H码，请改为简洁文字说明。`);
    }
  }
  for (const row of report.dosage) {
    if (row.dosage !== "" && !numeric.test(row.dosage)) throw new Error(`用量表第${row.number}行用量不是单一数字。`);
  }
}
