# Native mechanisms and reusable templates

Verified target: OpenCpuOrg Kekule 1.0.5.26110400, 2026-11-11. Read this reference for reaction mechanisms, chemical condition recognition, or templates. See `../templates/organic-mechanism/template-index.json`.

## Answer contract
Only structures, necessary short chemical conditions, ordinary step arrows and electron-pushing arrows belong on the answer canvas. No explanation, headings, captions, model names or step numbering. Preserve the source ring/folded geometry and compact spacing. Show actual intermediate molecular graphs, localized charges and necessary explicit H. Do not substitute text formulas for molecular intermediates.

## Template selection
- `mechanism-template.json`: generic component palette, NOT a chemically meaningful reaction or finished answer. Contains ethene/H+ electron attachment and separate reagent/arrow components. Adapt chemistry and layout; remove unused palette objects.
- `EtONa-reagent.json`: collapsed SubGroup with real ethoxide + sodium ionic graph.
- `HCl-reagent.json`: native formula Molecule, not a TextBlock.
- `Cl-minus-reagent.json`: actual charged chlorine atom in a Molecule.
- `reaction-arrow.json`: native ordinary step arrow.
- `electron-attachment-example.json`: complete owner scene demonstrating anchored electron pair arrow. Preserve owner context.
- `HCl-mechanism-example.json`: solved example for 1-methylcyclohexene protonation, tertiary carbocation, then chloride attack. A learning example, not an independent test result.

## Chemical labels: visible text is not semantic recognition
Actual target reaction-chain extraction selects Molecule and ChemConditionSymbol, not TextBlock. A controlled same-layout probe found ordinary TextBlock EtONa visible but absent from extracted reagents; native chemical EtONa and HCl were extracted as reagents. This probe establishes object recognition, NOT chemical correctness of the probe transformation or grading acceptance.

Use real chemical entities for reagents. TextBlock is reserved for genuinely nonchemical physical conditions (temperature, irradiation, solvent annotation when not required as a chemical participant); it must not replace required reagent chemistry.

`renderOptions.customRtLabel` must be a native RichText object, e.g. `{"text":"EtONa","__type__":"object"}`, NOT a plain string. Use `Kekule.Render.RichTextUtils.createSection('EtONa')` when constructing with the runtime. Keep collapsed `expanded:false` and correct internal graph. Do not blindly parse `EtONa` as a formula: this runtime can interpret Et as a pseudoatom. The provided template retains O(-)-C-C and disconnected Na(+), correct hydrogens inferred from valence, O as subgroup anchor. Do not add a fictitious covalent O-Na bond.

## Electron-pushing arrows
Use native `Kekule.Glyph.ElectronPushingArrow`, electronCount=2 for an electron pair, arc connector `PathGlyphArcConnector` / pathType A, and native control point distanceToChord. Ordinary ReactionArrow denotes progression, not electron flow.

Runtime construction order:
1. Build donor bond/atom and acceptor atom in real molecule graphs.
2. Append molecules and electron arrow to the SAME ChemSpace owner.
3. Call arrow.setDonor(actualBondOrAtom), arrow.setReceptor(actualAtom).
4. Adjust arc control point curvature, then serialize the complete owner scene.
Attaching before assigning the same owner throws ChemError on the verified runtime.

Native `coordStickTarget` references are owner-index paths such as `@[0,2]`, NOT atom IDs. Recompute references when changing object order or topology. Never copy an isolated arrow and assume its anchors remain valid. Validate round-trip getDonor/getReceptor refer to the intended actual contained objects, and verify visible curved-arrow geometry separately.

For HCl addition: the first electron pair originates at the alkene pi bond and targets the proton; the second originates at Cl(-) and targets the carbocation carbon. If representing molecular H-Cl instead of separate H+/Cl(-), also represent H-Cl bond cleavage to chloride. Do not mix these representations and silently omit electrons. The bundled example uses separate ions as in the supplied reference.

## Validation and test integrity
JSON parse alone is insufficient. Prefer detached target-runtime parse/render, unique IDs, endpoint indices, electron count, native donor/receptor refs, valence/charge and reaction-chain extraction. Never change a live assessment response or submit it. Parser/render/extraction validation does NOT establish grading acceptance.

In unmodified model tests: each model writes its own final native JSON. Templates are input specimens, not a captain serializer. Preserve output bytes and hashes; no conversion, layout adjustment, step additions or repair after handoff. Record failures separately. When testing independence, explicitly exclude solved examples and other model answers; allow generic component templates only. State that this is template-guided generation, not a blind chemistry test.
