import { ChemParseError, loadKekule, parseChem, saveKcj } from "./chem";
import { physicalCondition, validateBoardKcj } from "./validateBoardKcj";
import reactionArrow from "../skills/templates/organic-mechanism/reaction-arrow.json";

/** Display-route input, not a mechanism: no electron-flow inference is performed. */
export interface SchemeReagentStructure { label: string; smiles: string }
export interface SchemeRouteStep {
  reactants: string[];
  products: string[];
  reagents?: string[];
  reagentStructures?: SchemeReagentStructure[];
  conditions?: string;
  note?: string;
}
export interface SchemeRoute { steps: SchemeRouteStep[]; title?: string }

// Deliberately explicit: formula-looking free text is NOT a formula parser.
const ALIASES: Readonly<Record<string, string>> = Object.freeze({
  EtONa: "CC[O-].[Na+]", NaOEt: "CC[O-].[Na+]",
  "H+": "[H+]", "H3O+": "[OH3+]", HCl: "Cl", HBr: "Br",
  H2O: "O", EtOH: "CCO", MeOH: "CO", NaOH: "[Na+].[OH-]",
  KOH: "[K+].[OH-]", Br2: "BrBr", Cl2: "ClCl", I2: "II",
  NaCl: "[Na+].[Cl-]", NaBr: "[Na+].[Br-]", NaH: "[Na+].[H-]",
  NaNH2: "[Na+].[NH2-]", H2SO4: "OS(=O)(=O)O", HNO3: "O[N+](=O)[O-]",
  NH3: "N", H2: "[H][H]", O2: "O=O", CO2: "O=C=O",
  THF: "C1CCOC1", DMSO: "CS(C)=O", CH2Cl2: "ClCCl",
});

/** Legacy combined labels only; never split a real stereochemical SMILES. */
function aliasSmiles(label: string): string | undefined {
  if (Object.hasOwn(ALIASES, label)) return ALIASES[label];
  const parts = label.split("/").map(part => part.trim());
  if (parts.length > 1 && parts.every(part => part.length > 0 && Object.hasOwn(ALIASES, part))) {
    return parts.map(part => ALIASES[part]).join(".");
  }
  return undefined;
}

function fail(message: string): never { throw new ChemParseError(message); }

function strings(value: unknown, where: string, nonempty = false): string[] {
  if (!Array.isArray(value) || (nonempty && !value.length)) fail(`${where} 必须是${nonempty ? "非空" : ""} SMILES 字符串数组。`);
  return value.map((s, i) => {
    if (typeof s !== "string" || !s.trim()) fail(`${where}[${i}] 不能为空。`);
    return s.trim();
  });
}

function reagentLabelKey(label: string): string {
  const normalized = label.normalize("NFKC").replace(/\s*\/\s*/g, "/");
  return aliasSmiles(normalized) ?? normalized;
}

/** Structured reagents own the board; redundant legacy labels must not add unrepresented chemistry. */
export function parseSchemeRoute(raw: string): SchemeRoute {
  let input: any;
  try { input = JSON.parse(raw.replace(/^\uFEFF/, "").trim()); }
  catch { return fail("scheme 不是合法 JSON。"); }
  if (!input || !Array.isArray(input.steps) || !input.steps.length) fail("scheme.steps 必须包含至少一个反应步骤。");
  const steps = input.steps.map((step: any, i: number): SchemeRouteStep => {
    const where = `steps[${i}]`;
    if (!step || typeof step !== "object" || Array.isArray(step)) fail(`${where} 必须是对象。`);
    const reactants = strings(step.reactants, `${where}.reactants`, true);
    const products = strings(step.products, `${where}.products`, true);
    const reagents = step.reagents === undefined ? undefined : strings(step.reagents, `${where}.reagents`);
    let reagentStructures: SchemeReagentStructure[] | undefined;
    if (step.reagentStructures !== undefined) {
      if (!Array.isArray(step.reagentStructures)) fail(`${where}.reagentStructures 必须是 {label, smiles} 数组。`);
      const structured: SchemeReagentStructure[] = step.reagentStructures.map((r: any, j: number) => {
        if (!r || typeof r.label !== "string" || !r.label.trim() || r.label.trim().length > 60 || /[\r\n]/.test(r.label) || typeof r.smiles !== "string" || !r.smiles.trim()) {
          fail(`${where}.reagentStructures[${j}] 需要短 label 和有效 smiles。`);
        }
        return { label: r.label.trim(), smiles: r.smiles.trim() };
      });
      reagentStructures = structured;
      const labels = new Set(structured.map((entry) => reagentLabelKey(entry.label)));
      const missing = reagents?.find((label) => !labels.has(reagentLabelKey(label)));
      if (missing !== undefined) {
        fail(`第 ${i + 1} 步：试剂「${missing}」没有对应结构。请补齐 reagentStructures 后再导入。`);
      }
    }
    if (step.conditions !== undefined && typeof step.conditions !== "string") {
      fail(`${where}.conditions 必须是文字。`);
    }
    return { reactants, products, reagents, reagentStructures, conditions: step.conditions?.trim() };
  });
  // title/note are intentionally NOT copied into the native canvas.
  return { steps };
}

