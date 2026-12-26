import type { OewsEstimate, WageColumn } from "./bls";

// Metrics shown on /regions. Pure helpers, safe for client or server.

/** BLS top-code caps for May 2025 ("#" in OEWS). See the BLS schema migration. */
export const TOP_CODE_ANNUAL = 239_200;
export const TOP_CODE_HOURLY = 115;

export const METRICS = {
  emp: { label: "Employment", short: "Employment" },
  jobs1000: { label: "Jobs per 1,000 jobs", short: "Jobs per 1,000" },
  amedian: { label: "Median annual wage", short: "Median annual" },
  amean: { label: "Mean annual wage", short: "Mean annual" },
} as const;

export type MetricKey = keyof typeof METRICS;
export const METRIC_KEYS = Object.keys(METRICS) as MetricKey[];
export const DEFAULT_METRIC: MetricKey = "emp";

export function isMetricKey(s: string): s is MetricKey {
  return Object.hasOwn(METRICS, s);
}

const int = new Intl.NumberFormat("en-US");
const dec3 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/** Label for a metric. Wage metrics switch to hourly for hourly-only jobs. */
export function metricLabel(m: MetricKey, unit: WageUnit = "annual"): { label: string; short: string } {
  if (unit === "hourly" && m === "amedian") return { label: "Median hourly wage", short: "Median hourly" };
  if (unit === "hourly" && m === "amean") return { label: "Mean hourly wage", short: "Mean hourly" };
  return METRICS[m];
}

/** Formats a metric value (legend ends, table cells). */
export function formatMetric(m: MetricKey, n: number, unit: WageUnit = "annual"): string {
  switch (m) {
    case "emp": return int.format(n);
    case "jobs1000": return dec3.format(n);
    default: return formatWage(unit, n);
  }
}

export type MetricCell = {
  /** Value used for sorting and map bins. Top-coded wages use the cap. null = no value. */
  value: number | null;
  shown: string;
  /** Wage at or above the BLS cap; value is the cap. */
  topCoded?: boolean;
};

const WAGE_COL: Record<WageUnit, Record<"amedian" | "amean", WageColumn>> = {
  annual: { amedian: "a_median", amean: "a_mean" },
  hourly: { amedian: "h_median", amean: "h_mean" },
};

/** Value and printed text for one metric of one area, with BLS markers applied. */
export function metricCell(r: OewsEstimate, m: MetricKey, unit: WageUnit = "annual"): MetricCell {
  const none = (shown: string): MetricCell => ({ value: null, shown });
  switch (m) {
    case "emp":
      return r.tot_emp === null
        ? none(r.suppressed.employment ? "Not released" : "No estimate")
        : { value: r.tot_emp, shown: formatMetric(m, r.tot_emp) };
    case "jobs1000": {
      const v = r.jobs_1000;
      return v === null
        ? none(r.suppressed.areaShare ? "Not released" : "No estimate")
        : { value: v, shown: formatMetric(m, v) };
    }
    case "amedian":
    case "amean": {
      const col = WAGE_COL[unit][m];
      const cap = unit === "hourly" ? TOP_CODE_HOURLY : TOP_CODE_ANNUAL;
      if (r.top_coded.includes(col)) {
        return { value: cap, shown: `at least ${formatWage(unit, cap)}`, topCoded: true };
      }
      const v = r[col];
      if (v !== null) return { value: v, shown: formatWage(unit, v) };
      if (unit === "annual" && r.hourly_only) return none("Hourly wage only");
      if (unit === "hourly" && r.annual_only) return none("Annual wage only");
      return none((unit === "hourly" ? r.suppressed.hourly : r.suppressed.annual) ? "Not released" : "No estimate");
    }
  }
}

export type WageUnit = "annual" | "hourly";

export const PERCENTILES = [
  { key: "pct10", label: "10th percentile", short: "10th" },
  { key: "pct25", label: "25th percentile", short: "25th" },
  { key: "median", label: "Median", short: "Median" },
  { key: "pct75", label: "75th percentile", short: "75th" },
  { key: "pct90", label: "90th percentile", short: "90th" },
] as const;

export type PercentileKey = (typeof PERCENTILES)[number]["key"];

export type WagePoint = {
  /** Position on the chart. Top-coded wages sit at the cap. null = no value. */
  value: number | null;
  shown: string;
  topCoded: boolean;
};

const usdCents = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export function formatWage(unit: WageUnit, n: number): string {
  return unit === "hourly" ? usdCents.format(n) : usd.format(n);
}

/** Hourly when BLS released only hourly wages for any of the rows; otherwise annual. */
export function wageUnit(rows: OewsEstimate[]): WageUnit {
  return rows.some((r) => r.hourly_only) ? "hourly" : "annual";
}

/** 10th to 90th percentile wages for one area, with BLS markers applied. */
export function wagePercentiles(r: OewsEstimate, unit: WageUnit): Record<PercentileKey, WagePoint> {
  const prefix = unit === "hourly" ? "h_" : "a_";
  const cap = unit === "hourly" ? TOP_CODE_HOURLY : TOP_CODE_ANNUAL;
  const missing = unit === "hourly"
    ? (r.annual_only ? "Annual wage only" : r.suppressed.hourly ? "Not released" : "No estimate")
    : (r.hourly_only ? "Hourly wage only" : r.suppressed.annual ? "Not released" : "No estimate");
  const out = {} as Record<PercentileKey, WagePoint>;
  for (const p of PERCENTILES) {
    const col = `${prefix}${p.key}` as WageColumn;
    const v = r[col];
    out[p.key] = r.top_coded.includes(col)
      ? { value: cap, shown: `at least ${formatWage(unit, cap)}`, topCoded: true }
      : v !== null
        ? { value: v, shown: formatWage(unit, v), topCoded: false }
        : { value: null, shown: missing, topCoded: false };
  }
  return out;
}

/** Areas ranked by one metric, highest first; areas with no value last, by name. Used by /regions table and CSV. */
export function rankAreas(rows: OewsEstimate[], metric: MetricKey, unit: WageUnit = "annual") {
  return rows
    .map((r) => ({ r, cells: Object.fromEntries(METRIC_KEYS.map((k) => [k, metricCell(r, k, unit)])) as Record<MetricKey, MetricCell> }))
    .sort((a, b) => {
      const x = a.cells[metric].value;
      const y = b.cells[metric].value;
      if (x === null || y === null) return x === y ? a.r.area_title.localeCompare(b.r.area_title) : x === null ? 1 : -1;
      return y - x || a.r.area_title.localeCompare(b.r.area_title);
    });
}
