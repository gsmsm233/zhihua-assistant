# Native KCJ format specimen and coordinate checks

The bundled assets/native-example.kcj is a genuine target-runtime serialization produced with Kekule 1.0.5.26090300 and subsequently parsed/rendered. It is an unrelated ethyl-acetoacetate format specimen, not a synthesis-question answer or mechanism. Keep its serialization conventions, not its chemical content or explanatory labels. Future target versions still require compatibility checks.

## Hierarchy

Native JSON root has `__type__: Kekule.ChemSpace`. Its `root` is a `Kekule.ChemSpaceElement`; `root.children` is `Kekule.ChemObjList`; drawable objects are in `root.children.items`. Preserve the other demonstrated root fields. Use unique ids for actual scene object instances. Native inline reference copies can repeat a referenced id; do not count them as independent scene instances. Check actual runtime object identity for donor/receptor bindings. Top-level object order is not a substitute for chemical connectivity.

## Molecule

Use `Kekule.Molecule`, charge, coordPos2D/coordPos3D, renderOptions and its native ctab object. ctab has nodes, anchorNodes, connectors and `__type__: Kekule.StructureConnectionTable`.

- Atoms: `Kekule.Atom`, unique id, isotopeId such as C or O, formal charge and native coordinate fields. coord2D has x, y, `__type__: object`.
- Bonds: `Kekule.Bond`, native bondType, bondOrder, electronCount=2*bondOrder, unique id, and connectedObjs.
- In this specimen, connectedObjs are **zero-based indices into that molecule's ctab.nodes**, not atom IDs. Recompute indices whenever node order changes. Never use another molecule's indices or instance IDs accidentally.
- Retain explicit charge localization and correct hydrogen/valence conventions. Charged carbon and oxygen have different allowed valences; a visually plausible formula string does not validate connectivity.
- If translating a molecule via coord2D while also adjusting atom coordinates, check the renderer's hierarchy: avoid double translation. The specimen uses absolute molecule-atom coordinates without an extra molecule translation.

## Reaction glyph

Copy the native `Kekule.Glyph.ReactionArrow` object shape from the specimen. Its ctab contains native PathGlyphNode endpoints and a PathGlyphConnector referencing their zero-based node indices. Glyph coord2D translates local endpoints. Keep pathType, native pathParams and reactionType.

A typical native normal arrow uses endArrowType=open, endArrowSide=0, lineCount=1, positive endArrowLength/endArrowWidth (the specimen uses 0.4/0.35), and local lineLength. Its two endpoints must agree with actual lineLength. If all you draw is a horizontal line, arrowhead geometry is incomplete even if parsing succeeds.

## Text

Use real Molecule/native chemical entities for reagents such as EtONa, EtOH, H3O+ and Na+. TextBlock is not included in the verified target reagent extraction; reserve it for nonchemical physical conditions such as -78 °C. Read reaction-mechanism-templates.md and use the provided native reagent/anchored electron-arrow templates. customRtLabel must be a native RichText object, never a plain string. Remove all specimen molecule-name labels. Do not place prose, model names, headings, labels like Step or Product, mechanism discussion or summaries on the answer canvas.

## Checks owned by the model

Before handoff: parse the file, ensure native hierarchy, unique actual scene-instance IDs, valid connector indices, valence/charges, and real intermediate graphs; calculate node extents and arrow-relative gaps. If you write a generator, it must produce the final JSON itself and be entirely your own task work, not a collector's repair service. A sidecar log or generator is optional; the requested final answer is the unwrapped native JSON.
