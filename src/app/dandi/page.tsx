"use client";

/**
 * /dandi — the dandisets of the DANDI archive, from DANDI's own metadata
 * (dandischema) loaded into BrainKB. One row per dandiset with the archive's
 * summary of its assets; dandisets whose asset-level metadata is loaded say how
 * many assets. Search and filters are client-side over the rows, as on
 * /browse, and live in the URL so back navigation restores them.
 *
 * Styled like /browse (marketing tokens, browse.css).
 */

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, AlertCircle } from "lucide-react";
import MarketingHeader from "../components/marketing/MarketingHeader";
import MarketingFooter from "../components/marketing/MarketingFooter";
import { instrumentSerif, plexSans, plexMono } from "../components/marketing/fonts";
import { COLORS, CARD_SURFACE } from "../components/marketing/tokens";
import FilterMenu, { type FilterOption } from "../browse/FilterMenu";
import { runStoredQuery } from "../browse/stored";
import { type Binding, GRAPH, LINKS_GRAPH, bytes, dandisetId, list } from "./format";
import "../browse/browse.css";

type Row = {
  id: string;
  name: string;
  version: string;
  species: string[];
  approach: string[];
  standard: string[];
  files: number;
  subjects: number;
  size: string;
  assetsLoaded: number;
  patchseqCells: number;
};

// Filters over multi-valued columns: a row matches if any of its values is chosen.
const FILTERS: { key: "species" | "approach" | "standard" | "loaded" | "patchseq"; label: string }[] = [
  { key: "species", label: "Species" },
  { key: "approach", label: "Approach" },
  { key: "standard", label: "Data standard" },
  { key: "loaded", label: "Asset metadata" },
  { key: "patchseq", label: "Patch-seq" },
];
const NOT_LISTED = "Not listed";
const valuesOf = (row: Row, key: (typeof FILTERS)[number]["key"]) =>
  key === "loaded"
    ? [row.assetsLoaded ? "Loaded" : "Not loaded"]
    : key === "patchseq"
      ? [row.patchseqCells ? "Has Patch-seq cells" : "No Patch-seq cells"]
      : row[key].length
      ? row[key]
      : [NOT_LISTED];
const fold = (text: string) => text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();

export default function DandiPage() {
  return (
    <Suspense>
      <DandiList />
    </Suspense>
  );
}

