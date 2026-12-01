import type { EditorSeed } from "../types";
import { loadKekule, parseChem, saveKcj } from "./chem";
import { schemeToKcj } from "./schemeToKcj";
import { validateBoardKcj } from "./validateBoardKcj";

type SerializeOptions = { validate?: boolean };

function isNativeSpace(raw: string): boolean {
  try {
    const doc = JSON.parse(raw.replace(/^\uFEFF/, ""));
    return (
      doc?.__type__ === "Kekule.ChemSpace" &&
      doc?.root?.__type__ === "Kekule.ChemSpaceElement" &&
      doc?.root?.children?.__type__ === "Kekule.ChemObjList" &&
      Array.isArray(doc.root.children.items)
    );
  } catch {
    return false;
  }
}

/** Serialize a detached clone, never changing or reducing the live editor scene. */
export function serializeBoardKcj(
  obj: any,
  options: SerializeOptions = {},
): string {
  const K = window.Kekule;
  if (!K || !obj) throw new Error("画板结构尚未准备好。");
  let clone: any;
  let space: any;
  const finish = (raw: string): string => {
    if (!raw) throw new Error("这个结构没有可导出的原生 KCJ。");
    if (options.validate !== false) validateBoardKcj(raw);
    return raw;
  };
  try {
    // Most boards (including imported native KCJ) already serialize as a
    // complete ChemSpace. Keep that exact representation; re-wrapping it can
    // detach connector/root ownership and make a previously importable board
    // unexportable.
    clone = K.IO.loadFormatData(saveKcj(obj), "Kekule-JSON");
    if (clone instanceof K.ChemSpace) {
      const direct = saveKcj(clone);
      if (isNativeSpace(direct)) {
        try {
          return finish(direct);
        } catch {
          // Strict native validation can reject a legacy imported scene even
          // though Kekule itself can still open it; try the compatibility path.
        }
      }
    }

    // Compatibility path for a bare molecule / legacy object: rebuild a
    // detached ChemSpace around the child objects, then serialize that.
    space = new K.ChemSpace();
    if (clone instanceof K.ChemSpace) {
      const childCount = clone.getChildCount();
      for (let i = 0; i < childCount; i += 1) {
        space.appendChild(clone.getChildAt(i));
      }
    } else {
      space.appendChild(clone);
    }
    const wrapped = saveKcj(space);
    if (isNativeSpace(wrapped)) return finish(wrapped);
    return finish(wrapBareKcj(saveKcj(obj)));
  } finally {
    try { clone?.finalize(); } catch { /* Detached scene only. */ }
    try { space?.finalize(); } catch { /* Detached wrapper only. */ }
  }
}

function wrapBareKcj(raw: string): string {
  let doc: any;
  try {
    doc = JSON.parse(raw.replace(/^\uFEFF/, ""));
  } catch {
    return raw;
  }
  if (!doc || doc.__type__ === "Kekule.ChemSpace") return raw;
  return JSON.stringify({
    __type__: "Kekule.ChemSpace",
    root: {
      __type__: "Kekule.ChemSpaceElement",
      children: {
        __type__: "Kekule.ChemObjList",
        items: Array.isArray(doc) ? doc : [doc],
      },
    },
  });
}

/** Production conversion is explicit; independent model originals are never written. */
export const skippedConditionsNotice = (steps: number[]) =>
  `第 ${steps.join("、")} 步部分条件未写入画板，请查看路线原文。`;

export async function prepareBoardSeed(seed: EditorSeed, onSkippedConditions?: (steps: number[]) => void): Promise<EditorSeed> {
  if (seed.format === "kcj") {
    validateBoardKcj(seed.data);
    return seed;
  }
  if (seed.format === "scheme") {
    const data = await schemeToKcj(seed.data, onSkippedConditions);
    validateBoardKcj(data);
    return { ...seed, format: "kcj", data };
  }
  await loadKekule();
  const parsed = await parseChem(seed.format, seed.data);
  try {
    return { ...seed, format: "kcj", data: serializeBoardKcj(parsed.obj) };
  } finally {
    parsed.obj?.finalize();
  }
}
