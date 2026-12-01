import { useMemo, useState } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { Check, Copy } from "lucide-react";
import type { ChemFormat } from "../types";
import { StructureCard } from "./ChemView";
import { copyToClipboard } from "../lib/clipboard";
import { useToast } from "./Toast";

const CHEM_LANGS: Record<string, ChemFormat> = {
  smiles: "smiles",
  smi: "smiles",
  kcj: "kcj",
  cml: "cml",
  mol: "mol",
  scheme: "scheme",
};

function CodeBlock({ code, lang }: { code: string; lang: string }) {
  const notify = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const ok = await copyToClipboard(code);
    setCopied(ok);
    notify(ok ? "代码已复制" : "复制失败");
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="code-block">
      <div className="code-block-head">
        <span>{lang || "text"}</span>
        <button onClick={copy} aria-label="复制代码">
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "已复制" : "复制"}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function MarkdownView({
  content,
  onEditStructure,
  onSaveStructure,
  deferStructures = false,
}: {
  content: string;
  onEditStructure?: (format: ChemFormat, data: string) => void;
  onSaveStructure?: (format: ChemFormat, data: string, title?: string) => void;
  /** Do not parse a fenced structure until the assistant stream is complete. */
  deferStructures?: boolean;
}) {
  const components = useMemo<Components>(() => {
    return {
      pre: ({ children }) => <>{children}</>,
      code: ({ className, children, node: _node, ...props }) => {
        const text = String(children).replace(/\n$/, "");
        const match = /language-([\w-]+)/.exec(className || "");
        const rawLang = (match?.[1] || "").toLowerCase();
        const isKcjJson =
          rawLang === "json" &&
          text.includes('"__type__"') &&
          text.includes("Kekule");
        const format = CHEM_LANGS[rawLang] || (isKcjJson ? "kcj" : null);

        if (format) {
          if (deferStructures) {
            return (
              <div className="structure-pending" role="status">
                <span className="structure-pending-dot" />
                正在生成可编辑结构…
              </div>
            );
          }
          return (
            <StructureCard
              format={format}
              data={text}
              onEdit={
                onEditStructure
                  ? (boardFormat, boardData) => onEditStructure(boardFormat, boardData)
                  : undefined
              }
              onSave={
                onSaveStructure
                  ? (info) =>
                      onSaveStructure(
                        format,
                        text,
                        format === "scheme" ? undefined : info.formula || undefined,
                      )
                  : undefined
              }
            />
          );
        }

        if (rawLang || text.includes("\n")) {
          return <CodeBlock code={text} lang={rawLang} />;
        }

        return (
          <code className="inline-code" {...props}>
            {children}
          </code>
        );
      },
      a: ({ children, href }) => (
        <a href={href} target="_blank" rel="noreferrer">
          {children}
        </a>
      ),
      table: ({ children }) => (
        <div className="table-wrap">
          <table>{children}</table>
        </div>
      ),
    };
  }, [onEditStructure, onSaveStructure, deferStructures]);

  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={components}
      >
        {normalizeMath(content)}
      </ReactMarkdown>
    </div>
  );
}

function normalizeMath(content: string): string {
  return content
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, body) => "\n$$\n" + body + "\n$$\n")
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, body) => "$" + body + "$");
}
