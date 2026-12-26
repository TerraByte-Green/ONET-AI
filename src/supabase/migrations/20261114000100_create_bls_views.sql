-- Readable views over the BLS OEWS tables. security_invoker so they never
-- grant more than the underlying tables do (same as the O*NET v_* views).

-- Every estimate with area, industry, ownership and occupation names.
create view onet.v_bls_oews_estimates with (security_invoker = true) as
select e.area, a.area_title, e.area_type, a.prim_state,
       e.naics, i.naics_title, e.i_group,
       e.own_code, w.label as ownership,
       e.occ_code, o.occ_title, e.o_group,
       e.tot_emp, e.emp_prse, e.jobs_1000, e.loc_quotient, e.pct_total, e.pct_rpt,
       e.h_mean, e.a_mean, e.mean_prse,
       e.h_pct10, e.h_pct25, e.h_median, e.h_pct75, e.h_pct90,
       e.a_pct10, e.a_pct25, e.a_median, e.a_pct75, e.a_pct90,
       e.annual_only, e.hourly_only,
       e.emp_na, e.area_share_na, e.industry_share_na,
       e.hourly_na, e.annual_na, e.mean_prse_na, e.pct_rpt_under_half, e.top_coded
from onet.bls_oews_estimate e
join onet.bls_area a using (area)
join onet.bls_industry i using (naics)
join onet.bls_ownership w using (own_code)
join onet.bls_occupation o using (occ_code);

-- Cross-industry, all-ownership estimates per O*NET occupation, one row per
-- O*NET code x area. o_group = 'detailed' picks one row where an aggregated
-- OEWS code is also published as 'broad'.
create view onet.v_onet_oews_wages with (security_invoker = true) as
select x.onetsoc_code, od.title, x.occ_code, o.occ_title, x.match_type,
       e.area, a.area_title, e.area_type, a.prim_state,
       e.tot_emp, e.emp_prse, e.jobs_1000, e.loc_quotient,
       e.h_mean, e.a_mean, e.mean_prse,
       e.h_pct10, e.h_pct25, e.h_median, e.h_pct75, e.h_pct90,
       e.a_pct10, e.a_pct25, e.a_median, e.a_pct75, e.a_pct90,
       e.annual_only, e.hourly_only,
       e.emp_na, e.area_share_na, e.hourly_na, e.annual_na, e.mean_prse_na, e.top_coded
from onet.onet_oews_crosswalk x
join onet.occupation_data od using (onetsoc_code)
join onet.bls_occupation o using (occ_code)
join onet.bls_oews_estimate e
  on e.occ_code = x.occ_code
 and e.naics = '000000'
 and e.i_group = 'cross-industry'
 and e.own_code = 1235
 and e.o_group = 'detailed'
join onet.bls_area a on a.area = e.area;
