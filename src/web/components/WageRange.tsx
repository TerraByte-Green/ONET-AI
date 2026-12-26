import type { OewsEstimate } from "@/lib/bls";
import {
  formatWage, PERCENTILES, TOP_CODE_ANNUAL, TOP_CODE_HOURLY, wagePercentiles, wageUnit, type WageUnit,
} from "@/lib/bls-metrics";

export type WageArea = { label: string; row: OewsEstimate };

const NICE = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** Smallest "round" number at or above n. */
function niceMax(n: number): number {
  const p = 10 ** Math.floor(Math.log10(n));
  return (NICE.find((s) => s * p >= n) ?? 10) * p;
}

/**
 * Wage range per area on one shared scale from $0 (web/DESIGN.md Charts):
 * Earth Brown line 10th to 90th, Tech Teal bar 25th to 75th, Earth Brown tick
 * at the median. Median printed beside each row; all five values in the table.
 * Top-coded wages sit at the cap with a dashed line past it ("at least $X").
 */
export function WageRange({ id, areas }: { id: string; areas: WageArea[] }) {
  const unit: WageUnit = wageUnit(areas.map((a) => a.row));
  const rows = areas.map((a) => ({ ...a, p: wagePercentiles(a.row, unit) }));
  const values = rows.flatMap((r) => PERCENTILES.map((x) => r.p[x.key].value)).filter((v): v is number => v !== null);
  const cap = unit === "hourly" ? TOP_CODE_HOURLY : TOP_CODE_ANNUAL;
  const anyTopCoded = rows.some((r) => PERCENTILES.some((x) => r.p[x.key].topCoded));
  const unitWord = unit === "hourly" ? "hourly" : "annual";

  if (!values.length) {
    return <p className="tbg-prose" role="status">BLS did not release wage percentiles for this job in these areas.</p>;
  }

  const max = niceMax(Math.max(...values) * (anyTopCoded ? 1.04 : 1));
  const pos = (v: number) => `${(v / max) * 100}%`;
  // 3 ticks: more would overlap at phone width.
  const ticks = [0, 0.5, 1].map((f) => f * max);
  const onlyNote = areas.some((a) => a.row.hourly_only)
    ? "BLS released only hourly wages for this job, because workers in it are paid by the hour but usually do not work 40 hours a week."
    : areas.some((a) => a.row.annual_only)
      ? "BLS released only annual wages for this job, because workers in it are usually paid a yearly rate but do not work a standard 2,080-hour year (for example, teachers)."
      : null;

  return (
    <figure className="flex flex-col gap-4" aria-labelledby={`${id}-caption`}>
      <figcaption id={`${id}-caption`} className="tbg-prose">
        Range of {unitWord} wages. Half of workers earn between the 25th and 75th percentile.
        {onlyNote ? <> {onlyNote}</> : null}
        {anyTopCoded ? <> BLS does not publish wages at or above {formatWage(unit, cap)}; those read &ldquo;at least {formatWage(unit, cap)}&rdquo;.</> : null}
      </figcaption>

      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Chart key">
        <li className="flex items-center gap-2">
          <span className="block h-0.5 w-6 bg-earth" aria-hidden="true" />10th to 90th percentile
        </li>
        <li className="flex items-center gap-2">
          <span className="block h-3 w-6 bg-teal" aria-hidden="true" />25th to 75th percentile
        </li>
        <li className="flex items-center gap-2">
          <span className="block h-4 w-[3px] bg-earth" aria-hidden="true" />Median
        </li>
      </ul>

      <div aria-hidden="true" className="flex flex-col gap-3">
        {rows.map(({ label, p }) => {
          const lo = p.pct10.value ?? p.pct25.value;
          const hi = p.pct90.value ?? p.pct75.value;
          const title = PERCENTILES.map((x) => `${x.short}: ${p[x.key].shown}`).join(", ");
          return (
            <div key={label} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[12rem_minmax(0,1fr)_10rem]" title={`${label}. ${title}`}>
              <span className="font-medium leading-tight">{label}</span>
              <span className="relative block h-6">
                {lo !== null && hi !== null ? (
                  <span className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-earth" style={{ left: pos(lo), width: `calc(${pos(hi)} - ${pos(lo)})` }} />
                ) : null}
                {p.pct90.topCoded ? (
                  <span className="absolute top-1/2 right-0 -translate-y-1/2 border-t-2 border-dashed border-earth" style={{ left: pos(cap) }} />
                ) : null}
                {p.pct25.value !== null && p.pct75.value !== null ? (
                  <span className="absolute top-1 bottom-1 rounded-[2px] bg-teal" style={{ left: pos(p.pct25.value), width: `calc(${pos(p.pct75.value)} - ${pos(p.pct25.value)})` }} />
                ) : null}
                {p.median.value !== null ? (
                  <span className="absolute top-0 bottom-0 w-[3px] -translate-x-1/2 bg-earth" style={{ left: pos(p.median.value) }} />
                ) : null}
              </span>
              <span className="col-start-2 text-sm tabular-nums sm:col-start-auto sm:text-base">
                Median {p.median.shown}
              </span>
            </div>
          );
        })}
        <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-3 sm:grid-cols-[12rem_minmax(0,1fr)_10rem]">
          <span />
          <span className="relative block h-5 border-t border-earth text-sm tabular-nums">
            {ticks.map((t, i) => (
              <span
                key={t}
                className={`absolute top-1 ${i === 0 ? "" : i === ticks.length - 1 ? "-translate-x-full" : "-translate-x-1/2"}`}
                style={{ left: pos(t) }}
              >
                {formatWage(unit, t).replace(/\.00$/, "")}
              </span>
            ))}
          </span>
        </div>
      </div>

      <div className="tbg-table-wrap" tabIndex={0} role="region" aria-labelledby={`${id}-table-caption`}>
        <table className="tbg-table">
          <caption id={`${id}-table-caption`} className="sr-only">{`${unitWord} wage percentiles`}</caption>
          <thead>
            <tr>
              <th scope="col">Area</th>
              {PERCENTILES.map((x) => <th key={x.key} scope="col" className="text-right">{x.short}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ label, p }) => (
              <tr key={label}>
                <td>{label}</td>
                {PERCENTILES.map((x) => (
                  <td key={x.key} className={`whitespace-nowrap text-right tabular-nums${x.key === "median" ? " font-medium" : ""}`}>
                    {p[x.key].shown}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
