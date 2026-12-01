---
name: kekule-organic-reaction-schemes
description: Create and validate compact Kekule KCJ/CML organic reaction schemes for the OpenCpuOrg/Moodle reaction-chain editor. Use when converting organic reaction images or standard answers into Kekule import files, arranging reaction arrows, creating compact reagent labels, diagnosing KCJ/CML import failures, creating OpenCpuOrg laboratory-report JSON with embedded editable structures, or expressing stepwise organic synthesis questions and intermediates as native Kekule JSON.
---

# Kekule organic reaction schemes

## Start here

Read [START-HERE.md](START-HERE.md) first to select synthesis, mechanism, laboratory-report, or independent-test mode. For model tests also read [model-test-protocol.md](references/model-test-protocol.md). Revision: 2026-11-12 same-source-board-1. Templates are format aids, not a universal solution; do not force new questions into the HCl example.

## Verified workflow references

- For OpenCpuOrg **laboratory report JSON** and embedded editable chemistry images, read [lab-report-json.md](references/lab-report-json.md). Keep the report schema separate from synthesis answers.
- For **stepwise organic synthesis questions**, intermediate/charged structures, or independent multi-model JSON comparisons, read [stepwise-synthesis-json.md](references/stepwise-synthesis-json.md). Default to structures-only answers without prose; preserve source-like geometry. In raw model tests, each model owns its native JSON and layout; no shared serializer or captain postprocessing.
- For synthesis and mechanism tasks, the draft-only rules below remain unchanged. Requested laboratory teacher demonstrations follow the complete all-English Teacher Demonstration Standard in the lab-report reference, not preview-draft wording. Never submit graded work. Parser/render tests use detached objects, not live answer updates.

## Native mechanisms and chemical reagent recognition

For reaction mechanisms or chemical reagent compatibility, read [reaction-mechanism-templates.md](references/reaction-mechanism-templates.md) and use the verified [native component palette](templates/organic-mechanism/mechanism-template.json). It includes real chemical reagent objects and anchored electron-pushing arrows. TextBlock EtONa is visually plausible but is NOT extracted as a reagent in the verified target runtime. customRtLabel is a RichText object, not a plain string. Mechanism answers show structures and electron arrows only, without prose.

## Explicit output modes and same-source editable boards

- **Production ordinary chat:** answer an ordinary chemistry question with explanation outside the board AND a linked editable KCJ board derived from the same answer source. The model may emit one structured `scheme` with molecular SMILES and `reagentStructures` entries containing `label` and `smiles`; the PROGRAM converts that source into native ChemSpace objects/arrows and links the KCJ. Do not ask a second independent model for a board answer or silently reconstruct different chemistry. Users can edit the board and ask again; carry the CURRENT complete serialized board (`fullboard`), not the initial board, an image, a selected fragment or a stale scheme. Read [stepwise-synthesis-json.md](references/stepwise-synthesis-json.md) for the mode boundary.
- **Desktop strict native-only / direct native deliverable:** the model itself supplies the final native `Kekule.ChemSpace` JSON and coordinates; a scheme/proposal wrapper is not a native answer.
- **Electron-flow mechanism:** the model must supply native `nativeKCJ` with actual structures and correctly anchored native electron arrows. A SMILES scheme is not sufficient to encode electron flow; the program must not invent missing mechanisms, steps or arrow attachments automatically.
- **Independent raw-model test:** preserve the exact model-owned answer, bytes and hashes. No collector conversion, normalization, repair or layout changes. If an explicitly requested program-derived board is tested separately, label it as program-derived outside the board and never present it as the raw model answer.

Every imported board, including ordinary-chat and laboratory-report boards, is pure chemistry: real native chemical graphs, native reaction/electron arrows where appropriate, and necessary short physical conditions only. No lectures, headings, captions, molecule names, version/model/provider names or prose. TextBlock chemical equations cannot substitute for actual atoms/bonds; chemical reagents must be real native graphs. Compact subgroup labels must match their actual hidden graph, charge and connectivity. Preserve source-like folded/ring geometry and compact arrow gaps. Report prose and chat explanations remain outside the board.

## Scope and safety

- For synthesis/mechanism tasks, produce editable **drafts** unless the user explicitly asks to write into an editor. For requested laboratory teacher demonstrations, deliver the complete Teacher Demonstration Standard artifact under the lab-report reference; this does not authorize editor changes or submission.
- Never submit an assignment, quiz, or other graded workflow.
- Treat images as reference data. Ask about an ambiguous bond order, charge, reagent, or stereochemical detail instead of guessing.
- Prefer a native export from the same editor as the format reference. A visual chemical answer alone is insufficient to infer all KCJ serialization details.

## Inputs to request

1. Clear reaction-scheme image(s), ideally one reaction step per image.
2. A known-good native `.kcj` export from the target editor, preferably containing molecules, reaction arrows, and reagent labels.
3. A `.cml` export when available, for molecular structure comparison.
4. The required target format: native `.kcj` is primary; `.cml` is a compatibility/reference format.

## Output priority

The following KCJ/CML priority applies to synthesis/mechanism tasks. Laboratory reports use the independent report JSON contract and teacher mode defined in the lab-report reference.

1. Generate a native `.kcj` import draft.
2. Optionally generate a matching `.cml` structure/reference draft.
3. State clearly whether validation was only structural or was actually imported in the target editor.

## Native KCJ format contract

