# Organic laboratory report JSON and native structure insertion

Use for OpenCpuOrg laboratory reports, not synthesis-question answer wrappers. When a teacher demonstration is requested, deliver a complete all-English **Teacher Demonstration Standard**, not a preview draft. Keep normal explanatory English principle prose in the report fields; every embedded/imported chemical board separately obeys the pure-chemical native-board contract below. Ordinary chat provides explanation outside a same-source linked editable KCJ board as defined in [stepwise-synthesis-json.md](references/stepwise-synthesis-json.md).

## Teacher demonstration standard

- Write report title, headings, prose, table text, external figure captions and notes in English. Keep the default label unchanged: end only the experiment title with ` — Teacher Demonstration Standard`; do not add Version2, Draft, Preview or other status suffixes, or stamp this label into the board or every section.
- Provide substantive purpose, reaction principle, constants, reagent quantities, apparatus, numbered procedures, data treatment, calculations, discussion and conclusion. Explain the chemistry, workup, purification, expected observations and interpretation at a teacher-demonstration level rather than filling sections with caveats.
- Keep necessary experimental safety at the relevant operations: handling, addition, heating, ventilation, pressure control, quenching and waste segregation as applicable. Do not replace concrete precautions with repeated AI/platform limitations, defensive disclaimers or statements that the experiment cannot be implemented.
- Distinguish supplied actual observations and results from reference properties, expected observations and illustrative calculations using concise local labels. Preserve supplied actual values. Populate known reference constants with their source and applicable conditions; missing experimental results are not a reason to blank those constants.
- Do not invent student identity, experiment dates, measurements, isolated masses, yields or originality declarations. Leave absent actual-value cells blank and identify missing inputs once where needed. Put expected observations in clearly labeled text, not in cells presented as measured results. Give formulas and theoretical calculations from stated inputs; label any illustrative inputs/results explicitly and never present them as actual yield.
- Make the conclusion explain the reaction and evaluation criteria while stating only supported experimental outcomes. Use one brief missing-results note when necessary, not recurring draft warnings. A reference teaching procedure is not evidence of course approval.

## Installed examples

- [Complete English teacher example](templates/organic-lab/teacher-standard.json): ethyl acetoacetate, with reference constants and an actual PNG plus native editable chemistry. This is a teaching-format example, not a universal answer for other experiments.
- [Native blank report](templates/organic-lab/blank.json): exact empty schema, not the requested final report depth.
- API callers must send the relevant rule text and example content. Merely naming this skill or sending a local file path does not give a remote API access to it. Pixel bytes may be omitted only when the app deterministically renders PNG from the preserved native structure before export.

## Report contract

- Preserve the native export wrapper `{student, report, exportedAt}` and exact report field names: title, purpose, principle, constants, dosage, apparatus, procedures, data, productAppearance, calculations, discussion, conclusion, originalWork.
- constants rows: number, compound, MW, mp, bp, density, solubility, hazards, dataSource. dosage rows: number, name, formula, dosage, unit, note. procedures rows: number, procedures, observations.
- Number columns MW/mp/bp/density/dosage must contain a single numeric value or blank. Follow an actual export's types; observed exports use numeric strings and blank `""`. Never put units, ranges, approximate signs, HTML, or `"-"` in number cells. Keep concentration/pressure/temperature qualifiers in text, units in unit/header. Explain a reference range in dataSource or other text rather than silently converting it to a measured point value.
- Distinguish stated teaching-scale reagent quantities from amounts actually dispensed. Preserve supplied quantities and identify reference recipe quantities in note. Derive theoretical yield only when the quantity, concentration/purity and stoichiometry needed are available or explicitly stated as illustrative assumptions.
- Reference constants for pure substances do not characterize arbitrary solutions. Distinguish atmospheric boiling points from pressure-dependent distillation ranges. Use dataSource for concise provenance and conditions; do not invent citations or SDS checks.
- Keep normal substantive all-English principle prose and section structure in the report fields. The no-prose rule applies to the embedded chemical board, NOT to the surrounding laboratory-report prose.

## Pure-chemical embedded board and same-source editing

