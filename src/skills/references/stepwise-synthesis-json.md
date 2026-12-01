# Organic synthesis questions: structures only, native JSON

## Explicit modes — ordinary explanation is outside the pure-chemical board

- **Production ordinary chat:** an ordinary question receives an explanation AND a same-source linked editable KCJ board. The model may return one structured `scheme` containing molecular SMILES and `reagentStructures` entries with `label` and `smiles`. The PROGRAM constructs the native ChemSpace graph/arrows and linked KCJ from that same source; do not use a second independent model answer for the board. A label alone is not a reagent graph. Keep explanation outside the generated board.
- **Edit and ask again:** send the CURRENT complete serialized `fullboard` after edits as the chemical context for the follow-up, not the initial board, stale scheme, screenshot or selected fragment. Preserve edits and derive any revised explanation/board from the current chemistry; do not silently overwrite edits with an old source.
- **Desktop strict native-only / direct native output:** the model itself must generate complete native ChemSpace JSON and coordinates. A SMILES scheme or proposal wrapper is not the native answer.
- **Electron-flow mechanism:** require model-provided `nativeKCJ` with actual structures and correctly anchored native electron arrows. SMILES schemes cannot specify all native electron-flow bindings; the program must not invent missing arrows, attachments, steps or mechanisms.
- **Independent raw-model test:** the model-owned native output remains immutable. Any explicitly requested program-derived board test is separate, identified outside the canvas as program-derived and never represented as the raw model output.

Every imported board, including chat, synthesis, mechanism and laboratory-report boards, contains actual native molecular graphs, real intermediate structures and native arrows, plus only necessary short physical conditions. This board contract does not remove ordinary-chat explanation or normal all-English laboratory principle prose from their external fields.

Allowed visible content: skeletal molecules, bonds, element/charge/isotope labels, native graph-backed chemical abbreviations such as OEt/EtONa/EtOH/H3O+/Na+, necessary temperature/pressure, and actual chemical byproduct graphs when relevant. No molecule-name captions, model/provider/version names, headings, lectures, numbered step essays, 'starting material', 'intermediate', 'product', 'deprotonation', 'byproducts:', pKa explanations or validation notes. TextBlock chemical equations cannot substitute for actual atoms/bonds or native arrows. Do not hide prose inside native TextBlock objects either. External explanation, audit and provenance stay outside the board.

If intermediate steps are requested, depict the necessary structural states, not paragraphs about them. Don't merge distinct bond-changing and acid-base steps merely to shorten the picture. Resonance contributors are not automatically distinct reaction steps. Determine the mechanism from the task; don't invent a fixed number of intermediates, unspecified stereochemistry, heating or decarboxylation.

## Preserve the source drawing's visual identity

- Count actual skeletal vertices and track connectivity, methyl position, alkoxy groups, formal charge and ring size before plotting.
- Keep acyclic structures in the source's folded/U-shaped orientation when that is how the source presents them; don't automatically stretch them into long horizontal zigzags.
- Keep cyclic products and ring intermediates in a consistent polygon orientation matching the source. Put the same substituent on the same visual side whenever a chemically equivalent drawing permits it.
- Maintain a common bond scale, carbonyl direction, ring geometry and ester orientation across stages. Translation or rotation is allowed for layout; don't reflect a specified stereocentre or change the graph just to look similar.
- Use compact OEt-style abbreviations only via a known native compact-group pattern. If no verified abbreviation template is available, explicit ethoxy atoms are safer than fake isolated text or invalid atom names. Chemical reagents must use actual native atom/bond graphs, not TextBlock or label-only substitutes. Compact subgroup labels must match the real hidden graph, connectivity and charge; never relabel an unrelated graph. Short nonchemical physical conditions may use TextBlock; explanatory TextBlocks and TextBlock chemical equations are forbidden. Read reaction-mechanism-templates.md when chemical reagent recognition or electron arrows are involved.

## Quantified compact layout

Take the known native export's bond length as 1 reference unit unless it demonstrates another scale.

