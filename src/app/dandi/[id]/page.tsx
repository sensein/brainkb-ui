"use client";

/**
 * /dandi/<id> — one dandiset (e.g. /dandi/000569): its current version's
 * description and summary, contributors, and — where the asset-level metadata
 * is loaded — its subjects and assets (files), with links to DANDI. Files that
 * are Patch-seq recordings, and subjects that are Patch-seq donors, link to
 * their records on /browse/patchseq (through the Patch-seq <-> DANDI linkset).
 */

import { Suspense, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Loader2, AlertCircle } from "lucide-react";
import MarketingHeader from "../../components/marketing/MarketingHeader";
import MarketingFooter from "../../components/marketing/MarketingFooter";
import { instrumentSerif, plexSans, plexMono } from "../../components/marketing/fonts";
import { COLORS, CARD_SURFACE } from "../../components/marketing/tokens";
import { runStoredQuery } from "../../browse/stored";
import { LIMITS } from "../queries";
import { type Binding, DANDISET_IRI, GRAPH, LINKS_GRAPH, PATCHSEQ_GRAPH, age, bytes, date, list } from "../format";
import "../../browse/browse.css";

const v = (b: Binding | undefined, key: string) => b?.[key]?.value ?? "";
const patchseqHref = (iri: string) => `/browse/patchseq/${encodeURIComponent(iri)}`;
const fold = (text: string) => text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function DandisetPage() {
  return (
    <Suspense>
      <Dandiset />
    </Suspense>
  );
}

function Dandiset() {
  const params = useParams();
  const id = typeof params?.id === "string" ? params.id : "";
  const searchParams = useSearchParams();
  const from = searchParams?.get("from");
  // ?file=<path>: open with the files searched for that file (links from /browse/patchseq).
  const file = searchParams?.get("file") ?? "";
  const dandiset = `${DANDISET_IRI}${id}`;
  const [record, setRecord] = useState<Binding | null>(null);
  const [contributors, setContributors] = useState<Binding[]>([]);
  const [subjects, setSubjects] = useState<Binding[]>([]);
  const [assets, setAssets] = useState<Binding[]>([]);
  // Patch-seq: asset IRI -> the recorded cell, subject IRI -> the donor.
  const [cells, setCells] = useState<Map<string, Binding>>(new Map());
  const [donors, setDonors] = useState<Map<string, Binding>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!/^\d{6}$/.test(id)) {
      setError(`"${id}" is not a dandiset id (six digits, e.g. 000569).`);
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const args = { graph: GRAPH, dandiset };
        const linked = { ...args, patchseq: PATCHSEQ_GRAPH, links: LINKS_GRAPH };
        const [rec, people, subj, files, psFiles, psDonors] = await Promise.all([
          runStoredQuery("dandi.dandiset", args),
          runStoredQuery("dandi.contributors", args),
          runStoredQuery("dandi.subjects", args),
          runStoredQuery("dandi.assets", args),
          runStoredQuery("dandi.patchseq_files", linked),
          runStoredQuery("dandi.patchseq_donors", linked),
        ]);
        setCells(new Map(psFiles.map((b: Binding) => [v(b, "asset"), b])));
        setDonors(new Map(psDonors.map((b: Binding) => [v(b, "subject"), b])));
        setRecord(rec[0] ?? null);
        setContributors(people);
        setSubjects(subj);
        setAssets(files);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Query failed");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, dandiset]);

  return (
    <div
      className={`${instrumentSerif.variable} ${plexSans.variable} ${plexMono.variable}`}
      style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: COLORS.pageBg, color: COLORS.ink, fontFamily: "var(--font-plex-sans), system-ui, sans-serif" }}
    >
      <MarketingHeader />
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "72px 28px 104px", width: "100%", display: "flex", flexDirection: "column", gap: 32 }}>
        <Link href={`/dandi${from ? `?${from}` : ""}`} style={{ color: COLORS.muted, fontSize: 14, fontWeight: 500 }}>
          ← DANDI datasets
        </Link>
        {loading && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "48px 0", color: COLORS.muted }}>
            <Loader2 size={18} className="animate-spin" /> Loading DANDI:{id}…
          </div>
        )}
        {!loading && (error || !record) && (
          <div style={{ ...CARD_SURFACE, borderColor: "#c0643a", display: "flex", gap: 10, color: "#8c3d1f", fontSize: 14 }}>
            <AlertCircle size={18} style={{ flex: "none", marginTop: 2 }} />
            <div>{error ?? `No dandiset DANDI:${id} in ${GRAPH}.`}</div>
          </div>
        )}
        {!loading && !error && record && (
          <>
            <Header record={record} id={id} />
            <Facts record={record} subjectsLoaded={subjects.length} assetsLoaded={assets.length} />
            {cells.size > 0 && <PatchseqNote cells={cells.size} files={assets.length} donors={donors.size} />}
            {contributors.length > 0 && <Contributors rows={contributors} />}
            {subjects.length > 0 && <Subjects rows={subjects} donors={donors} />}
            {assets.length > 0 ? (
              <Assets rows={assets} cells={cells} initialQuery={file} />
            ) : (
              <div style={{ ...CARD_SURFACE, color: COLORS.body, fontSize: 15, lineHeight: 1.6 }}>
                The file-level metadata of this dandiset is not loaded yet; its {Number(v(record, "files")).toLocaleString()} files are
                listed on{" "}
                <a href={v(record, "url")} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.accent }}>
                  DANDI
                </a>
                .
              </div>
            )}
          </>
        )}
      </section>
      <MarketingFooter />
    </div>
  );
}