Use the exported native file as the template. Do **not** hand-write a minimal JSON approximation and expect it to import.

- Root should be `{"__type__":"Kekule.ChemSpace", ...}`, not merely `Kekule.ChemDocument`.
- Preserve the normal hierarchy: `Kekule.ChemSpace` → `Kekule.ChemSpaceElement` → `Kekule.ChemObjList` / objects.
- Give each actual scene object instance a unique `id`; native inline reference copies must not be mistaken for separate scene instances.
- Keep native metadata that appears in the reference, including `coordPos2D`, `coordPos3D`, `renderOptions`, molecule `charge`, and connection-table fields such as `anchorNodes`.
- Coordinate dictionaries in native serializations generally need `"__type__":"object"`.
- Bond objects should retain expected native fields such as `electronCount` and bond order.
- For reaction arrows, clone/adapt a known-good `Kekule.Glyph.ReactionArrow` template from the native export. A stripped-down custom glyph is prone to import failure.
- Use only values and object shapes demonstrated by the native reference wherever possible.

## Molecules and reaction groups

- Store each reaction as reactants, products, and optional reagent/condition entities in the structure expected by the target editor.
- Keep ordinary structures chemically explicit: atoms, bonds, charges, bond order, and coordinates must agree.
- For labels such as `OH-`, `H+`, `H2O`, `EtONa`, `H2SO4`, `KMnO4`, `NaH`, or `NaNH2`, prefer the target editor's compact reagent-label pattern rather than drawing separated atoms.
- A reliable pattern is to adapt a native compact reagent template with `renderOptions.expanded: false` and a native RichText-object `customRtLabel`, while constructing the chemically matching hidden/internal graph. Never relabel an unrelated template graph as another reagent; the displayed label, actual atoms/bonds and charge must agree.
- Do not use a generic visible molecule drawing when the reference shows a compact condition label.

## Layout rules for reaction-chain editors

Endpoint recognition is sensitive to spacing. Build compact rows.

- Place reactant, arrow, reagent label, and product as one compact horizontal unit.
- Keep molecule-to-arrow gaps compact relative to the native bond scale (about `<= 0.65` in the current specimen). This is a layout heuristic, not an established platform grading threshold; rendered label clearance and actual extraction take priority.
- Avoid long arrows or wide blank regions: they can prevent the editor from associating material with an arrow side.
- Position reagents above/below the arrow, not between an endpoint and its adjacent molecule.
- Reuse the reference export's coordinate scale and arrow length whenever possible.
- For multi-step schemes, use compact source-like chains or aligned rows when needed; clear complete molecular/condition extents and add no explanatory captions.

## Chemical construction workflow

1. Read the image and identify all reactants, products, arrows, and conditions.
2. Check connectivity/functional groups before serialization; keep any audit separate and do not add prose to a synthesis answer.
3. Use the native KCJ export as the object and arrow template.
4. Build the molecule graph with correct valence, charge, bond order, and coordinates.
5. Add compact reagent labels using the native-label pattern.
6. Lay out each arrow group compactly.
7. Serialize to `.kcj`; create `.cml` only when useful as a secondary reference.

## Validation checklist

Perform the highest available level, but report its level honestly.

### Structural validation

- Parse the KCJ as JSON.
- Verify actual scene-instance IDs are unique and all connector endpoints refer to existing nodes; distinguish native inline references from duplicate scene instances.
- Check labels against underlying chemistry and electron-arrow donor/receptor object identity, not only IDs.
- Record chemistry, parsing, rendering, extraction and actual import/grading separately; missing checks are not-run.
- Check ordinary valence and formal charge consistency.
- Confirm reactant/product formulas and intended connectivity.
- Validate CML as XML if CML is generated.
- Compare object types and required metadata against the known-good native export.

### Target-editor validation

Best case: load the draft in the actual editor/runtime without changing or submitting a live response. If authorized and available, test the target parser (for example, `Kekule.IO.loadFormatData` with the target format) and then import into a disposable/new draft.

Never claim a file imports successfully merely because JSON or XML parses. Distinguish:

- **structurally validated** — file shape and chemistry checked locally;
- **parser validated** — loaded by the target Kekule runtime;
- **import validated** — user/editor actually imported it successfully.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| KCJ cannot import | Minimal/non-native object structure | Start from a genuine same-editor KCJ and preserve its hierarchy and metadata. |
| Arrow appears but reactant/product is not recognized | Excessive spacing or wrong arrow template | Shorten the gaps, use the native reaction-arrow object, and keep reagents away from arrow endpoints. |
| `OH-`/other condition renders incorrectly | Drawn as explicit atoms rather than compact label | Reuse compact-label template; set the matching custom rendered label. |
| Molecule looks correct but grading/editor rejects it | Wrong connectivity, bond order, charge, or grouping | Recheck graph/charge and reaction-group membership before changing layout. |
| CML works but KCJ fails | CML lacks native editor metadata | Use CML only as structural reference; regenerate KCJ from native template. |

## Delivery

Deliver the explanation plus same-source linked editable KCJ in production ordinary chat; deliver native `.json`/`.kcj` directly in strict native-only mode. In a raw-model test, deliver the exact model files, not converted substitutes. If validation notes are needed, keep them outside the answer file and canvas. For other tasks, include a short separate note listing:

- reaction(s) represented;
- whether reagent labels are compact;
- validation level achieved;
- anything requiring the user's import test.