- Use native molecular bounding boxes (including heteroatom/charge labels), not the first or last atom's coordinate, to measure gaps.
- Typical arrow length: 1.5–2.5 reference units. Reactant-boundary → arrow-tail and arrow-head → product-boundary gaps should normally be 0.25–0.60 units (no greater than about 0.65 without a stated geometric reason). These are specimen-scale layout heuristics, not verified grading thresholds; use actual rendered extents and extraction checks.
- Conditions go above/below the arrow, close to it, not between a molecular endpoint and arrowhead. Keep a visible 0.3–0.6 unit separation between condition glyphs and nearby atoms/bonds; increase clearance locally if charge/ester labels need it.
- Prefer a compact left-to-right chain; wrap into aligned rows only when needed for readability. Avoid giant blank gaps, kilometre-long arrows, or a tall essay-shaped page.
- Rows must clear the full rendered molecular/condition extents; a fixed spacing that intersects a folded structure is not acceptable. Do not overlap rings, ester branches, charge marks or neighbouring stages.
- Use either absolute node coordinates in a molecule with no translation, or local coordinates plus one molecule translation. Do not apply both translations twice. Glyph endpoints are local to the glyph when the native template says so.
- Inspect extents and verify geometry before saving. If you lack a renderer, say so in a separate audit; don't claim visual validation.

## Native serialization — Desktop strict native-only and raw native tests

Read [native-kcj-format.md](native-kcj-format.md) and the appropriate generic components listed in [template guide](../templates/organic-mechanism/README.md). The older [native-example.kcj](../assets/native-example.kcj) is an optional historical specimen for production work, not a default independent-test input. Use the demonstrated ChemSpace hierarchy and native molecule/glyph shapes, unique actual scene-instance IDs (native inline references may repeat referenced IDs), coordinates and valid connector endpoint conventions. The example is a format specimen, not the answer; don't retain its chemistry or labels accidentally.

In Desktop strict native-only mode and independent raw native-answer tests, the model performing the task must itself generate the final native Kekule JSON, including every atom/bond/charge, molecule position, arrow and graph-backed reagent label. This rule does not prohibit the explicitly separate production ordinary-chat scheme-to-KCJ program path described above. It may write its own generator while working and check its own artifact before final handoff. Do not delegate native conversion or final layout to the captain, another model, a shared chemical serializer, or a postprocessor.

In these strict native-output modes, do not output a proposal wrapper `{states,steps,...}` or production `scheme` for somebody else to convert. Do not output a laboratory-report wrapper. The answer file itself must be valid JSON rooted at `__type__: Kekule.ChemSpace`, with `root` / ChemSpaceElement / ChemObjList / items as demonstrated by the native specimen. Do not wrap it in Markdown fences or explanatory text.

## Unmodified independent-model test mode

Read [model-test-protocol.md](model-test-protocol.md). Distinguish format-guided testing from image-to-answer testing; extra supplied chemistry must be recorded, not counted as independent inference. Use generic component assets only by default, not solved-example assets.

When the user says 'don't modify their answers':

1. Give every model the same skill revision, format specimen and problem transcription. Keep peer answers, previous mechanism solutions, captain validators and renderer code out of the input.
2. Each model writes its own final answer file to its assigned path. It must explicitly finish before collection. Self-authored generation/checking before handoff is part of that model's behaviour, not captain assistance; record this distinction if asked.
3. On collection, record a byte-level SHA-256 before any checks. The collector may parse/read but must not normalize, prettify, repair, resave, relabel, transform coordinates, add missing steps, strip text or reserialize the file.
4. Generate independent sidecar diagnostics only. A parser may create in-memory objects for testing/rendering, but never save its normalized representation over the raw answer. Viewer sizing/zoom for observation must not be mistaken for changing the native drawing.
5. Verify the original file hash again after checks. The delivered JSON must be the exact model-owned file. If invalid, deliver it as invalid with a separate finding, not a repaired answer.
6. No silent provider/model substitutions or copying another answer. A failed call produces a recorded failure, not a fabricated third file.

## Safety and validation boundaries

Never edit or submit a live graded answer. Use read-only source inspection and detached parser/viewer tests when authorized. Distinguish local structural checks, target-parser acceptance, detached rendering, live import, and chemical correctness. Do not claim one establishes all others. Explanations and validation notes, when requested, belong outside the answer file.