function Header({ record, id }: { record: Binding; id: string }) {
  const [expanded, setExpanded] = useState(false);
  const description = v(record, "description");
  const long = description.length > 600;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <span className="browse-id" style={{ fontSize: 13 }}>
        DANDI:{id} · version {v(record, "version")}
      </span>
      <h1 style={{ margin: 0, font: "400 clamp(30px,3.6vw,46px)/1.1 var(--font-instrument-serif), serif", letterSpacing: "-.02em", color: COLORS.accent }}>
        {v(record, "name")}
      </h1>
      {description && (
        <p style={{ margin: 0, maxWidth: 900, color: COLORS.body, fontSize: 16, lineHeight: 1.65, whiteSpace: "pre-line" }}>
          {long && !expanded ? `${description.slice(0, 600)}…` : description}
          {long && (
            <button type="button" className="browse-clear" onClick={() => setExpanded(!expanded)}>
              {expanded ? "Show less" : "Show more"}
            </button>
          )}
        </p>
      )}
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 14, fontWeight: 500 }}>
        {v(record, "url") && (
          <a href={v(record, "url")} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.accent }}>
            Open on DANDI ↗
          </a>
        )}
        {v(record, "doi") && (
          <a href={`https://doi.org/${v(record, "doi")}`} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.accent }}>
            DOI {v(record, "doi")} ↗
          </a>
        )}
        {v(record, "protocol") && (
          <a href={v(record, "protocol")} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.accent }}>
            Protocol ↗
          </a>
        )}
      </div>
    </div>
  );
}

