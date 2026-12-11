import React from "react";

/**
 * Cleanse raw AI response to remove unwanted wrappers or formatting anomalies.
 */
export const cleanseImplementationPlan = (rawText) => {
  if (!rawText) return "";
  let clean = rawText.trim();

  // Strip outer markdown fences if present
  if (clean.startsWith("```markdown")) {
    clean = clean.replace(/^```markdown\s*/i, "");
  } else if (clean.startsWith("```md")) {
    clean = clean.replace(/^```md\s*/i, "");
  } else if (clean.startsWith("```")) {
    clean = clean.replace(/^```\s*/, "");
  }
  if (clean.endsWith("```")) {
    clean = clean.replace(/```\s*$/, "");
  }

  // Normalize escaped newlines
  clean = clean.replace(/\\n/g, "\n").replace(/\\t/g, "  ");

  return clean.trim();
};

/**
 * Helper to parse inline markdown (bold **word**, italic *word*, code `word`).
 */
export const renderInlineMarkdown = (text) => {
  if (!text) return null;

  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const elements = [];
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      elements.push(text.substring(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      elements.push(
        <code key={key++} className="ag-doc-code-pill">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      elements.push(
        <strong key={key++} className="ag-doc-bold">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      elements.push(
        <em key={key++} className="ag-doc-italic">
          {token.slice(1, -1)}
        </em>
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    elements.push(text.substring(lastIndex));
  }

  return elements.length > 0 ? elements : text;
};

/**
 * Beautiful, structured Document Renderer for Implementation Plans.
 * Replaces raw markdown characters (##, **, unaligned tables) with polished typography and styled tables.
 */
export default function PlanDocumentRenderer({ content, onEditRaw }) {
  const cleanContent = cleanseImplementationPlan(content);
  if (!cleanContent) {
    return (
      <div className="ag-doc-empty">
        <p>No implementation plan loaded.</p>
      </div>
    );
  }

  const lines = cleanContent.split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    // 1. Empty lines
    if (!line) {
      i++;
      continue;
    }

    // 2. Headings
    if (line.startsWith("# ")) {
      blocks.push(
        <h1 key={`h1-${i}`} className="ag-doc-h1">
          {renderInlineMarkdown(line.replace(/^#\s+/, ""))}
        </h1>
      );
      i++;
      continue;
    }
    if (line.startsWith("## ")) {
      blocks.push(
        <h2 key={`h2-${i}`} className="ag-doc-h2">
          {renderInlineMarkdown(line.replace(/^##\s+/, ""))}
        </h2>
      );
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={`h3-${i}`} className="ag-doc-h3">
          {renderInlineMarkdown(line.replace(/^###\s+/, ""))}
        </h3>
      );
      i++;
      continue;
    }
    if (line.startsWith("#### ")) {
      blocks.push(
        <h4 key={`h4-${i}`} className="ag-doc-h4">
          {renderInlineMarkdown(line.replace(/^####\s+/, ""))}
        </h4>
      );
      i++;
      continue;
    }

    // 3. Blockquotes / Notes
    if (line.startsWith(">")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s*/, ""));
        i++;
      }
      blocks.push(
        <div key={`quote-${i}`} className="ag-doc-callout">
          {quoteLines.map((ql, qidx) => (
            <p key={qidx}>{renderInlineMarkdown(ql)}</p>
          ))}
        </div>
      );
      continue;
    }

    // 4. Horizontal Dividers
    if (line === "---" || line === "***" || line === "___") {
      blocks.push(<hr key={`hr-${i}`} className="ag-doc-divider" />);
      i++;
      continue;
    }

    // 5. Tables: lines containing "|"
    if (line.includes("|") && line.split("|").length >= 3) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }

      if (tableLines.length >= 2) {
        // Parse Header
        const rawHeaders = tableLines[0].split("|").map((c) => c.trim()).filter((c) => c.length > 0);
        
        // Skip separator row (e.g. |:---:|:---|)
        let dataStartIndex = 1;
        if (
          tableLines.length > 1 &&
          (tableLines[1].includes("---") || tableLines[1].includes(":---"))
        ) {
          dataStartIndex = 2;
        }

        const dataRows = [];
        for (let r = dataStartIndex; r < tableLines.length; r++) {
          const cells = tableLines[r]
            .split("|")
            .map((c) => c.trim())
            .filter((c, idx, arr) => {
              // keep cells between first and last pipes
              return idx > 0 && idx < arr.length - 1;
            });
          if (cells.length > 0) {
            dataRows.push(cells);
          }
        }

        blocks.push(
          <div key={`table-${i}`} className="ag-doc-table-wrapper">
            <table className="ag-doc-table">
              <thead>
                <tr>
                  {rawHeaders.map((headerText, hIdx) => (
                    <th key={hIdx}>{renderInlineMarkdown(headerText)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {dataRows.map((rowCells, rIdx) => (
                  <tr key={rIdx}>
                    {rowCells.map((cellText, cIdx) => (
                      <td key={cIdx}>{renderInlineMarkdown(cellText)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }
    }

    // 6. Bullet Lists
    if (line.startsWith("- ") || line.startsWith("* ") || line.startsWith("• ")) {
      const listItems = [];
      while (
        i < lines.length &&
        (lines[i].trim().startsWith("- ") ||
          lines[i].trim().startsWith("* ") ||
          lines[i].trim().startsWith("• ") ||
          lines[i].startsWith("  ") ||
          lines[i].startsWith("\t"))
      ) {
        const itemLine = lines[i];
        const isIndented = itemLine.startsWith("  ") || itemLine.startsWith("\t");
        const cleanItem = itemLine.trim().replace(/^[-*•]\s+/, "");
        listItems.push({ text: cleanItem, indented: isIndented });
        i++;
      }

      blocks.push(
        <ul key={`list-${i}`} className="ag-doc-list">
          {listItems.map((item, lIdx) => (
            <li
              key={lIdx}
              className={`ag-doc-list-item ${item.indented ? "indented" : ""}`}
            >
              {renderInlineMarkdown(item.text)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // 7. Regular Paragraph
    blocks.push(
      <p key={`p-${i}`} className="ag-doc-paragraph">
        {renderInlineMarkdown(line)}
      </p>
    );
    i++;
  }

  return (
    <div className="ag-doc-rendered-document">
      {blocks}
    </div>
  );
}
