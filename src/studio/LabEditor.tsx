import { useEffect, useRef } from "react";
import { Plus, Trash2 } from "lucide-react";
import type {
  LabConstant,
  LabDosage,
  LabProcedure,
  LabReportBody,
  LabReportFile,
} from "./templates";

interface LabEditorProps {
  report: LabReportFile;
  onChange: (next: LabReportFile) => void;
  onFocusField: (label: string) => void;
}

const CONSTANT_HEADS = [
  "#",
  "Compound",
  "MW",
  "mp",
  "bp",
  "Density",
  "Solubility",
  "Hazards",
  "Source",
];

function RichTextField({
  value,
  rows,
  placeholder,
  onFocus,
  onChange,
}: {
  value: string;
  rows: number;
  placeholder: string;
  onFocus: () => void;
  onChange: (next: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || (document.activeElement && node.contains(document.activeElement))) return;
    if (node.innerHTML !== value) node.innerHTML = value;
  }, [value]);
  return (
    <div
      ref={ref}
      className="doc-rich"
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      style={{ minHeight: Math.max(54, rows * 21) }}
      onFocus={onFocus}
      onInput={(event) => onChange(event.currentTarget.innerHTML)}
      onBlur={(event) => onChange(event.currentTarget.innerHTML)}
    />
  );
}

