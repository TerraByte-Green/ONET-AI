import { US_MAP_VIEWBOX, US_STATE_SHAPES } from "@/lib/us-state-shapes";

export type StateValue = {
  /** State FIPS code, same as the BLS area code (e.g. "06"). */
  fips: string;
  name: string;
  /** null = no estimate (suppressed or not published). */
  value: number | null;
  /** Printed value, e.g. "12,340" or "at least $239,200". */
  shown: string;
  href?: string;
};

// Light to dark; web/DESIGN.md "Map" rule.
const STEPS = ["white", "chip", "teal", "purple"] as const;
const STEP_FILL: Record<(typeof STEPS)[number], string> = {
  white: "var(--tbg-white)",
  chip: "var(--tbg-chip-green)",
  teal: "var(--tbg-tech-teal)",
  purple: "var(--tbg-deep-purple)",
};
const STEP_NAME = ["lowest quarter", "second quarter", "third quarter", "highest quarter"];

/** Quartile bin (0 to 3) for each value; ties stay in one bin. */
function quartiles(values: number[]): (v: number) => number {
  const sorted = [...values].sort((a, b) => a - b);
  const cut = [0.25, 0.5, 0.75].map((q) => sorted[Math.floor(q * (sorted.length - 1))]);
  return (v) => cut.filter((c) => v > c).length;
}

/**
 * U.S. state choropleth (50 states + DC) as inline SVG. Server-rendered, no JS.
 * Areas not on the map (territories) are listed under it. Each state is a link
 * when href is set, so it gets keyboard focus; a table repeats every value for
 * screen readers.
 */
export function StateMap({
  id,
  values,
  metricLabel,
  format,
  selected,
}: {
  /** Unique per page; used for SVG element ids. */
  id: string;
  values: StateValue[];
  metricLabel: string;
  /** Formats legend range ends. */
  format: (n: number) => string;
  /** FIPS of the highlighted state. */
  selected?: string;
}) {
  const byFips = new Map(values.map((v) => [v.fips, v]));
  const known = values.filter((v) => v.value !== null).map((v) => v.value as number);
  const bin = quartiles(known);
  const onMap = new Set(US_STATE_SHAPES.map((s) => s.fips));
  const offMap = values.filter((v) => !onMap.has(v.fips));

  // Legend ranges from the values actually in each bin; empty bins are left out.
  const ranges = STEPS.map((_, i) => {
    const inBin = known.filter((v) => bin(v) === i);
    return inBin.length ? { min: Math.min(...inBin), max: Math.max(...inBin) } : null;
  });
  const hasMissing = values.some((v) => v.value === null);
  const hatch = `${id}-hatch`;
  const fillFor = (v: StateValue | undefined) =>
    v && v.value !== null ? STEP_FILL[STEPS[bin(v.value)]] : `url(#${hatch})`;
  const describe = (v: StateValue | undefined, name: string) =>
    v && v.value !== null ? `${name}: ${v.shown} (${STEP_NAME[bin(v.value)]})` : `${name}: no estimate`;

  // Selected state drawn last so its outline is not covered by neighbors.
  const shapes = [...US_STATE_SHAPES].sort((a, b) => Number(a.fips === selected) - Number(b.fips === selected));

  return (
    <figure className="tbg-state-map flex flex-col gap-3">
      <svg viewBox={US_MAP_VIEWBOX} className="h-auto w-full" role="group" aria-labelledby={`${id}-title`}>
        <title id={`${id}-title`}>{`Map of ${metricLabel} by state`}</title>
        <defs>
          <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="var(--tbg-white)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--tbg-earth-brown)" strokeWidth="1.5" />
          </pattern>
        </defs>
        {shapes.map((s) => {
          const v = byFips.get(s.fips);
          const label = describe(v, s.name);
          const isSelected = s.fips === selected;
          const path = (
            <path d={s.d} fill={fillFor(v)} fillRule="evenodd" data-selected={isSelected || undefined}>
              <title>{label}</title>
            </path>
          );
          return v?.href ? (
            <a key={s.fips} href={v.href} aria-label={label} aria-current={isSelected ? "true" : undefined}>
              {path}
            </a>
          ) : (
            <g key={s.fips} tabIndex={0} role="img" aria-label={label}>
              {path}
            </g>
          );
        })}
      </svg>

      <figcaption className="flex flex-col gap-2">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label={`${metricLabel} legend`}>
          {ranges.map((r, i) =>
            r ? (
              <li key={STEPS[i]} className="flex items-center gap-2">
                <svg width="18" height="14" aria-hidden="true">
                  <rect x="0.5" y="0.5" width="17" height="13" fill={STEP_FILL[STEPS[i]]} stroke="var(--tbg-earth-brown)" />
                </svg>
                {r.min === r.max ? format(r.min) : `${format(r.min)} to ${format(r.max)}`}
              </li>
            ) : null,
          )}
          {hasMissing && (
            <li className="flex items-center gap-2">
              <svg width="18" height="14" aria-hidden="true">
                <rect x="0.5" y="0.5" width="17" height="13" fill={`url(#${hatch})`} stroke="var(--tbg-earth-brown)" />
              </svg>
              No estimate
            </li>
          )}
        </ul>
        {offMap.length > 0 && (
          <div className="text-sm">
            <span className="font-medium">Not on the map:</span>{" "}
            <ul className="inline">
              {offMap.map((v, i) => (
                <li key={v.fips} className="inline">
                  {i > 0 && "; "}
                  {v.href ? <a href={v.href}>{v.name}</a> : v.name}: {v.value === null ? "no estimate" : v.shown}
                </li>
              ))}
            </ul>
          </div>
        )}
      </figcaption>

      <table className="sr-only">
        <caption>{`${metricLabel} by state`}</caption>
        <thead>
          <tr>
            <th scope="col">State or territory</th>
            <th scope="col">{metricLabel}</th>
          </tr>
        </thead>
        <tbody>
          {[...values].sort((a, b) => a.name.localeCompare(b.name)).map((v) => (
            <tr key={v.fips}>
              <th scope="row">{v.name}</th>
              <td>{v.value === null ? "No estimate" : v.shown}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
