import "server-only";
import { query } from "./db";

// BLS OEWS data access. All estimates are cross-industry, all ownerships
// (via onet.v_onet_oews_wages) except the national industry breakdown.
// Suppressed values are NULL with a flag; see the BLS schema migration header.

export type BlsReleaseInfo = {
  release: string;
  release_name: string | null;
  source_url: string | null;
  license: string | null;
  loaded_at: Date;
};

export async function getBlsReleaseInfo(): Promise<BlsReleaseInfo | null> {
  const rows = await query<BlsReleaseInfo>(
    "select release, release_name, source_url, license, loaded_at from onet.bls_release_info limit 1");
  return rows[0] ?? null;
}

/** OEWS code an O*NET code is reported under. aggregate: BLS reports it as part of occ_title. */
export type OewsMatch = {
  occ_code: string;
  occ_title: string;
  match_type: "direct" | "aggregate";
};

/** 1 U.S., 2 state, 3 territory, 4 metro (MSA), 6 nonmetro. */
export type AreaType = 1 | 2 | 3 | 4 | 6;

export type WageColumn =
  | "h_mean" | "h_pct10" | "h_pct25" | "h_median" | "h_pct75" | "h_pct90"
  | "a_mean" | "a_pct10" | "a_pct25" | "a_median" | "a_pct75" | "a_pct90";

/** Why a value is missing. A NULL with no flag set means the field does not apply. */
export type Suppressed = {
  /** ** on tot_emp, emp_prse */
  employment: boolean;
  /** ** on jobs_1000, loc_quotient */
  areaShare: boolean;
  /** * on hourly wages */
  hourly: boolean;
  /** * on annual wages */
  annual: boolean;
  /** * on mean_prse */
  meanPrse: boolean;
};

export type OewsEstimate = {
  area: string;
  area_title: string;
  area_type: AreaType;
  prim_state: string;
  tot_emp: number | null;
  emp_prse: number | null;
  jobs_1000: number | null;
  loc_quotient: number | null;
  h_mean: number | null;
  a_mean: number | null;
  mean_prse: number | null;
  h_pct10: number | null;
  h_pct25: number | null;
  h_median: number | null;
  h_pct75: number | null;
  h_pct90: number | null;
  a_pct10: number | null;
  a_pct25: number | null;
  a_median: number | null;
  a_pct75: number | null;
  a_pct90: number | null;
  /** Only annual wages released (e.g. teachers). */
  annual_only: boolean;
  /** Only hourly wages released (e.g. actors). */
  hourly_only: boolean;
  suppressed: Suppressed;
  /** Wage columns at or above the BLS cap; value is NULL, show as "at least $X". */
  top_coded: WageColumn[];
};

export type OewsResult<T> = { match: OewsMatch; rows: T[] };

type RawEstimate = {
  area: string; area_title: string; area_type: number; prim_state: string;
  tot_emp: number | null; emp_prse: string | null; jobs_1000: string | null; loc_quotient: string | null;
  h_mean: string | null; a_mean: number | null; mean_prse: string | null;
  h_pct10: string | null; h_pct25: string | null; h_median: string | null; h_pct75: string | null; h_pct90: string | null;
  a_pct10: number | null; a_pct25: number | null; a_median: number | null; a_pct75: number | null; a_pct90: number | null;
  annual_only: boolean; hourly_only: boolean;
  emp_na: boolean; area_share_na: boolean; hourly_na: boolean; annual_na: boolean; mean_prse_na: boolean;
  top_coded: WageColumn[];
};

// pg returns numeric as string.
const num = (v: string | number | null): number | null => (v === null ? null : Number(v));

function toEstimate(r: RawEstimate): OewsEstimate {
  return {
    area: r.area,
    area_title: r.area_title,
    area_type: r.area_type as AreaType,
    prim_state: r.prim_state,
    tot_emp: r.tot_emp,
    emp_prse: num(r.emp_prse),
    jobs_1000: num(r.jobs_1000),
    loc_quotient: num(r.loc_quotient),
    h_mean: num(r.h_mean),
    a_mean: r.a_mean,
    mean_prse: num(r.mean_prse),
    h_pct10: num(r.h_pct10),
    h_pct25: num(r.h_pct25),
    h_median: num(r.h_median),
    h_pct75: num(r.h_pct75),
    h_pct90: num(r.h_pct90),
    a_pct10: r.a_pct10,
    a_pct25: r.a_pct25,
    a_median: r.a_median,
    a_pct75: r.a_pct75,
    a_pct90: r.a_pct90,
    annual_only: r.annual_only,
    hourly_only: r.hourly_only,
    suppressed: {
      employment: r.emp_na,
      areaShare: r.area_share_na,
      hourly: r.hourly_na,
      annual: r.annual_na,
      meanPrse: r.mean_prse_na,
    },
    top_coded: r.top_coded ?? [],
  };
}

const ESTIMATE_COLUMNS = `area, area_title, area_type, prim_state,
  tot_emp, emp_prse, jobs_1000, loc_quotient, h_mean, a_mean, mean_prse,
  h_pct10, h_pct25, h_median, h_pct75, h_pct90,
  a_pct10, a_pct25, a_median, a_pct75, a_pct90,
  annual_only, hourly_only,
  emp_na, area_share_na, hourly_na, annual_na, mean_prse_na, top_coded`;