- Every embedded/imported board must be a real native `Kekule.ChemSpace` containing actual molecules/atoms/bonds, native reaction arrows and, where required, correctly anchored native electron arrows. Only necessary short physical conditions may be plain text. No lectures, titles/headings, molecule-name captions, numbered explanations, version/model/provider names or teacher-status labels inside the board.
- TextBlock chemical equations are not substitutes for real chemical objects/arrows. Chemical reagents must be native graphs. Compact subgroup `customRtLabel` displays must match the actual hidden graph, connectivity and charge, not an unrelated graph retained from a reagent template.
- Derive the report's board from the same chemical source as its prose. Production may use one structured `scheme` with molecular SMILES and `reagentStructures: [{label, smiles}]`, followed by PROGRAM construction of linked native KCJ; do not obtain a second independent model answer for the board. Desktop strict native-only still requires model-generated ChemSpace JSON. Electron-flow mechanisms require model-provided `nativeKCJ`; the program must not invent mechanisms or arrow bindings.
- Preserve editable native chemistry alongside the image. On edit-and-ask-again, carry the CURRENT complete serialized `fullboard`, not the initial board, stale scheme, screenshot or selected fragment. Keep explanations outside the board.
- Independent raw-model tests remain unmodified. An explicitly requested program-derived board test is a separate artifact/result labeled outside the board, never a replacement for the raw model answer.

## Native Kekule HTML and image compatibility

The following PNG/native-structure pattern was observed with a target Kekule 1.0.5.26090300 runtime using detached objects. It is a compatibility reference, not verification of a newly generated report or another runtime.

1. Build/parse a native ChemSpace; render with a detached Viewer2D. Do not attach a composer to an assessment answer.
2. Export PNG data URI and native data with `Kekule.IO.saveMimeData(obj, 'chemical/x-kekule-json')` when the runtime is available. Preserve valid existing native chemistry data when adapting a supplied export.
3. Generate the same image attributes as the platform: src, width, height, style, data-kekule-widget=Kekule.ChemWidget.Viewer, data-render-type, data-chem-obj, data-draw-options, data-predefined-setting=basic, data-auto-size, optional data-background-color.
4. Use DOM attribute setters or correct HTML attribute escaping for embedded JSON; do not concatenate unescaped quotes. Preserve chemistry data, not just pixels. PNG supplies the visual fallback; native data supplies editable chemistry.
5. SVG may supply a scalable illustration where supported, but an SVG or PNG alone is not an editable Kekule structure. Do not claim SVG support, native re-editing or successful import merely from image markup. Keep a target-compatible PNG/native combination when required by the export format.
6. Parse data-chem-obj back with loadFormatData when available; independently check molecular graphs/formulas and inspect the rendered output. Setting data attributes alone is not an import or re-edit test.
7. Preserve native glyphs. A visible arrow requires nonzero endArrowLength/endArrowWidth; do not settle for a line without a head.

Report only checks actually performed, briefly outside the report content: JSON/schema, chemistry, rendering, target parsing, re-editing and import are separate checks. Do not label compatibility as verified on the basis of static markup alone.

## Hazards

Read the actual target selector's complete text/value array for hazard selections. An observed 2026-11-11 template has 65 unique H-code choices and lacks H335/H336; this is a versioned snapshot, not a universal GHS list. Extract fresh options when the target changes. A historical file containing an unsupported code does not prove current UI support. If current selector options are unavailable, preserve supplied valid selections and do not invent supported choices.

Keep valid selected codes separate from actual-SDS completeness. Empty arrays mean no selected code, not no risk. Preserve applicable unsupported codes in concise English text, for example `H335: May cause respiratory irritation (not available in the target selector).` Never substitute a different code. Supplier/region/form/concentration-dependent codes require the actual SDS; do not add every possible code or claim full-SDS verification from search snippets. Retain operation-specific precautions in the procedures.

## No-submit boundary

Create the report artifact without submitting it. Editing/importing may trigger autosave; in the observed importer, Load immediately applies parsed data. Do not click Load, Done or call host update functions without explicit authorization; never submit or end an assessment attempt. Use detached objects for parser/render tests and keep validation notes outside the teaching report.