type Native = Record<string, any>;
type Molecule = { native: Native; width: number; height: number };
const coord = (x: number, y: number) => ({ x, y, __type__: "object" });
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

/** Translation/uniform scaling only: wedge bonds, charges, isotopes and node indices are untouched. */
function normalize(native: Native): Molecule {
  const nodes: Native[] = native.ctab?.nodes || [];
  const bonds: Native[] = native.ctab?.connectors || [];
  if (!nodes.length || nodes.some(n => !Number.isFinite(n.coord2D?.x) || !Number.isFinite(n.coord2D?.y))) {
    fail("SMILES 未生成完整二维坐标，无法安全排版。");
  }
  const lengths = bonds.map(b => {
    const [a, c] = b.connectedObjs || [];
    return nodes[a] && nodes[c] ? Math.hypot(nodes[a].coord2D.x - nodes[c].coord2D.x, nodes[a].coord2D.y - nodes[c].coord2D.y) : 0;
  }).filter(n => n > 0.001).sort((a, b) => a - b);
  const scale = lengths.length ? 1 / lengths[Math.floor(lengths.length / 2)] : 1;
  for (const n of nodes) n.coord2D = coord(n.coord2D.x * scale, n.coord2D.y * scale);
  // Pack disconnected ions/components, preserving every atom and all intracomponent geometry.
  const adjacent = nodes.map(() => [] as number[]);
  for (const b of bonds) {
    const connected: number[] = b.connectedObjs || [];
    for (const a of connected) for (const c of connected) if (a !== c) adjacent[a]?.push(c);
  }
  const seen = new Set<number>();
  let right = 0;
  let height = 0;
  for (let start = 0; start < nodes.length; start++) {
    if (seen.has(start)) continue;
    const component: number[] = [];
    const pending = [start];
    while (pending.length) {
      const i = pending.pop()!;
      if (seen.has(i)) continue;
      seen.add(i); component.push(i);
      for (const next of adjacent[i]) if (!seen.has(next)) pending.push(next);
    }
    const xs = component.map(i => nodes[i].coord2D.x);
    const ys = component.map(i => nodes[i].coord2D.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    for (const i of component) {
      nodes[i].coord2D.x += right + 0.45 - minX;
      nodes[i].coord2D.y -= (minY + maxY) / 2;
    }
    right += maxX - minX + 0.9 + 0.3;
    height = Math.max(height, maxY - minY + 0.9);
  }
  delete native.coord2D; // parsed mol atom coordinates are local; avoid double translation
  delete native.coord3D;
  delete native.info; // OCL molfile timestamps/generator are irrelevant to the drawing
  return { native, width: right - 0.3, height };
}

function collapsed(mol: Molecule, label: string): Molecule {
  // Same native Molecule -> collapsed SubGroup pattern as EtONa-reagent.json.
  // Crucially the subgroup ctab is the PROVIDED parsed graph, never a relabelled template graph.
  // The collapsed symbol exposes the exact net graph charge. Atom-local charges
  // remain authoritative; no atom or bond is changed to repair runtime formula bugs.
  const charge = mol.native.ctab.nodes.reduce((sum: number, node: Native) => sum + (node.charge || 0), 0);
  // Native renderer appends aggregate charge as a superscript. Remove only an
  // already supplied matching terminal charge, never chemistry or annotation text.
  const suffix = charge === 1 ? /[+⁺]$/ : charge === -1 ? /[-−⁻]$/
    : charge > 1 ? new RegExp(`${charge}\\+$`) : charge < -1 ? new RegExp(`${-charge}[-−]$`) : null;
  const coreLabel = suffix ? label.replace(suffix, "") : label;
  const group: Native = {
    __type__: "Kekule.SubGroup", coordPos2D: 0, coordPos3D: 0,
    coord2D: coord(0, 0), charge,
    // 1.0.5 understands the native RichText option; vendor 1.0.4 reads only
    // customLabel in getDisplayRichText. Retain both native options for compatibility.
    renderOptions: { expanded: false, customLabel: coreLabel, customRtLabel: { text: coreLabel, __type__: "object" }, __type__: "object" },
    ctab: mol.native.ctab,
  };
  group.ctab.anchorNodes = [0];
  const native = {
    __type__: "Kekule.Molecule", coordPos2D: 0, coordPos3D: 0, charge: 0,
    renderOptions: { expanded: true, __type__: "object" },
    ctab: { __type__: "Kekule.StructureConnectionTable", nodes: [group], anchorNodes: [], connectors: [] },
  };
  return { native, width: Math.max(1, [...label].length * 0.3 + 0.35), height: 0.65 };
}

/**
 * Convert the SAME display SMILES into an editable native route. Uses parseChem's OCL
 * coordinates, no model/network. Identical adjacent product/reactant arrays share a stage;
 * other transitions start a separate row, rather than inventing an implicit reaction.
 * Geometry uses padded atom extents, not a renderer's font metrics. Long routes remain wide.
 */
export async function schemeToKcj(raw: string, onSkippedConditions?: (steps: number[]) => void): Promise<string> {
  const route = parseSchemeRoute(raw);
  const skippedConditions = new Set<number>();
  const K = await loadKekule();
  const OCL = await import("openchemlib");
  const space = new K.ChemSpace();
  const resources = new Set<any>([space]);
  let serial = 0;
  const identify = (value: any) => {
    if (!value || typeof value !== "object") return;
    if (typeof value.__type__ === "string" && value.__type__.startsWith("Kekule.")) value.id = `scheme_${++serial}`;
    for (const child of Object.values(value)) {
      if (Array.isArray(child)) child.forEach(identify);
      else if (child && typeof child === "object") identify(child);
    }
  };
  const add = (native: Native) => {
    identify(native);
    const obj = K.IO.loadFormatData(JSON.stringify(native), "Kekule-JSON");
    if (!obj) fail("原生 KCJ 对象构造失败。");
    resources.add(obj);
    space.appendChild(obj);
  };
  const molecule = async (smiles: string, context: string): Promise<Molecule> => {
    let parsed: any;
    try {
      parsed = (await parseChem("smiles", smiles)).obj;
      resources.add(parsed);
      return normalize(JSON.parse(saveKcj(parsed)));
    } catch (e) {
      throw new ChemParseError(`${context}: 无法解析 SMILES「${smiles}」。`, (e as Error).message);
    }
  };
  const canonical = (smiles: string) => {
    const m = OCL.Molecule.fromSmiles(smiles);
    if (!m || !m.getAllAtoms()) fail("SMILES 中没有原子。");
    return m.getIDCode();
  };
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((s, i) => s === b[i]);
  // Sequential parsing means a rejected SMILES cannot leave a still-running sibling
  // parse allocating objects after the finally block has already released resources.
  const molecules = async (smiles: string[], context: string) => {
    const result: Molecule[] = [];
    for (const s of smiles) result.push(await molecule(s, context));
    return result;
  };
  const place = (mols: Molecule[], left: number, y: number) => {
    for (const mol of mols) {
      const native = clone(mol.native);
      native.coord2D = coord(left, y);
      add(native);
      left += mol.width + 0.6;
    }
    return left - 0.6;
  };
  try {
    const prepared: { step: SchemeRouteStep; reactants: Molecule[]; products: Molecule[]; reagents: Molecule[]; reuse: boolean }[] = [];
    for (let i = 0; i < route.steps.length; i++) {
      const step = { ...route.steps[i] };
      const reuse = i > 0 && same(route.steps[i - 1].products, step.reactants);
      const reactants = reuse ? prepared[i - 1].products : await molecules(step.reactants, `步骤 ${i + 1} 反应物`);
      const products = await molecules(step.products, `步骤 ${i + 1} 产物`);
      const entries = [...(step.reagentStructures ?? (step.reagents || []).map(label => ({ label, smiles: aliasSmiles(label) || label })))];
      // Legacy conditions may contain chemical solvent/reagent tokens. Promote only
      // exact explicit aliases, never guessed names or slash-separated stereo SMILES.
      if (step.conditions) {
        let physical = "";
        for (const token of step.conditions.split(/[,，;；\r\n]+/).map(s => s.trim()).filter(Boolean)) {
          if (Object.hasOwn(ALIASES, token)) {
            if (!entries.some(entry => entry.label === token)) entries.push({ label: token, smiles: ALIASES[token] });
            continue;
          }
          const combined = physical ? `${physical}, ${token}` : token;
          if (physicalCondition(combined, false)) physical = combined;
          else skippedConditions.add(i + 1);
        }
        step.conditions = physical || undefined;
      }
      const reagents: Molecule[] = [];
      for (const entry of entries) {
        const alias = aliasSmiles(entry.label);
        try {
          const actual = canonical(entry.smiles);
          if (alias && actual !== canonical(alias)) fail(`试剂标签「${entry.label}」与提供的 SMILES 化学结构不一致。`);
        } catch (e) {
          throw new ChemParseError(`步骤 ${i + 1} 试剂「${entry.label}」无法确认：请使用 reagentStructures: [{label: "${entry.label}", smiles: "有效 SMILES"}] 提供真实结构。`, (e as Error).message);
        }
        if (entry.label.length > 60 || /[\r\n]/.test(entry.label)) fail("试剂标签过长；请使用 reagentStructures 提供简短 label 和完整 smiles。");
        reagents.push(collapsed(await molecule(entry.smiles, `步骤 ${i + 1} 试剂 ${entry.label}`), entry.label));
      }
      prepared.push({ step, reactants, products, reagents, reuse });
    }
    // Contiguous shared-stage runs form compact horizontal rows.
    let baseline = 0;
    let previousBottom = 0;
    for (let start = 0; start < prepared.length;) {
      let end = start + 1;
      while (end < prepared.length && prepared[end].reuse) end++;
      const run = prepared.slice(start, end);
      const halfHeight = Math.max(...run.flatMap(p => [...p.reactants, ...p.products].map(m => m.height / 2)));
      const top = Math.max(halfHeight, ...run.map(p => 1 + p.reagents.length * 0.85 + (p.step.conditions ? 0.8 : 0)));
      if (start > 0) baseline = previousBottom - 1.4 - top;
      let x = place(run[0].reactants, 0, baseline);
      for (const p of run) {
        const labelWidth = Math.max(0, ...p.reagents.map(m => m.width), p.step.conditions ? [...p.step.conditions].length * 0.28 + 0.4 : 0);
        const arrowLength = Math.max(1.8, labelWidth + 0.3);
        const tail = x + 0.2; // 0.45 atom-label padding + 0.2 clearance = 0.65 bond units
        const arrow: Native = clone(reactionArrow);
        arrow.coord2D = coord(tail, baseline);
        arrow.ctab.nodes[1].coord2D = coord(arrowLength, 0);
        arrow.ctab.nodes[1].coord3D = { x: arrowLength, y: 0, z: 0, __type__: "object" };
        arrow.ctab.connectors[0].pathParams.lineLength = arrowLength;
        add(arrow);
        let labelY = baseline + 0.9;
        for (const reagent of p.reagents) {
          // A collapsed subgroup's coordinate is its label anchor (center), not a left bbox.
          const native = clone(reagent.native);
          native.coord2D = coord(tail + arrowLength / 2, labelY);
          add(native);
          labelY += 0.85;
        }
        if (p.step.conditions) {
          add({ __type__: "Kekule.TextBlock", coordPos2D: 21, coordPos3D: 0,
            coord2D: coord(tail + (arrowLength - (labelWidth - 0.4)) / 2, labelY + 0.25), text: p.step.conditions });
        }
        x = place(p.products, tail + arrowLength + 0.2, baseline);
      }
      previousBottom = baseline - halfHeight;
      start = end;
    }
    // Let native runtime serialize the ChemSpace hierarchy and all connector references.
    const result = saveKcj(space);
    if (!result) fail("KCJ 序列化失败。");
    validateBoardKcj(result);
    if (skippedConditions.size) onSkippedConditions?.([...skippedConditions]);
    return result;
  } finally {
    // All objects are detached, never editor-owned. ChemSpace.finalize does not
    // finalize its scene children in 1.0.4: release those explicitly before the space.
    for (const resource of [...resources].reverse()) resource.finalize?.();
  }
}
