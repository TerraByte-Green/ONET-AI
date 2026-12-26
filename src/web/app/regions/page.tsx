import type { Metadata } from "next";
import Link from "next/link";
import { BlsDataNotes, BlsGroupNote, NoBlsEstimate } from "@/components/BlsNotes";
import { Container, PageHeader, PixelLabel, ScorePins, SectionHeading, ShadowBox } from "@/components/brand";
import { DatabaseError, loadOrNull } from "@/components/DatabaseError";
import { DownloadCsv } from "@/components/DownloadCsv";
import { StateMap, type StateValue } from "@/components/StateMap";
import { WageRange } from "@/components/WageRange";
import {
  getBlsReleaseInfo, getMetroEstimates, getNationalEstimate, getStateEstimates,
  type BlsReleaseInfo, type OewsEstimate, type OewsMatch,
} from "@/lib/bls";
import {
  DEFAULT_METRIC, formatMetric, isMetricKey, METRIC_KEYS, metricCell, metricLabel, type MetricKey, rankAreas,
  wageUnit, type WageUnit,
} from "@/lib/bls-metrics";
import {
  getInterests, getOccupation, getRatings, getReleaseInfo, searchOccupations,
  type InterestScore, type Occupation, type Rating, type ReleaseInfo,
} from "@/lib/onet";
import { hrefWith, param } from "@/lib/url";
import { zoneExplained, zonePixel } from "@/lib/zones";

export const metadata: Metadata = { title: "Jobs and wages by region" };
export const dynamic = "force-dynamic";

const PICK_RESULTS = 8;
const PANEL_SKILLS = 5;

type RegionsState = { code: string; metric: MetricKey; state: string; q: string };

function regionsHref(s: RegionsState, change: Partial<RegionsState> = {}, hash = ""): string {
  const n = { ...s, ...change };
  return hrefWith("/regions", {
    code: n.code,
    metric: n.metric === DEFAULT_METRIC ? undefined : n.metric,
    state: n.state,
    q: n.q,
  }) + hash;
}

function csvHref(s: RegionsState, table: "states" | "metros" | "wages"): string {
  return hrefWith("/regions/csv", {
    code: s.code, table, metric: table === "wages" || s.metric === DEFAULT_METRIC ? undefined : s.metric, state: s.state,
  });
}

// URL state: ?code=<O*NET code>&metric=<emp|jobs1000|amedian|amean>&state=<2-letter>&q=<job search>
export default async function RegionsPage({ searchParams }: PageProps<"/regions">) {
  const sp = await searchParams;
  const codeParam = param(sp, "code");
  const metricParam = param(sp, "metric");
  const stateParam = param(sp, "state").toUpperCase();
  const state: RegionsState = {
    code: /^\d{2}-\d{4}\.\d{2}$/.test(codeParam) ? codeParam : "",
    metric: isMetricKey(metricParam) ? metricParam : DEFAULT_METRIC,
    state: /^[A-Z]{2}$/.test(stateParam) ? stateParam : "",
    q: param(sp, "q").slice(0, 100),
  };

  const data = await loadOrNull("regions", async () => {
    const [job, found, states, national, interests, skills, onetRelease, blsRelease] = await Promise.all([
      state.code ? getOccupation(state.code) : Promise.resolve(null),
      state.q ? searchOccupations(state.q, 1) : Promise.resolve(null),
      state.code ? getStateEstimates(state.code) : Promise.resolve(null),
      state.code ? getNationalEstimate(state.code) : Promise.resolve(null),
      state.code ? getInterests(state.code) : Promise.resolve([]),
      state.code ? getRatings("essential-skills", state.code) : Promise.resolve([]),
      getReleaseInfo(),
      getBlsReleaseInfo(),
    ]);
    // Unknown state codes fall back to all areas.
    const stateKnown = !!states?.rows.some((r) => r.prim_state === state.state);
    const metros = job && states ? await getMetroEstimates(job.onetsoc_code, stateKnown ? state.state : undefined) : null;
    return {
      job, found, states, metros, stateKnown, national: national?.rows[0] ?? null, interests, skills, onetRelease, blsRelease,
    };
  });

  return (
    <Container className="py-10">
      <PageHeader title="Jobs and wages by region">
        <p>
          Pick a job to see how many people do it and what it pays in each state and metro area. Estimates are from the
          U.S. Bureau of Labor Statistics (BLS) Occupational Employment and Wage Statistics.
        </p>
      </PageHeader>
      {data ? (
        <RegionsBody
          state={{ ...state, code: data.job?.onetsoc_code ?? "", state: data.stateKnown ? state.state : "" }}
          {...data}
        />
      ) : <DatabaseError />}
    </Container>
  );
}

