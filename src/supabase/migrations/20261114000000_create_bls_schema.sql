-- BLS Occupational Employment and Wage Statistics (OEWS), built against the
-- May 2025 "all data" file. Loaded by scripts/load.py from data/bls/
-- (built by scripts/build_bls_csv.py).
--
-- Lives in the onet schema with a bls_ prefix so it inherits the same
-- privileges: no access for anon/authenticated (revoked by default privileges
-- in 20261014000000), read through the app's direct Postgres connection.
--
-- Source markers:
--   **  employment estimate not available  -> NULL + emp_na / area_share_na / industry_share_na
--   *   wage estimate not available        -> NULL + hourly_na / annual_na / mean_prse_na
--   #   wage >= $115.00/hr or $239,200/yr  -> NULL + column name listed in top_coded
--   ~   under 0.5% of establishments report the occupation -> NULL pct_rpt + pct_rpt_under_half
-- A NULL with every flag false means the field does not apply to that kind of
-- estimate (e.g. jobs_1000 for national rows).

create table onet.bls_release_info (
  release      text primary key,              -- e.g. 'May 2025'
  release_name text,
  source_url   text,
  license      text,
  loaded_at    timestamptz not null default now()
);
comment on table onet.bls_release_info is 'The BLS OEWS release currently loaded. One row; replaced on every load.';

create table onet.bls_area (
  area       text primary key check (area ~ '^\d{2}(\d{3}|\d{5})?$'),
  area_title text not null,
  area_type  smallint not null check (area_type in (1, 2, 3, 4, 6)),
  prim_state text not null,
  unique (area, area_type)                    -- target of the composite FK below
);
comment on table onet.bls_area is 'OEWS areas. area_type: 1 U.S., 2 state, 3 U.S. territory, 4 metropolitan statistical area (MSA), 6 nonmetropolitan area. prim_state: primary state (US for national).';

create table onet.bls_industry (
  naics       text primary key,
  naics_title text not null
);
comment on table onet.bls_industry is 'NAICS industries and OEWS industry groupings (000000 = cross-industry). The level (i_group) is on bls_oews_estimate because some industries appear at two levels.';

create table onet.bls_ownership (
  own_code smallint primary key,
  label    text not null
);
comment on table onet.bls_ownership is 'OEWS ownership types (1235 = all ownerships).';

create table onet.bls_occupation (
  occ_code  text primary key check (occ_code ~ '^\d{2}-\d{4}$'),
  occ_title text not null
);
comment on table onet.bls_occupation is 'SOC and OEWS-specific occupation codes at every level (total, major, minor, broad, detailed).';

create table onet.bls_oews_estimate (
  area              text not null,
  area_type         smallint not null,        -- copied from bls_area for indexing
  naics             text not null references onet.bls_industry,
  i_group           text not null check (i_group in (
                      'cross-industry', 'cross-industry, ownership', 'sector',
                      '3-digit', '3-digit, ownership', '4-digit', '4-digit, ownership',
                      '5-digit', '6-digit')),
  own_code          smallint not null references onet.bls_ownership,
  occ_code          text not null references onet.bls_occupation,
  o_group           text not null check (o_group in ('total', 'major', 'minor', 'broad', 'detailed')),

  tot_emp           integer,                  -- rounded to nearest 10, excludes self-employed
  emp_prse          numeric,
  jobs_1000         numeric,
  loc_quotient      numeric,
  pct_total         numeric,
  pct_rpt           smallint,

  h_mean            numeric,
  a_mean            integer,
  mean_prse         numeric,
  h_pct10           numeric,
  h_pct25           numeric,
  h_median          numeric,
  h_pct75           numeric,
  h_pct90           numeric,
  a_pct10           integer,
  a_pct25           integer,
  a_median          integer,
  a_pct75           integer,
  a_pct90           integer,

  annual_only       boolean not null,         -- source "annual": only annual wages released
  hourly_only       boolean not null,         -- source "hourly": only hourly wages released

  emp_na             boolean not null,        -- ** on tot_emp, emp_prse
  area_share_na      boolean not null,        -- ** on jobs_1000, loc_quotient
  industry_share_na  boolean not null,        -- ** on pct_total, pct_rpt
  hourly_na          boolean not null,        -- * on all h_ wages
  annual_na          boolean not null,        -- * on all a_ wages
  mean_prse_na       boolean not null,        -- * on mean_prse
  pct_rpt_under_half boolean not null,        -- ~ on pct_rpt
  top_coded          text[] not null default '{}',  -- wage columns at or above the # cap

  -- Aggregated occupations appear twice (broad and detailed) and some
  -- industries twice (3-digit and 4-digit), so both levels are in the key.
  primary key (area, naics, i_group, own_code, occ_code, o_group),
  foreign key (area, area_type) references onet.bls_area (area, area_type),

  check (top_coded <@ array['h_mean', 'h_pct10', 'h_pct25', 'h_median', 'h_pct75', 'h_pct90',
                            'a_mean', 'a_pct10', 'a_pct25', 'a_median', 'a_pct75', 'a_pct90']),
  check (not emp_na or (tot_emp is null and emp_prse is null)),
  check (not area_share_na or (jobs_1000 is null and loc_quotient is null)),
  check (not industry_share_na or (pct_total is null and pct_rpt is null)),
  check (not hourly_na or num_nonnulls(h_mean, h_pct10, h_pct25, h_median, h_pct75, h_pct90) = 0),
  check (not annual_na or num_nonnulls(a_mean, a_pct10, a_pct25, a_median, a_pct75, a_pct90) = 0),
  check (not mean_prse_na or mean_prse is null),
  check (not pct_rpt_under_half or pct_rpt is null)
);
comment on table onet.bls_oews_estimate is 'Source: OEWS all_data, sheet "All <release> data". One row per area x industry x ownership x occupation. Markers are NULL plus a flag; see migration header.';
comment on column onet.bls_oews_estimate.top_coded is 'Wage columns BLS reports only as "#" (at or above $115.00/hr or $239,200/yr for May 2025). Their value is NULL.';

-- "One occupation across areas" (cross-industry, all ownerships).
create index bls_oews_estimate_occ_area_type_idx
  on onet.bls_oews_estimate (occ_code, area_type)
  where naics = '000000' and own_code = 1235;
-- National industry breakdowns for one occupation.
create index bls_oews_estimate_occ_naics_idx
  on onet.bls_oews_estimate (occ_code, naics)
  where area_type = 1;
create index on onet.bls_area (area_type, prim_state);

-- ---------------------------------------------------------------------------
-- O*NET to OEWS crosswalk
-- ---------------------------------------------------------------------------

create table onet.onet_oews_crosswalk (
  onetsoc_code text not null references onet.occupation_data,
  occ_code     text not null references onet.bls_occupation,
  match_type   text not null check (match_type in ('direct', 'aggregate')),
  primary key (onetsoc_code, occ_code)
);
create index on onet.onet_oews_crosswalk (occ_code);
comment on table onet.onet_oews_crosswalk is 'Links O*NET-SOC codes to OEWS detailed occupations. direct: same 6-digit SOC. aggregate: OEWS publishes one combined code for several SOC occupations (BLS OEWS FAQ), so every O*NET code under it shares that estimate.';
