/** Read-only structural canvas gate. Does NOT validate chemistry, label/graph agreement,
 * target-runtime parsing/import, reaction extraction, grading or SDS/safety information. */
type Obj = Record<string, any>;
const object = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const fail = (where: string, message: string): never => { throw new Error(`KCJ ${where}: ${message}`); };

// Closed vocabulary for physical operations, plus short single-line chemical
// labels (reagent names/formulas) emitted by some providers as TextBlocks.
// Long prose, equations, captions and model/title text remain rejected.
export function physicalCondition(text: unknown, allowChemicalLabels = true): boolean {
  if (typeof text !== "string" || !text.trim() || text.length > 80 || /[\r\n]/.test(text)) return false;
  const value = text.trim();
  if (/[。！？!?]/u.test(value)) return false;
  if (/\b(?:step|product|reactant|caption|explanation|model|title|until|finished|gpt|claude|gemini|deepseek|glm|qwen|kimi|codex)\b|步骤|产物|模型|说明|标题/iu.test(value)) return false;
  const token = /^(?:inert\s+atmosphere|room\s+temperature|r\.?\s*t\.?|reflux|heat|dry|h[νv]|Δ|回流|加热|光照|室温|干燥|惰性气氛|惰性氛围|(?:[+−-]?\d+(?:\.\d+)?(?:\s*[–~-]\s*[+−-]?\d+(?:\.\d+)?)?\s*(?:°\s*[CF]|℃|℉|K|ms|min|minutes?|s|sec|seconds?|h|hr|hours?|d|days?|Pa|kPa|MPa|bar|mbar|atm|torr|mmHg|秒|分钟|小时|天|摄氏度)?))(?=$|[\s,，;；/、])/iu;
  // A temperature change may pair a numeric temperature with room temperature.
  // Match the whole change before the single-condition tokenizer consumes its first endpoint.
  const temperatureChange = /^[+−-]?\d+(?:\.\d+)?\s*(?:°\s*[CF]|℃|℉|K|摄氏度)\s*(?:至|到|→|->|~|～|–|—|-|\bto\b)\s*(?:室温|room\s+temperature|r\.?\s*t\.?)(?=$|[\s,，;；/、])/iu;
  const approximateTemperature = /^(?:约|about\s+|ca\.?\s+)[+−-]?\s*\d+(?:\.\d+)?\s*(?:°\s*[CF]|℃|℉|K|摄氏度)(?=$|[\s,，;；/、])/iu;
  let rest = value;
  while (rest) {
    const match = temperatureChange.exec(rest) ?? approximateTemperature.exec(rest) ?? token.exec(rest);
    if (!match) break;
    rest = rest.slice(match[0].length).replace(/^[\s,，;；/、]+/u, "");
  }
  if (rest === value || rest) {
    // Allow short reagent/formula labels, but still require a compact single line.
    if (!allowChemicalLabels || !/^[\p{L}\p{N}][\p{L}\p{N}\s+−\-–~.,%/()\[\]·:：°℃℉]{0,79}$/u.test(value)) return false;
  }
  return true;
}

/** Throws a readable error, never mutates input or repairs/re-serializes model output.
 * Instances are visited only through ownership (root/children/ctab), NOT arbitrary JSON
 * substrings, formula section atoms, render metadata or inline donor/receptor copies.
 */