function DandiList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const listQuery = searchParams?.toString() ?? "";
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [dandisets, counts, patchseq] = await Promise.all([
          runStoredQuery("dandi.dandisets", { graph: GRAPH }),
          runStoredQuery("dandi.asset_counts", { graph: GRAPH }),
          runStoredQuery("dandi.patchseq_counts", { graph: GRAPH, links: LINKS_GRAPH }),
        ]);
        const linkedCells = new Map<string, number>(
          patchseq.map((c: Binding) => [c.dandiset?.value ?? "", Number(c.cells?.value ?? 0)]),
        );
        const loaded = new Map<string, number>(
          counts.map((c: Binding) => [c.dandiset?.value ?? "", Number(c.assets?.value ?? 0)]),
        );
        setRows(
          dandisets.map((b: Binding) => ({
            id: dandisetId(b.identifier?.value ?? b.dandiset?.value ?? ""),
            name: b.name?.value ?? "",
            version: b.version?.value ?? "",
            species: list(b.species?.value),
            approach: list(b.approach?.value),
            standard: list(b.standard?.value),
            files: Number(b.files?.value ?? 0),
            subjects: Number(b.subjects?.value ?? 0),
            size: b.bytes?.value ?? "",
            assetsLoaded: loaded.get(b.dandiset?.value ?? "") ?? 0,
            patchseqCells: linkedCells.get(b.dandiset?.value ?? "") ?? 0,
          })),
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Query failed");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // Filters and search live in the URL (?species=…&q=…).
  const replaceQuery = (params: URLSearchParams) => router.replace(`/dandi?${params.toString()}`, { scroll: false });
  const selections = Object.fromEntries(FILTERS.map((f) => [f.key, new Set(searchParams?.getAll(f.key) ?? [])]));
  const setFilter = (key: string, values: Set<string>) => {
    const params = new URLSearchParams(listQuery);
    params.delete(key);
    for (const v of values) params.append(key, v);
    replaceQuery(params);
  };
  const urlQuery = searchParams?.get("q") ?? "";
  const [query, setQuery] = useState(urlQuery);
  const pushed = useRef(urlQuery);
  useEffect(() => {
    if (urlQuery !== pushed.current) {
      pushed.current = urlQuery;
      setQuery(urlQuery);
    }
  }, [urlQuery]);
  useEffect(() => {
    if (query.trim() === urlQuery.trim()) return;
    const timer = setTimeout(() => {
      pushed.current = query.trim() ? query : "";
      const params = new URLSearchParams(listQuery);
      if (query.trim()) params.set("q", query);
      else params.delete("q");
      replaceQuery(params);
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, urlQuery, listQuery]);

  const terms = fold(query).split(/\s+/).filter(Boolean);
  const matches = (row: Row, skip?: string) =>
    FILTERS.every((f) => f.key === skip || !selections[f.key].size || valuesOf(row, f.key).some((v) => selections[f.key].has(v)));
  const matchesSearch = (row: Row) => {
    const haystack = fold([row.id, row.name, ...row.species, ...row.approach].join(" "));
    return terms.every((t) => haystack.includes(t));
  };
  const shown = rows.filter((r) => matches(r) && matchesSearch(r));
  // Each menu's counts reflect the other filters (and the search).
  const menus = useMemo(
    () =>
      FILTERS.map((f) => {
        const counts = new Map<string, number>();
        for (const row of rows) {
          if (!matches(row, f.key) || !matchesSearch(row)) continue;
          for (const v of valuesOf(row, f.key)) counts.set(v, (counts.get(v) ?? 0) + 1);
        }
        for (const v of selections[f.key]) if (!counts.has(v)) counts.set(v, 0);
        const options: FilterOption[] = [...counts.entries()]
          .map(([value, count]) => ({ value, count, label: value }))
          .sort((a, b) => (a.value === NOT_LISTED ? 1 : b.value === NOT_LISTED ? -1 : b.count - a.count || a.label.localeCompare(b.label)));
        return { ...f, options };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, listQuery, query],
  );
  const anyActive = terms.length > 0 || Object.values(selections).some((s) => s.size > 0);
  const clearAll = () => {
    setQuery("");
    pushed.current = "";
    replaceQuery(new URLSearchParams());
  };
  const loadedCount = rows.filter((r) => r.assetsLoaded).length;
  const th = { textAlign: "left" as const, padding: "14px 18px", borderBottom: `1px solid ${COLORS.border}`, font: "500 12px var(--font-plex-mono)", color: COLORS.muted, whiteSpace: "nowrap" as const };
  const td = (last: boolean) => ({ padding: "12px 18px", borderBottom: last ? "none" : `1px solid ${COLORS.border}`, color: COLORS.body, verticalAlign: "top" as const });
  const detailHref = (id: string) => `/dandi/${id}${listQuery ? `?from=${encodeURIComponent(listQuery)}` : ""}`;

  return (
    <div
      className={`${instrumentSerif.variable} ${plexSans.variable} ${plexMono.variable}`}
      style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: COLORS.pageBg, color: COLORS.ink, fontFamily: "var(--font-plex-sans), system-ui, sans-serif" }}
    >
      <MarketingHeader />
      <section style={{ maxWidth: 1200, margin: "0 auto", padding: "72px 28px 104px", width: "100%", display: "flex", flexDirection: "column", gap: 28 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Link href="/explore" style={{ color: COLORS.muted, fontSize: 14, fontWeight: 500 }}>
            ← Explore
          </Link>
          <h1 style={{ margin: 0, font: "400 clamp(34px,4.2vw,52px)/1.05 var(--font-instrument-serif), serif", letterSpacing: "-.02em", color: COLORS.accent }}>
            DANDI datasets
          </h1>
          <p style={{ margin: 0, maxWidth: 900, color: COLORS.body, fontSize: 17, lineHeight: 1.6 }}>
            Neurophysiology datasets (dandisets) in the{" "}
            <a href="https://dandiarchive.org" target="_blank" rel="noopener noreferrer" style={{ color: COLORS.accent }}>
              DANDI archive
            </a>
            , with the archive&apos;s own metadata: species, approaches, techniques and contributors for every dandiset,
            and for some the individual files with their subjects and sessions.
          </p>
          <a href="https://github.com/dandi/dandi-schema" target="_blank" rel="noopener noreferrer" style={{ alignSelf: "flex-start", fontSize: 14, fontWeight: 500, color: COLORS.accent }}>
            DANDI schema ↗
          </a>
        </div>

        {loading && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "48px 0", color: COLORS.muted }}>
            <Loader2 size={18} className="animate-spin" /> Loading dandisets…
          </div>
        )}
        {!loading && error && (
          <div style={{ ...CARD_SURFACE, borderColor: "#c0643a", display: "flex", gap: 10, color: "#8c3d1f", fontSize: 14 }}>
            <AlertCircle size={18} style={{ flex: "none", marginTop: 2 }} />
            <div>
              <div style={{ fontWeight: 600 }}>Could not load the dandisets</div>
              <div>{error}</div>
            </div>
          </div>
        )}

        {!loading && !error && (
          <div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 16 }}>
              <input type="search" className="browse-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search id, name, species or approach" aria-label="Search dandisets" />
              {menus.map((m) => (
                <FilterMenu key={m.key} label={m.label} options={m.options} selected={selections[m.key]} onChange={(next) => setFilter(m.key, next)} />
              ))}
            </div>
            <div style={{ marginBottom: 12, font: "500 13px var(--font-plex-mono)", color: COLORS.muted }} role="status">
              {anyActive ? `${shown.length} of ${rows.length} dandisets` : `${rows.length} dandisets`} · asset metadata loaded for {loadedCount}
              {anyActive && (
                <button type="button" className="browse-clear" onClick={clearAll}>
                  Clear search and filters
                </button>
              )}
            </div>
            {shown.length > 0 && (
              <div className="browse-table" style={{ ...CARD_SURFACE, padding: 0, overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                  <thead>
                    <tr>
                      <th style={th}>Dandiset</th>
                      <th style={th}>Species</th>
                      <th style={th}>Approach</th>
                      <th style={{ ...th, textAlign: "right" }}>Files</th>
                      <th style={{ ...th, textAlign: "right" }}>Subjects</th>
                      <th style={{ ...th, textAlign: "right" }}>Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((row, i) => {
                      const last = i === shown.length - 1;
                      return (
                        <tr key={row.id}>
                          <td style={{ ...td(last), minWidth: 280 }}>
                            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                              <Link href={detailHref(row.id)} style={{ color: COLORS.accentPurple, fontWeight: 600 }}>
                                {row.name || row.id}
                              </Link>
                              <span className="browse-id">
                                DANDI:{row.id} · {row.version}
                                {row.assetsLoaded > 0 && <span style={{ color: COLORS.datasets, whiteSpace: "nowrap" }}> · {row.assetsLoaded} assets loaded</span>}
                                {row.patchseqCells > 0 && <span style={{ color: COLORS.datasets, fontWeight: 600, whiteSpace: "nowrap" }}> · {row.patchseqCells} Patch-seq cells</span>}
                              </span>
                            </div>
                          </td>
                          <td style={td(last)}>{row.species.join(", ") || <span style={{ color: COLORS.muted }}>—</span>}</td>
                          <td style={td(last)}>{row.approach.join(", ") || <span style={{ color: COLORS.muted }}>—</span>}</td>
                          <td style={{ ...td(last), textAlign: "right", whiteSpace: "nowrap" }}>{row.files.toLocaleString()}</td>
                          <td style={{ ...td(last), textAlign: "right", whiteSpace: "nowrap" }}>{row.subjects.toLocaleString()}</td>
                          <td style={{ ...td(last), textAlign: "right", whiteSpace: "nowrap" }}>{bytes(row.size)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {shown.length > 0 && (
              <ul className="browse-cards">
                {shown.map((row) => (
                  <li key={row.id} style={{ ...CARD_SURFACE, padding: 16 }}>
                    <Link href={detailHref(row.id)} style={{ color: COLORS.accentPurple, fontWeight: 600 }}>
                      {row.name || row.id}
                    </Link>
                    <dl>
                      <div><dt>ID</dt><dd>DANDI:{row.id}</dd></div>
                      <div><dt>Species</dt><dd>{row.species.join(", ") || "—"}</dd></div>
                      <div><dt>Approach</dt><dd>{row.approach.join(", ") || "—"}</dd></div>
                      <div><dt>Files</dt><dd>{row.files.toLocaleString()} · {bytes(row.size)}</dd></div>
                    </dl>
                  </li>
                ))}
              </ul>
            )}
            {shown.length === 0 && rows.length > 0 && (
              <div style={{ ...CARD_SURFACE, color: COLORS.body, fontSize: 15 }}>
                No dandisets match.{" "}
                <button type="button" className="browse-clear" onClick={clearAll}>
                  Clear search and filters
                </button>
              </div>
            )}
          </div>
        )}
      </section>
      <MarketingFooter />
    </div>
  );
}
