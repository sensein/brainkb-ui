// Formatting shared by the /dandi pages.

export type Binding = Record<string, { value?: string } | undefined>;

// The DANDI data, the Patch-seq data (as on /browse/patchseq) and the links
// between them are all loaded into the same graph; the queries take each as a
// parameter, so they can also live in graphs of their own.
const BICAN_BG = "https://brainkb.org/graph/bican-basal-ganglia/";
export const GRAPH = BICAN_BG;
export const PATCHSEQ_GRAPH = BICAN_BG;
export const LINKS_GRAPH = BICAN_BG;
export const DANDISET_IRI = "http://dandiarchive.org/dandiset/";

// "DANDI:000569" or a dandiset IRI -> "000569".
export const dandisetId = (value: string) => value.replace(/^DANDI:/, "").split("/").filter(Boolean).pop() ?? value;

export function bytes(value?: string): string {
  const n = Number(value);
  if (!value || !Number.isFinite(n)) return "";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  const i = n > 0 ? Math.min(units.length - 1, Math.floor(Math.log10(n) / 3)) : 0;
  return `${(n / 1000 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export const date = (value?: string) => (value ? value.slice(0, 10) : "");

// ISO-8601 durations as DANDI records ages: P5110.0D, P55DT77139.889S, P8Y, P2M.
export function age(value?: string): string {
  const m = value?.match(/^P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?/);
  if (!value || !m || !m.slice(1).some(Boolean)) return value ?? "";
  const [, y, mo, w, d] = m.map(Number);
  const days = (d || 0) + 7 * (w || 0);
  if (y) return `${y} y`;
  if (mo) return `${mo} mo`;
  return days >= 730 ? `${(days / 365.25).toFixed(1)} y` : `${Math.round(days)} d`;
}

export const list = (value?: string) => (value ? value.split("; ").filter(Boolean) : []);