export function validateBoardKcj(raw: string): void {
  let doc: Obj;
  try { doc = JSON.parse(raw.replace(/^\uFEFF/, "")); }
  catch { return fail("$", "不是合法 JSON / invalid JSON."); }
  if (!object(doc) || doc.__type__ !== "Kekule.ChemSpace") fail("$", "必须是原生 Kekule.ChemSpace JSON.");
  if (!object(doc.root) || doc.root.__type__ !== "Kekule.ChemSpaceElement" ||
      !object(doc.root.children) || doc.root.children.__type__ !== "Kekule.ChemObjList" ||
      !Array.isArray(doc.root.children.items)) fail("root.children.items", "缺少原生 ChemSpaceElement / ChemObjList 层级.");

  const ids = new Map<string, Obj>();
  const instances: { value: Obj; path: string }[] = [];
  let atoms = 0;
  const children = (value: Obj): Obj[] => value.ctab
    ? [...(value.ctab.nodes || []), ...(value.ctab.connectors || [])]
    : value === doc ? doc.root.children.items
    : value.__type__ === "Kekule.ChemSpaceElement" ? value.children?.items || []
    : value.__type__ === "Kekule.ChemObjList" ? value.items || [] : [];
  const resolve = (owner: Obj, ref: unknown): Obj | undefined => {
    const stack = Array.isArray(ref) ? ref : [ref];
    if (!stack.length) return undefined;
    let current: Obj | undefined = owner;
    for (const i of stack) {
      if (!Number.isInteger(i) || i < 0 || !current) return undefined;
      current = children(current)[i];
    }
    return current;
  };
  const visit = (value: unknown, path: string, molecular = false, requireCoord = false): void => {
    if (!object(value) || typeof value.__type__ !== "string" || !value.__type__.startsWith("Kekule.")) fail(path, "需要原生 Kekule 对象.");
    const v = value as Obj;
    instances.push({ value: v, path });
    if (v.id !== undefined) {
      if (typeof v.id !== "string" || !v.id.trim()) fail(path, "id 必须是非空字符串.");
      if (ids.has(v.id)) fail(path, `重复场景对象 id / duplicate instance id: ${v.id}`);
      ids.set(v.id, v);
    }
    // Native coordPos2D is a numeric enum, NOT a coordinate dictionary.
    if (v.coordPos2D !== undefined && !Number.isFinite(v.coordPos2D)) fail(path, "coordPos2D 必须是有限数值.");
    if ((requireCoord || v.coord2D !== undefined) &&
        (!object(v.coord2D) || !Number.isFinite(v.coord2D.x) || !Number.isFinite(v.coord2D.y))) fail(path, "coord2D 需要有限 x/y 数值.");
    if (v.__type__ === "Kekule.TextBlock") {
      if (!physicalCondition(v.text)) fail(path, "TextBlock 仅允许短物理条件或短试剂/化学标签；禁止文字方程、长说明、标题、模型名或 captions. 请使用原生化学对象.");
    } else if (v.text !== undefined) {
      fail(path, "场景文字仅允许物理条件 TextBlock 或原生化学标签.");
    }
    const checkChemicalLabel = (text: string): void => {
      if (text.length > 60 || /[\r\n。！？!?]/u.test(text) || /\b(?:step|product|reactant|model|caption|explanation)\b|步骤|产物|模型|说明/iu.test(text)) fail(path, "化学标签不能包含标题或长篇说明.");
      if (!molecular && v.__type__ !== "Kekule.Molecule" && v.__type__ !== "Kekule.SubGroup") fail(path, "化学标签必须属于原生化学对象.");
    };
    // Kekule 1.0.4 renders the string fallback even when a RichText label is present.
    // Check both independently so neither field can hide a prose caption in the other.
    const plainLabel = v.renderOptions?.customLabel;
    if (plainLabel !== undefined) {
      if (typeof plainLabel !== "string") fail(path, "customLabel 必须是短化学标签字符串.");
      checkChemicalLabel(plainLabel);
    }
    const label = v.renderOptions?.customRtLabel;
    if (label !== undefined) {
      if (!object(label)) fail(path, "customRtLabel 必须是原生 RichText 对象，不是字符串.");
      const labelTexts: string[] = [];
      const readLabel = (part: unknown): void => {
        if (!object(part)) return;
        if (typeof part.text === "string") labelTexts.push(part.text);
        if (Array.isArray(part.items)) part.items.forEach(readLabel);
      };
      readLabel(label);
      checkChemicalLabel(labelTexts.join(""));
    }
    const inMolecule = molecular || v.__type__ === "Kekule.Molecule" || v.__type__ === "Kekule.SubGroup";
    if (inMolecule && v.__type__ === "Kekule.Atom") {
      if (typeof v.isotopeId !== "string" || !/^(?:\d+)?[A-Z][a-z]?(?:\d+)?$/.test(v.isotopeId)) fail(path, "真实原子需要 isotopeId.");
      atoms++;
    }
    if (v.ctab !== undefined) {
      const c = v.ctab;
      if (!object(c) || c.__type__ !== "Kekule.StructureConnectionTable" || !Array.isArray(c.nodes) || !Array.isArray(c.connectors)) fail(path, "ctab 需要原生 nodes/connectors 数组.");
      c.nodes.forEach((n: unknown, i: number) => visit(n, `${path}.ctab.nodes[${i}]`, inMolecule, true));
      c.connectors.forEach((b: unknown, i: number) => visit(b, `${path}.ctab.connectors[${i}]`, inMolecule));
      if (c.anchorNodes !== undefined && (!Array.isArray(c.anchorNodes) || c.anchorNodes.some((i: unknown) => !Number.isInteger(i) || (i as number) < 0 || (i as number) >= c.nodes.length))) fail(path, "anchorNodes 索引无效.");
      c.connectors.forEach((b: Obj, i: number) => {
        if (!Array.isArray(b.connectedObjs) || b.connectedObjs.length < 2 ||
            b.connectedObjs.some((r: unknown) => !resolve(v, r) || resolve(v, r) === b)) fail(`${path}.ctab.connectors[${i}]`, "connectedObjs 索引无效（支持原生嵌套索引）.");
      });
    } else if (v.__type__ === "Kekule.SubGroup" || v.__type__ === "Kekule.Molecule") {
      // Genuine native formula-only reagent labels exist; these do not count as graphs.
      if (!object(v.formula) || v.formula.__type__ !== "Kekule.MolecularFormula" || !Array.isArray(v.formula.sections) || !v.formula.sections.length) fail(path, "化学对象缺少真实 ctab 或原生 formula.");
    }
    if (v.children !== undefined) {
      if (!object(v.children) || v.children.__type__ !== "Kekule.ChemObjList" || !Array.isArray(v.children.items)) fail(path, "children 必须是原生 ChemObjList.");
      visit(v.children, `${path}.children`, inMolecule);
    }
    if (v.__type__ === "Kekule.ChemObjList") {
      if (!Array.isArray(v.items)) fail(path, "items 必须是数组.");
      v.items.forEach((item: unknown, i: number) => visit(item, `${path}.items[${i}]`, inMolecule));
    }
  };
  // root and its list are real instances too; ctab/formula metadata are not.
  visit(doc, "$");
  visit(doc.root, "root");
  // A real molecular graph may have no edges: methane, a single ion or an ionic salt.
  // Missing chemistry cannot be inferred from bond count; validate any present connectors above.
  if (!atoms) fail("root.children.items", "必须包含非空真实分子原子图；纯 TextBlock、标签或箭头不是分子图.");
  for (const { value, path } of instances) {
    for (const key of ["donor", "receptor", "coordStickTarget"]) {
      const ref = value[key];
      if (ref === undefined || ref === null) continue;
      if (typeof ref === "string" && ref.startsWith("@")) {
        let indices: unknown;
        try { indices = JSON.parse(ref.slice(1)); } catch { fail(path, `${key} 原生引用格式无效.`); }
        if (!Array.isArray(indices) || !resolve(doc, indices)) fail(path, `${key} 引用不存在.`);
      } else if (object(ref) && typeof ref.id === "string") {
        const target = ids.get(ref.id);
        if (!target || target.__type__ !== ref.__type__) fail(path, `${key} 内联引用找不到真实场景对象.`);
      } else fail(path, `${key} 不是支持的原生对象引用.`);
    }
  }
}