/** OEWS match for an O*NET-SOC code, or null when BLS has no estimate (e.g. military). */
export async function getOewsMatch(onetsocCode: string): Promise<OewsMatch | null> {
  const rows = await query<OewsMatch>(
    `select x.occ_code, o.occ_title, x.match_type
       from onet.onet_oews_crosswalk x
       join onet.bls_occupation o using (occ_code)
      where x.onetsoc_code = $1`,
    [onetsocCode]);
  return rows[0] ?? null;
}

async function estimates(onetsocCode: string, areaTypes: AreaType[], state?: string)
  : Promise<OewsResult<OewsEstimate> | null> {
  const match = await getOewsMatch(onetsocCode);
  if (!match) return null;
  const params: unknown[] = [onetsocCode, areaTypes];
  let stateSql = "";
  if (state) {
    params.push(state);
    stateSql = "and prim_state = $3";
  }
  const rows = await query<RawEstimate>(
    `select ${ESTIMATE_COLUMNS}
       from onet.v_onet_oews_wages
      where onetsoc_code = $1 and area_type = any($2::smallint[]) ${stateSql}
      order by area_type, area_title`,
    params);
  return { match, rows: rows.map(toEstimate) };
}

/** National (U.S.) estimate. rows has 0 or 1 entries. */
export async function getNationalEstimate(onetsocCode: string) {
  return estimates(onetsocCode, [1]);
}

/** States and DC (area_type 2), then territories (area_type 3). */
export async function getStateEstimates(onetsocCode: string) {
  return estimates(onetsocCode, [2, 3]);
}

/**
 * Metro (4) and nonmetro (6) areas. state filters on the area's primary state,
 * so a metro spanning states is listed under its primary state only.
 */
export async function getMetroEstimates(onetsocCode: string, state?: string) {
  if (state !== undefined && !/^[A-Z]{2}$/.test(state)) throw new Error("state must be a 2-letter code");
  return estimates(onetsocCode, [4, 6], state);
}

export type IndustryEstimate = {
  naics: string;
  naics_title: string;
  /** Ownership BLS publishes for this sector (e.g. private, local government). */
  ownership: string;
  tot_emp: number | null;
  /** Percent of the occupation's national employment in this sector. */
  pct_total: number | null;
  /** Percent of establishments in the sector that report the occupation. */
  pct_rpt: number | null;
  h_median: number | null;
  a_median: number | null;
  h_mean: number | null;
  a_mean: number | null;
  annual_only: boolean;
  hourly_only: boolean;
  suppressed: Suppressed & {
    /** ** on pct_total, pct_rpt */
    industryShare: boolean;
    /** ~ under 0.5% of establishments report the occupation */
    pctRptUnderHalf: boolean;
  };
  top_coded: WageColumn[];
};

type RawIndustry = {
  naics: string; naics_title: string; ownership: string;
  tot_emp: number | null; pct_total: string | null; pct_rpt: number | null;
  h_median: string | null; a_median: number | null; h_mean: string | null; a_mean: number | null;
  annual_only: boolean; hourly_only: boolean;
  emp_na: boolean; area_share_na: boolean; industry_share_na: boolean;
  hourly_na: boolean; annual_na: boolean; mean_prse_na: boolean; pct_rpt_under_half: boolean;
  top_coded: WageColumn[];
};

/**
 * National breakdown by NAICS sector, largest employment first. OEWS publishes
 * one ownership per sector (private for most, government for 99), so one row each.
 */
export async function getNationalIndustryBreakdown(onetsocCode: string)
  : Promise<OewsResult<IndustryEstimate> | null> {
  const match = await getOewsMatch(onetsocCode);
  if (!match) return null;
  const rows = await query<RawIndustry>(
    `select e.naics, i.naics_title, w.label as ownership,
            e.tot_emp, e.pct_total, e.pct_rpt, e.h_median, e.a_median, e.h_mean, e.a_mean,
            e.annual_only, e.hourly_only,
            e.emp_na, e.area_share_na, e.industry_share_na,
            e.hourly_na, e.annual_na, e.mean_prse_na, e.pct_rpt_under_half, e.top_coded
       from onet.bls_oews_estimate e
       join onet.bls_industry i using (naics)
       join onet.bls_ownership w using (own_code)
      where e.occ_code = $1 and e.area_type = 1
        and e.i_group = 'sector' and e.o_group = 'detailed'
      order by e.tot_emp desc nulls last, e.naics`,
    [match.occ_code]);
  return {
    match,
    rows: rows.map((r) => ({
      naics: r.naics,
      naics_title: r.naics_title,
      ownership: r.ownership,
      tot_emp: r.tot_emp,
      pct_total: num(r.pct_total),
      pct_rpt: r.pct_rpt,
      h_median: num(r.h_median),
      a_median: r.a_median,
      h_mean: num(r.h_mean),
      a_mean: r.a_mean,
      annual_only: r.annual_only,
      hourly_only: r.hourly_only,
      suppressed: {
        employment: r.emp_na,
        areaShare: r.area_share_na,
        hourly: r.hourly_na,
        annual: r.annual_na,
        meanPrse: r.mean_prse_na,
        industryShare: r.industry_share_na,
        pctRptUnderHalf: r.pct_rpt_under_half,
      },
      top_coded: r.top_coded ?? [],
    })),
  };
}
