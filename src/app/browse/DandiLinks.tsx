"use client";

/**
 * "On DANDI" section of a browse detail page, for pages with `dandiLinks: true`
 * in class-browser.yaml (Patch-seq): the DANDI files and subjects the record —
 * or a record one step from it, such as a cell's recording or donor — is the
 * same as (the Patch-seq <-> DANDI linkset, in the page's graph with the DANDI
 * data), each linking to its dandiset on /dandi. Renders nothing when there is
 * no link.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { COLORS, CARD_SURFACE } from "../components/marketing/tokens";
import { runStoredQuery } from "./stored";

type Binding = Record<string, { value?: string } | undefined>;

const v = (b: Binding, key: string) => b[key]?.value ?? "";
const dandisetId = (iri: string) => iri.split("/").filter(Boolean).pop() ?? iri;

export default function DandiLinks({ graph, id }: { graph: string; id: string }) {
  const [rows, setRows] = useState<Binding[]>([]);

  useEffect(() => {
    let cancelled = false;
    runStoredQuery("browse.dandi_links", { graph, id })
      .then((data) => !cancelled && setRows(data))
      .catch(() => {}); // no links (or no linkset loaded): the section stays hidden
    return () => {
      cancelled = true;
    };
  }, [graph, id]);

  if (rows.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <h2 style={{ margin: 0, font: "400 24px/1.1 var(--font-instrument-serif), serif", color: COLORS.accentPurple }}>On DANDI</h2>
      <div style={{ ...CARD_SURFACE, padding: 0 }}>
        {rows.map((r, i) => {
          const dandiset = dandisetId(v(r, "dandiset"));
          const file = v(r, "kind") === "file";
          const self = v(r, "via") === id;
          const href = `/dandi/${dandiset}${file ? `?file=${encodeURIComponent(v(r, "path"))}` : ""}`;
          return (
            <div
              key={`${v(r, "target")}-${i}`}
              style={{ padding: "12px 18px", borderBottom: i === rows.length - 1 ? "none" : `1px solid ${COLORS.border}`, fontSize: 14, lineHeight: 1.6, color: COLORS.body }}
            >
              <span style={{ color: COLORS.muted }}>{self ? "This record" : v(r, "viaLabel") || "A linked record"}</span>
              {file ? " is the file " : " is the subject "}
              <code style={{ font: "400 12.5px var(--font-plex-mono)", wordBreak: "break-all" }}>{file ? v(r, "path") : v(r, "subjectId")}</code>
              {" in "}
              <Link href={href} style={{ color: COLORS.datasets, fontWeight: 600 }}>
                {v(r, "dandisetName")} (DANDI:{dandiset}) →
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}