function Facts({ record, subjectsLoaded, assetsLoaded }: { record: Binding; subjectsLoaded: number; assetsLoaded: number }) {
  const facts: [string, ReactNode][] = [
    ["Species", list(v(record, "species")).join(", ")],
    ["Approach", list(v(record, "approach")).join(", ")],
    ["Techniques", list(v(record, "techniques")).join(", ")],
    ["Data standard", list(v(record, "standard")).join(", ")],
    ["Anatomy", list(v(record, "about")).join(", ")],
    ["Files", `${Number(v(record, "files")).toLocaleString()} (${bytes(v(record, "bytes"))})${assetsLoaded ? ` · ${assetsLoaded.toLocaleString()} loaded` : ""}`],
    ["Subjects", `${Number(v(record, "subjects")).toLocaleString()}${subjectsLoaded ? ` · ${subjectsLoaded.toLocaleString()} loaded` : ""}`],
    ["Study target", v(record, "studyTarget")],
    ["Keywords", list(v(record, "keywords")).join(", ")],
    ["Variables", list(v(record, "variables")).join(", ")],
    ["License", list(v(record, "license")).map((l) => l.replace("spdx:", "")).join(", ")],
    ["Created", date(v(record, "created"))],
    ["Published", date(v(record, "published")) || "Draft (not published)"],
    ["Citation", v(record, "citation")],
  ];
  return (
    <div style={{ ...CARD_SURFACE, padding: 0 }}>
      <table className="detail-table" style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <tbody>
          {facts
            .filter(([, value]) => value)
            .map(([label, value], i, all) => (
              <tr key={label}>
                <th style={{ textAlign: "left", width: 170, padding: "11px 18px", font: "500 12px var(--font-plex-mono)", color: COLORS.muted, verticalAlign: "top", borderBottom: i === all.length - 1 ? "none" : `1px solid ${COLORS.border}` }}>
                  {label}
                </th>
                <td style={{ padding: "11px 18px", color: COLORS.body, lineHeight: 1.55, borderBottom: i === all.length - 1 ? "none" : `1px solid ${COLORS.border}`, wordBreak: "break-word" }}>
                  {value}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, font: "400 28px/1.1 var(--font-instrument-serif), serif", color: COLORS.ink }}>{title}</h2>
        {note && <span style={{ font: "500 13px var(--font-plex-mono)", color: COLORS.muted }}>{note}</span>}
      </div>
      {children}
    </div>
  );
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  const th = { textAlign: "left" as const, padding: "12px 16px", borderBottom: `1px solid ${COLORS.border}`, font: "500 12px var(--font-plex-mono)", color: COLORS.muted, whiteSpace: "nowrap" as const };
  return (
    <div style={{ ...CARD_SURFACE, padding: 0, overflowX: "auto", maxHeight: 560, overflowY: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
        <thead style={{ position: "sticky", top: 0, background: COLORS.cardBg }}>
          <tr>{head.map((h) => <th key={h} style={th}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((cells, i) => (
            <tr key={i}>
              {cells.map((c, j) => (
                <td key={j} style={{ padding: "10px 16px", borderBottom: i === rows.length - 1 ? "none" : `1px solid ${COLORS.border}`, color: COLORS.body, verticalAlign: "top", wordBreak: "break-word" }}>
                  {c ?? <span style={{ color: COLORS.muted }}>—</span>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Contributors({ rows }: { rows: Binding[] }) {
  return (
    <Section title="Contributors" note={`${rows.length}`}>
      <Table
        head={["Name", "Type", "Role", "Affiliation", "Identifier"]}
        rows={rows.map((r) => {
          const identifier = v(r, "identifier");
          const orcid = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(identifier);
          return [
            <span key="n" style={{ fontWeight: 500, color: COLORS.ink }}>{v(r, "name")}</span>,
            v(r, "type").split("/").pop(),
            v(r, "roles") || null,
            v(r, "affiliations") || null,
            identifier ? (
              orcid ? (
                <a href={`https://orcid.org/${identifier}`} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.accent }}>ORCID {identifier}</a>
              ) : /^https?:\/\//.test(identifier) ? (
                <a href={identifier} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.accent }}>{identifier.replace(/^https?:\/\//, "")}</a>
              ) : (
                identifier
              )
            ) : null,
          ];
        })}
      />
    </Section>
  );
}

// The Patch-seq connection in one sentence, above the tables.
function PatchseqNote({ cells, files, donors }: { cells: number; files: number; donors: number }) {
  return (
    <div style={{ ...CARD_SURFACE, padding: 18, borderColor: COLORS.datasets, color: COLORS.body, fontSize: 15, lineHeight: 1.6 }}>
      <strong style={{ color: COLORS.datasets }}>Linked to Patch-seq in BrainKB.</strong> {cells} of the {files} files are the
      electrophysiology recordings of Patch-seq cells, and {donors} subject{donors === 1 ? " is a" : "s are"} Patch-seq
      donor{donors === 1 ? "" : "s"}: each links to its record below (the cell&apos;s brain region and the cluster it maps
      to). <Link href="/browse/patchseq" style={{ color: COLORS.accent, fontWeight: 500 }}>Browse Patch-seq →</Link>
    </div>
  );
}

const PatchseqLink = ({ iri, label }: { iri: string; label: string }) => (
  <Link href={patchseqHref(iri)} style={{ color: COLORS.datasets, fontWeight: 600, whiteSpace: "nowrap" }}>{label}</Link>
);

function Subjects({ rows, donors }: { rows: Binding[]; donors: Map<string, Binding> }) {
  const linked = donors.size > 0;
  return (
    <Section title="Subjects" note={`${rows.length}${rows.length >= LIMITS.SUBJECTS ? ` (first ${LIMITS.SUBJECTS})` : ""}`}>
      <Table
        head={["Subject", "Species", "Sex", "Genotype", "Files", ...(linked ? ["Patch-seq donor"] : [])]}
        rows={rows.map((r) => {
          const donor = donors.get(v(r, "subject"));
          return [
            <span key="s" style={{ font: "400 13px var(--font-plex-mono)" }}>{v(r, "identifier")}</span>,
            v(r, "species") || null,
            v(r, "sex") || null,
            v(r, "genotype") || null,
            v(r, "assets"),
            ...(linked
              ? [donor ? (
                  <span key="d"><PatchseqLink iri={v(donor, "donor")} label={v(donor, "donorLabel")} />
                    <span style={{ color: COLORS.muted }}> · {v(donor, "cells")} cells</span></span>
                ) : null]
              : []),
          ];
        })}
      />
    </Section>
  );
}

function Assets({ rows, cells, initialQuery = "" }: { rows: Binding[]; cells: Map<string, Binding>; initialQuery?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [onlyPatchseq, setOnlyPatchseq] = useState(false);
  const linked = cells.size > 0;
  const terms = fold(query).split(/\s+/).filter(Boolean);
  const cellText = (r: Binding) => {
    const c = cells.get(v(r, "asset"));
    return c ? `${v(c, "cellLabel")} ${v(c, "region")} ${v(c, "cluster")}` : "";
  };
  const shown = rows.filter(
    (r) =>
      (!onlyPatchseq || cells.has(v(r, "asset"))) &&
      terms.every((t) => fold(`${v(r, "path")} ${v(r, "subjectId")} ${v(r, "session")} ${cellText(r)}`).includes(t)),
  );
  const filtered = terms.length > 0 || onlyPatchseq;
  return (
    <Section title="Files" note={`${filtered ? `${shown.length} of ` : ""}${rows.length}${rows.length >= LIMITS.ASSETS ? ` (first ${LIMITS.ASSETS})` : ""}`}>
      <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <input type="search" className="browse-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={linked ? "Search path, subject, session or cell" : "Search path, subject or session"} aria-label="Search files" />
        {linked && (
          <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 14, color: COLORS.body, cursor: "pointer" }}>
            <input type="checkbox" checked={onlyPatchseq} onChange={(e) => setOnlyPatchseq(e.target.checked)} />
            Only Patch-seq recordings ({cells.size})
          </label>
        )}
      </div>
      <Table
        head={["Path", ...(linked ? ["Patch-seq cell"] : []), "Subject", "Age", "Session", "Format", "Size", ""]}
        rows={shown.map((r) => [
          <span key="p" style={{ font: "400 12.5px var(--font-plex-mono)" }}>{v(r, "path")}</span>,
          ...(linked
            ? [(() => {
                const c = cells.get(v(r, "asset"));
                return c ? (
                  <span key="c" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <PatchseqLink iri={v(c, "cell")} label={v(c, "cellLabel")} />
                    <span style={{ color: COLORS.muted, fontSize: 12.5 }}>{[v(c, "region"), v(c, "cluster")].filter(Boolean).join(" · ")}</span>
                  </span>
                ) : null;
              })()]
            : []),
          v(r, "subjectId") ? <span key="s" style={{ whiteSpace: "nowrap" }}>{v(r, "subjectId")}</span> : null,
          age(v(r, "age")) ? <span key="a" style={{ whiteSpace: "nowrap" }}>{age(v(r, "age"))}</span> : null,
          v(r, "session") ? `${v(r, "session")}${v(r, "sessionDate") ? ` · ${date(v(r, "sessionDate"))}` : ""}` : null,
          v(r, "format").replace("application/", "") || null,
          <span key="z" style={{ whiteSpace: "nowrap" }}>{bytes(v(r, "size"))}</span>,
          v(r, "download") ? (
            <a key="d" href={v(r, "download")} style={{ color: COLORS.accent, whiteSpace: "nowrap" }}>Download</a>
          ) : null,
        ])}
      />
    </Section>
  );
}
