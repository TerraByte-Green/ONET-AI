import type { NextRequest } from "next/server";
import { getMetroEstimates, getNationalEstimate, getStateEstimates, type OewsEstimate } from "@/lib/bls";
import {
  DEFAULT_METRIC, isMetricKey, METRIC_KEYS, metricLabel, PERCENTILES, rankAreas, wagePercentiles, wageUnit,
} from "@/lib/bls-metrics";
import { csvResponse, toCsv } from "@/lib/csv";

export const dynamic = "force-dynamic";

const TABLES = ["states", "metros", "wages"] as const;
type Table = (typeof TABLES)[number];

// Column name from a label: "Median annual wage" -> "median_annual_wage".
const snake = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

// ?code=<O*NET code>&table=<states|metros|wages>&metric=<key>&state=<2-letter>; same rows as /regions.
export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const code = sp.get("code") ?? "";
  const table = (sp.get("table") ?? "") as Table;
  const metricParam = sp.get("metric") ?? "";
  const metric = isMetricKey(metricParam) ? metricParam : DEFAULT_METRIC;
  const stateParam = (sp.get("state") ?? "").toUpperCase();
  if (!/^\d{2}-\d{4}\.\d{2}$/.test(code) || !TABLES.includes(table)) {
    return new Response("Pick a job and a table first.", { status: 400 });
  }
  try {
    const [states, national] = await Promise.all([getStateEstimates(code), getNationalEstimate(code)]);
    if (!states) return new Response("BLS has no estimate for this job.", { status: 404 });
    const nationalRow = national?.rows[0];
    const unit = wageUnit([...(nationalRow ? [nationalRow] : []), ...states.rows]);
    const selected = states.rows.find((r) => r.prim_state === stateParam);
    const job = { onetsoc_code: code, bls_occ_code: states.match.occ_code, bls_occ_title: states.match.occ_title };
    const base = `regions-${table}-${code}`;

    if (table === "wages") {
      const areas = [...(nationalRow ? [nationalRow] : []), ...(selected ? [selected] : [])];
      const cols = PERCENTILES.map((p) => `${unit}_wage_${snake(p.short)}`);
      const rows = areas.map((r) => {
        const p = wagePercentiles(r, unit);
        const notes = PERCENTILES.filter((x) => p[x.key].topCoded || p[x.key].value === null)
          .map((x) => `${x.short}: ${p[x.key].shown}`);
        return {
          ...job, area_code: r.area, area: r.area_title,
          ...Object.fromEntries(PERCENTILES.map((x, i) => [cols[i], p[x.key].topCoded ? null : p[x.key].value])),
          notes: notes.join("; "),
        };
      });
      return csvResponse(`${base}.csv`, toCsv(
        ["onetsoc_code", "bls_occ_code", "bls_occ_title", "area_code", "area", ...cols, "notes"], rows));
    }

    let source: OewsEstimate[] = states.rows;
    if (table === "metros") {
      const metros = await getMetroEstimates(code, selected ? selected.prim_state : undefined);
      source = metros?.rows ?? [];
    }
    const cols = METRIC_KEYS.map((k) => snake(metricLabel(k, unit).label));
    const rows = rankAreas(source, metric, unit).map(({ r, cells }, i) => ({
      rank: cells[metric].value === null ? null : i + 1,
      ...job, area_code: r.area, area: r.area_title, state: r.prim_state,
      // Top-coded wages are left blank; the note says "at least $X".
      ...Object.fromEntries(METRIC_KEYS.map((k, j) => [cols[j], cells[k].topCoded ? null : cells[k].value])),
      notes: METRIC_KEYS.filter((k) => cells[k].value === null || cells[k].topCoded)
        .map((k) => `${metricLabel(k, unit).short}: ${cells[k].shown}`).join("; "),
    }));
    const suffix = table === "metros" && selected ? `-${selected.prim_state}` : "";
    return csvResponse(`${base}${suffix}.csv`, toCsv(
      ["rank", "onetsoc_code", "bls_occ_code", "bls_occ_title", "area_code", "area", "state", ...cols, "notes"], rows));
  } catch (err) {
    console.error("regions csv failed:", err instanceof Error ? err.message : err);
    return new Response("We couldn't reach the database. Refresh in a minute.", { status: 503 });
  }
}