export function LabEditor({ report, onChange, onFocusField }: LabEditorProps) {
  const body = report.report;

  const patchReport = (patch: Partial<LabReportBody>) => {
    onChange({ ...report, report: { ...body, ...patch } });
  };

  const patchStudent = (key: keyof typeof report.student, next: string) => {
    onChange({
      ...report,
      student: { ...report.student, [key]: next },
    });
  };

  const patchConstant = (
    index: number,
    field: keyof LabConstant,
    next: string | number | string[],
  ) => {
    const rows = body.constants.map((row, i) =>
      i === index ? { ...row, [field]: next } : row,
    );
    patchReport({ constants: rows });
  };

  const patchDosage = (
    index: number,
    field: keyof LabDosage,
    next: string | number,
  ) => {
    const rows = body.dosage.map((row, i) =>
      i === index ? { ...row, [field]: next } : row,
    );
    patchReport({ dosage: rows });
  };

  const patchProcedure = (
    index: number,
    field: keyof LabProcedure,
    next: string | number,
  ) => {
    const rows = body.procedures.map((row, i) =>
      i === index ? { ...row, [field]: next } : row,
    );
    patchReport({ procedures: rows });
  };

  const addConstant = () => {
    patchReport({
      constants: [
        ...body.constants,
        {
          number: body.constants.length + 1,
          compound: "",
          MW: "",
          mp: "",
          bp: "",
          density: "",
          solubility: "",
          hazards: [],
          dataSource: "",
        },
      ],
    });
  };

  const addDosage = () => {
    patchReport({
      dosage: [
        ...body.dosage,
        {
          number: body.dosage.length + 1,
          name: "",
          formula: "",
          dosage: "",
          unit: "",
          note: "",
        },
      ],
    });
  };

  const addProcedure = () => {
    patchReport({
      procedures: [
        ...body.procedures,
        {
          number: body.procedures.length + 1,
          procedures: "",
          observations: "",
        },
      ],
    });
  };

  return (
    <article className="doc-paper">
      <div className="doc-kicker">
        <span>OPENCPUORG LAB REPORT · NATIVE SCHEMA</span>
        <span>BLANK TEMPLATE · ENGLISH</span>
      </div>

      <input
        className="doc-title"
        value={/^<br\s*\/?>$/i.test(body.title) ? "" : body.title}
        onChange={(event) => patchReport({ title: event.target.value || "<br>" })}
        onFocus={() => onFocusField("Report title")}
        placeholder="Experiment title"
      />

      <section className="doc-section">
        <h2>
          <em>01</em> Purpose
        </h2>
        <RichTextField
          value={body.purpose}
          rows={5}
          placeholder="What should students learn from this experiment?"
          onFocus={() => onFocusField("Purpose")}
          onChange={(next) => patchReport({ purpose: next })}
        />
      </section>

      <section className="doc-section">
        <h2>
          <em>02</em> Principle
        </h2>
        <RichTextField
          value={body.principle}
          rows={7}
          placeholder="Reaction equation, mechanism, key equilibrium and safety notes."
          onFocus={() => onFocusField("Principle")}
          onChange={(next) => patchReport({ principle: next })}
        />
      </section>

      <section className="doc-section">
        <div className="doc-section-head">
          <h2>
            <em>03</em> Constants and Hazards
          </h2>
          <button type="button" className="doc-add" onClick={addConstant}>
            <Plus size={13} />
            Add row
          </button>
        </div>
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                {CONSTANT_HEADS.map((head) => (
                  <th key={head}>{head}</th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {body.constants.map((row, index) => (
                <tr key={index}>
                  <td>
                    <input
                      type="number"
                      min={1}
                      value={row.number}
                      onChange={(event) =>
                        patchConstant(
                          index,
                          "number",
                          Number(event.target.value) || 1,
                        )
                      }
                      onFocus={() => onFocusField(`Constants row ${index + 1}`)}
                    />
                  </td>
                  {(
                    [
                      "compound",
                      "MW",
                      "mp",
                      "bp",
                      "density",
                      "solubility",
                    ] as const
                  ).map((field) => (
                    <td key={field}>
                      <input
                        value={row[field]}
                        onChange={(event) =>
                          patchConstant(index, field, event.target.value)
                        }
                        onFocus={() =>
                          onFocusField(`Constants row ${index + 1} · ${field}`)
                        }
                      />
                    </td>
                  ))}
                  <td>
                    <input
                      value={row.hazards.join(", ")}
                      onChange={(event) =>
                        patchConstant(
                          index,
                          "hazards",
                          event.target.value
                            .split(/[,;，；\n]/)
                            .map((item) => item.trim())
                            .filter(Boolean),
                        )
                      }
                      onFocus={() =>
                        onFocusField(`Constants row ${index + 1} · hazards`)
                      }
                      placeholder="H302, H319"
                    />
                  </td>
                  <td>
                    <input
                      value={row.dataSource}
                      onChange={(event) =>
                        patchConstant(index, "dataSource", event.target.value)
                      }
                      onFocus={() =>
                        onFocusField(`Constants row ${index + 1} · source`)
                      }
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="doc-remove"
                      onClick={() =>
                        patchReport({
                          constants: body.constants
                            .filter((_, i) => i !== index)
                            .map((item, i) => ({ ...item, number: i + 1 })),
                        })
                      }
                      aria-label="Remove row"
                    >
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
              {!body.constants.length ? (
                <tr>
                  <td colSpan={CONSTANT_HEADS.length + 1} className="doc-empty-cell">
                    No constants yet. Use “Add row”.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="doc-section">
        <div className="doc-section-head">
          <h2>
            <em>04</em> Reagents and Dosage
          </h2>
          <button type="button" className="doc-add" onClick={addDosage}>
            <Plus size={13} />
            Add row
          </button>
        </div>
        <div className="doc-table-wrap">
          <table className="doc-table">
            <thead>
              <tr>
                {["#", "Name", "Formula", "Dosage", "Unit", "Note"].map(
                  (head) => (
                    <th key={head}>{head}</th>
                  ),
                )}
                <th />
              </tr>
            </thead>
            <tbody>
              {body.dosage.map((row, index) => (
                <tr key={index}>
                  <td>
                    <input
                      type="number"
                      min={1}
                      value={row.number}
                      onChange={(event) =>
                        patchDosage(
                          index,
                          "number",
                          Number(event.target.value) || 1,
                        )
                      }
                      onFocus={() => onFocusField(`Dosage row ${index + 1}`)}
                    />
                  </td>
                  {(["name", "formula", "dosage", "unit", "note"] as const).map(
                    (field) => (
                      <td key={field}>
                        <input
                          value={row[field]}
                          onChange={(event) =>
                            patchDosage(index, field, event.target.value)
                          }
                          onFocus={() =>
                            onFocusField(`Dosage row ${index + 1} · ${field}`)
                          }
                        />
                      </td>
                    ),
                  )}
                  <td>
                    <button
                      type="button"
                      className="doc-remove"
                      onClick={() =>
                        patchReport({
                          dosage: body.dosage
                            .filter((_, i) => i !== index)
                            .map((item, i) => ({ ...item, number: i + 1 })),
                        })
                      }
                      aria-label="Remove row"
                    >
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
              {!body.dosage.length ? (
                <tr>
                  <td colSpan={7} className="doc-empty-cell">
                    No reagent rows yet. Use “Add row”.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="doc-section">
        <h2>
          <em>05</em> Apparatus and Setup
        </h2>
        <RichTextField
          value={body.apparatus}
          rows={4}
          placeholder="Reaction flask, condenser, separatory funnel, …"
          onFocus={() => onFocusField("Apparatus")}
          onChange={(next) => patchReport({ apparatus: next })}
        />
      </section>

      <section className="doc-section">
        <div className="doc-section-head">
          <h2>
            <em>06</em> Procedures and Observations
          </h2>
          <button type="button" className="doc-add" onClick={addProcedure}>
            <Plus size={13} />
            Add row
          </button>
        </div>
        <div className="doc-table-wrap">
          <table className="doc-table doc-procedure-table">
            <colgroup>
              <col style={{ width: "54px" }} />
              <col style={{ width: "52%" }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th>No.</th>
                <th>Procedures</th>
                <th>Observations</th>
              </tr>
            </thead>
            <tbody>
              {body.procedures.map((row, index) => (
                <tr key={index}>
                  <td>
                    <input
                      type="number"
                      min={1}
                      value={row.number}
                      onChange={(event) =>
                        patchProcedure(index, "number", Number(event.target.value) || 1)
                      }
                      onFocus={() => onFocusField(`Procedure row ${index + 1}`)}
                    />
                  </td>
                  <td>
                    <textarea
                      value={row.procedures}
                      onChange={(event) =>
                        patchProcedure(index, "procedures", event.target.value)
                      }
                      onFocus={() => onFocusField(`Procedure row ${index + 1} · procedures`)}
                      rows={2}
                      placeholder="-"
                    />
                  </td>
                  <td>
                    <textarea
                      value={row.observations}
                      onChange={(event) =>
                        patchProcedure(index, "observations", event.target.value)
                      }
                      onFocus={() => onFocusField(`Procedure row ${index + 1} · observations`)}
                      rows={2}
                      placeholder="-"
                    />
                  </td>
                </tr>
              ))}
              {!body.procedures.length ? (
                <tr>
                  <td colSpan={3} className="doc-empty-cell">
                    No procedure rows yet. Use “Add row”.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      <section className="doc-section">
        <h2>
          <em>07</em> Data Record
        </h2>
        <RichTextField
          value={body.data}
          rows={7}
          placeholder="Leave blank for actual masses, volumes and observations."
          onFocus={() => onFocusField("Data record")}
          onChange={(next) => patchReport({ data: next })}
        />
      </section>

      <section className="doc-section">
        <h2>
          <em>08</em> Product Appearance
        </h2>
        <RichTextField
          value={body.productAppearance}
          rows={4}
          placeholder="Describe the expected or actual product appearance."
          onFocus={() => onFocusField("Product appearance")}
          onChange={(next) => patchReport({ productAppearance: next })}
        />
      </section>

      <section className="doc-section">
        <h2>
          <em>09</em> Calculations
        </h2>
        <RichTextField
          value={body.calculations}
          rows={7}
          placeholder="Theoretical yield, limiting reagent, yield formula."
          onFocus={() => onFocusField("Calculations")}
          onChange={(next) => patchReport({ calculations: next })}
        />
      </section>

      <section className="doc-section">
        <h2>
          <em>10</em> Discussion
        </h2>
        <RichTextField
          value={body.discussion}
          rows={8}
          placeholder="Sources of error, side reactions, purity, safety."
          onFocus={() => onFocusField("Discussion")}
          onChange={(next) => patchReport({ discussion: next })}
        />
      </section>

      <section className="doc-section">
        <h2>
          <em>11</em> Conclusion
        </h2>
        <RichTextField
          value={body.conclusion}
          rows={5}
          placeholder="What was prepared and what remains to be measured."
          onFocus={() => onFocusField("Conclusion")}
          onChange={(next) => patchReport({ conclusion: next })}
        />
      </section>

      <section className="doc-section">
        <h2>
          <em>12</em> Original Work
        </h2>
        <RichTextField
          value={body.originalWork}
          rows={3}
          placeholder="Leave blank; the student completes this declaration."
          onFocus={() => onFocusField("Original work statement")}
          onChange={(next) => patchReport({ originalWork: next })}
        />
      </section>
    </article>
  );
}