type Found = Awaited<ReturnType<typeof searchOccupations>> | null;
type Estimates = { match: OewsMatch; rows: OewsEstimate[] } | null;

function RegionsBody({ state, job, found, states, metros, national, interests, skills, onetRelease, blsRelease }: {
  state: RegionsState;
  job: Occupation | null;
  found: Found;
  states: Estimates;
  metros: Estimates;
  national: OewsEstimate | null;
  interests: InterestScore[];
  skills: Rating[];
  onetRelease: ReleaseInfo | null;
  blsRelease: BlsReleaseInfo | null;
}) {
  const m = state.metric;
  const selectedRow = states?.rows.find((r) => r.prim_state === state.state);
  // Hourly-only jobs (e.g. actors): wage metrics use hourly wages, same as the wage chart.
  const unit = wageUnit([...(national ? [national] : []), ...(states?.rows ?? [])]);
  const label = (k: MetricKey) => metricLabel(k, unit).label;
  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="job">
        <SectionHeading id="job">Job</SectionHeading>
        {job ? (
          <OnetPanel job={job} interests={interests} skills={skills} />
        ) : (
          <p className="tbg-prose mb-4">No job picked yet. Search for one below.</p>
        )}
        <PickJob state={state} found={found} hasJob={!!job} />
      </section>

      {job && !states ? <NoBlsEstimate title={job.title} /> : null}

      {job && states ? (
        <>
          <form action="/regions" method="get" className="flex flex-wrap items-end gap-4">
            <input type="hidden" name="code" value={state.code} />
            <div>
              <label htmlFor="r-metric" className="mb-1 block font-medium">Show</label>
              <select id="r-metric" name="metric" defaultValue={m} className="tbg-input">
                {METRIC_KEYS.map((k) => <option key={k} value={k}>{label(k)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="r-state" className="mb-1 block font-medium">State or territory</label>
              <select id="r-state" name="state" defaultValue={state.state} className="tbg-input">
                <option value="">All states and territories</option>
                {[...states.rows].sort((a, b) => a.area_title.localeCompare(b.area_title)).map((r) => (
                  <option key={r.area} value={r.prim_state}>{r.area_title}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="tbg-btn tbg-btn-primary">Update</button>
          </form>

          <BlsGroupNote code={job.onetsoc_code} match={states.match} />

          <section aria-labelledby="wages">
            <SectionHeading id="wages">
              Wage range{selectedRow ? `: U.S. and ${selectedRow.area_title}` : " in the U.S."}
            </SectionHeading>
            <WageRange
              id="wage-range"
              areas={[
                ...(national ? [{ label: "United States", row: national }] : []),
                ...(selectedRow ? [{ label: selectedRow.area_title, row: selectedRow }] : []),
              ]}
            />
            {!selectedRow ? <p className="mt-3 text-sm">Pick a state to compare its wages with the U.S.</p> : null}
            <div className="mt-4">
              <DownloadCsv href={csvHref(state, "wages")} filename={`regions-wages-${state.code}.csv`} variant="secondary" />
            </div>
          </section>

          <section aria-labelledby="by-state">
            <SectionHeading id="by-state">{label(m)} by state</SectionHeading>
            <div className="mb-6 max-w-4xl">
              <StateMap
                id="regions-map"
                values={stateValues(states.rows, state, unit)}
                metricLabel={label(m).toLowerCase()}
                format={(n) => formatMetric(m, n, unit)}
                selected={selectedRow?.area}
              />
            </div>
            <p className="mb-3 text-sm">Pick a state on the map or in the table to list its metro areas.</p>
            <AreaTable
              id="state-table"
              caption={`States and territories ranked by ${label(m).toLowerCase()}`}
              rows={states.rows}
              metric={m}
              unit={unit}
              areaHref={(r) => regionsHref(state, { state: r.prim_state, q: "" }, "#metros")}
              selectedArea={selectedRow?.area}
            />
            <div className="mt-4">
              <DownloadCsv href={csvHref(state, "states")} filename={`regions-states-${state.code}.csv`} variant="secondary" />
            </div>
          </section>

          <section aria-labelledby="metros">
            <SectionHeading id="metros">
              Metro and nonmetro areas{selectedRow ? ` in ${selectedRow.area_title}` : ""}
            </SectionHeading>
            <p className="tbg-prose mb-3">
              {selectedRow ? (
                <>
                  Areas listed under their main state. A metro area that crosses state lines shows under one state
                  only. <Link href={regionsHref(state, { state: "", q: "" }, "#metros")}>Show all areas</Link>
                </>
              ) : (
                "All areas. Pick a state above to narrow the list."
              )}
            </p>
            {metros && metros.rows.length ? (
              <AreaTable
                id="metro-table"
                caption={`Metro and nonmetro areas ranked by ${label(m).toLowerCase()}`}
                rows={metros.rows}
                metric={m}
                unit={unit}
              />
            ) : null}
            {metros && metros.rows.length ? (
              <div className="mt-4">
                <DownloadCsv
                  href={csvHref(state, "metros")}
                  filename={`regions-metros-${state.code}${selectedRow ? `-${selectedRow.prim_state}` : ""}.csv`}
                  variant="secondary"
                />
              </div>
            ) : (
              <p className="tbg-prose" role="status">BLS has no metro area estimates for this job here.</p>
            )}
          </section>
        </>
      ) : null}

      <section aria-labelledby="data-notes">
        <SectionHeading id="data-notes">About these numbers</SectionHeading>
        <BlsDataNotes onet={onetRelease} bls={blsRelease} />
      </section>
    </div>
  );
}

/** O*NET summary for the picked job; same sources and order as /occupations/[code]. */
function OnetPanel({ job, interests, skills }: { job: Occupation; interests: InterestScore[]; skills: Rating[] }) {
  const page = `/occupations/${job.onetsoc_code}`;
  return (
    <ShadowBox className="mb-6 flex max-w-3xl flex-col gap-4">
      <div>
        <h3 className="text-xl">
          <Link href={page}>{job.title}</Link>
        </h3>
        <p className="flex flex-wrap items-center gap-3 text-sm">
          <span className="tabular-nums">O*NET code {job.onetsoc_code}</span>
          {job.job_zone ? <PixelLabel text={zonePixel(job.job_zone)} /> : null}
        </p>
        {job.job_zone && job.job_zone_name ? (
          <p className="mt-1">{zoneExplained({ job_zone: job.job_zone, name: job.job_zone_name })}.</p>
        ) : null}
      </div>

      <div>
        <h4 className="font-medium">Career interests</h4>
        {interests.length ? (
          <p>
            Top 3: {interests.slice(0, 3).map((r) => `${r.element_name} (${r.value.toFixed(1)} of 7)`).join(", ")}.{" "}
            <Link href={`${page}#interests`}>All interests</Link>
          </p>
        ) : <p>O*NET has no career interest scores for this job yet.</p>}
      </div>

      <div>
        <h4 className="mb-2 font-medium">Top essential skills</h4>
        {skills.length ? (
          <>
            <ul className="flex flex-col gap-2">
              {skills.slice(0, PANEL_SKILLS).map((r) => (
                <li key={r.element_id} className="grid gap-1 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-center">
                  <span>{r.element_name}</span>
                  <ScorePins scale="importance" value={r.importance} hideLabel />
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm">
              Importance to the job, rated 1 to 5. <Link href={`${page}#essential-skills`}>All skills</Link>
            </p>
          </>
        ) : <p>O*NET has no essential skills ratings for this job yet.</p>}
      </div>

      <p>
        <Link href={page}>Full job details</Link>
      </p>
    </ShadowBox>
  );
}

function stateValues(rows: OewsEstimate[], state: RegionsState, unit: WageUnit): StateValue[] {
  return rows.map((r) => {
    const c = metricCell(r, state.metric, unit);
    return {
      fips: r.area,
      name: r.area_title,
      value: c.value,
      shown: c.shown,
      href: regionsHref(state, { state: r.prim_state, q: "" }, "#metros"),
    };
  });
}

function PickJob({ state, found, hasJob }: { state: RegionsState; found: Found; hasJob: boolean }) {
  const options = found?.rows.slice(0, PICK_RESULTS) ?? [];
  return (
    <div>
      <form action="/regions" method="get" role="search" className="flex max-w-2xl flex-col gap-3 sm:flex-row">
        {state.code ? <input type="hidden" name="code" value={state.code} /> : null}
        {state.metric !== DEFAULT_METRIC ? <input type="hidden" name="metric" value={state.metric} /> : null}
        {state.state ? <input type="hidden" name="state" value={state.state} /> : null}
        <label htmlFor="r-q" className="sr-only">{hasJob ? "Find a different job" : "Find a job"}</label>
        <input
          id="r-q"
          name="q"
          type="search"
          required
          maxLength={100}
          autoComplete="off"
          defaultValue={state.q}
          placeholder="Find a job, like nurse or 15-1252"
          className="tbg-input flex-1"
        />
        <button type="submit" className="tbg-btn tbg-btn-secondary">{hasJob ? "Change job" : "Find job"}</button>
      </form>
      {found && state.q ? (
        options.length ? (
          <ul className="mt-4 divide-y divide-earth border-y border-earth" aria-label={`Jobs matching ${state.q}`}>
            {options.map((o) => (
              <li key={o.onetsoc_code} className="flex flex-wrap items-baseline gap-x-3 py-2">
                <span>{o.title}</span>
                <span className="text-sm tabular-nums">{o.onetsoc_code}</span>
                <Link href={regionsHref(state, { code: o.onetsoc_code, q: "" })} className="ml-auto">
                  Pick<span className="sr-only"> {o.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 tbg-prose" role="status">
            No jobs match &ldquo;{state.q}&rdquo;. Try a shorter word or a job code like 15-1252.
          </p>
        )
      ) : null}
    </div>
  );
}

/** Areas ranked by the chosen metric, highest first; areas with no value last. Shows every metric. */
function AreaTable({ id, caption, rows, metric, unit, areaHref, selectedArea }: {
  id: string;
  caption: string;
  rows: OewsEstimate[];
  metric: MetricKey;
  unit: WageUnit;
  areaHref?: (r: OewsEstimate) => string;
  selectedArea?: string;
}) {
  const ranked = rankAreas(rows, metric, unit);
  return (
    <div className="tbg-table-wrap" tabIndex={0} role="region" aria-labelledby={`${id}-caption`}>
      <table className="tbg-table">
        <caption id={`${id}-caption`} className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Rank</th>
            <th scope="col">Area</th>
            {METRIC_KEYS.map((k) => (
              <th key={k} scope="col" className="text-right" aria-sort={k === metric ? "descending" : undefined}>
                {metricLabel(k, unit).short}
                {k === metric ? <span aria-hidden="true"> ▼</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ranked.map(({ r, cells }, i) => (
            <tr key={r.area} className={r.area === selectedArea ? "bg-sun" : undefined}>
              <td className="tabular-nums">{cells[metric].value === null ? "" : i + 1}</td>
              <td>
                {areaHref ? (
                  <Link href={areaHref(r)} aria-current={r.area === selectedArea ? "true" : undefined}>
                    {r.area_title}
                  </Link>
                ) : r.area_title}
              </td>
              {METRIC_KEYS.map((k) => (
                <td key={k} className={`whitespace-nowrap text-right tabular-nums${k === metric ? " font-medium" : ""}`}>
                  {cells[k].shown}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
