export type ExportGuideKind = "lab-json" | "lab-zip" | "structure-kcj" | "structure-smiles";

export interface ExportGuideContent {
  title: string;
  fileLabel: string;
  steps: string[];
  note: string;
}

export function exportGuideContent(kind: ExportGuideKind): ExportGuideContent {
  if (kind === "lab-json" || kind === "lab-zip") {
    return {
      title: "把实验报告导入 Organic",
      fileLabel: kind === "lab-zip" ? "ZIP 资料包，导入时使用包内的 JSON" : "实验报告 JSON",
      steps: [
        kind === "lab-zip"
          ? "点击“继续导出”保存 ZIP，解压后找到实验报告的 .json 文件。"
          : "点击“继续导出”，保存实验报告的 .json 文件。",
        "打开 Organic 对应的实验报告页面，点击 Import，进入文件选择入口。",
        "选择刚保存的实验报告 JSON，载入后核对标题、表格和身份信息；确认无误后再自行保存。",
      ],
      note: "ZIP、Markdown 和 HTML 不作为实验 JSON 导入。部分页面选中文件后会立即载入，请先确认当前实验。智化不会替你提交报告。标题后已用英文标注教师示教版，请同学自行参考，结合真实实验，不要照搬照抄。",
    };
  }
  if (kind === "structure-smiles") {
    return {
      title: "导出前确认结构范围",
      fileLabel: "SMILES 单分子文件（.smi）",
      steps: [
        "本导出只保存画板中的首个分子，不包含完整反应路线、箭头和排版。",
        "需要完整合成路线或反应历程时，请取消并改用 KCJ 导出。",
        "确认只需单分子后，点击“继续导出”；仅在目标编辑器支持 SMILES 时选择此文件导入。",
      ],
      note: "不要把 SMILES 单分子文件当作完整路线的备份，也不要将它作为实验报告 JSON 导入。",
    };
  }
  return {
    title: "把结构带回 Organic",
    fileLabel: "可编辑化学结构（.kcj）",
    steps: [
      "点击“继续导出”，保存画板的 .kcj 文件。",
      "打开 Organic 对应题目的结构编辑器，点击 Export，进入文件选择入口。",
      "选择刚导出的 KCJ 文件，核对分子、箭头和排版后再自行保存；它不是实验报告 JSON。",
    ],
    note: "不同平台版本的入口名称可能略有不同，请使用支持 Kekule/KCJ 的文件导入入口。智化不会替你提交答案。",
  };
}
