-- Post-load checks for phase 06 (S4, S5). Run with: psql "$DATABASE_URL" -f scripts/check_bls.sql

-- Row counts (compare with "bls" in data/manifest.json).
select 'bls_area' t, count(*) from onet.bls_area
union all select 'bls_industry', count(*) from onet.bls_industry
union all select 'bls_ownership', count(*) from onet.bls_ownership
union all select 'bls_occupation', count(*) from onet.bls_occupation
union all select 'bls_oews_estimate', count(*) from onet.bls_oews_estimate
union all select 'onet_oews_crosswalk', count(*) from onet.onet_oews_crosswalk;

-- Size vs plan limit.
select pg_size_pretty(pg_total_relation_size('onet.bls_oews_estimate')) as estimate_table,
       pg_size_pretty(pg_database_size(current_database())) as database;

-- One occupation, all states (should use bls_oews_estimate_occ_area_type_idx).
explain analyze
select area_title, tot_emp, a_median
from onet.v_onet_oews_wages
where onetsoc_code = '15-1252.00' and area_type = 2;

-- One occupation, all metro and nonmetro areas in a state.
explain analyze
select area_title, tot_emp, a_median
from onet.v_onet_oews_wages
where onetsoc_code = '15-1252.00' and area_type in (4, 6) and prim_state = 'CA';

-- Privileges: anon and authenticated should have no access (matches O*NET tables).
select r.rolname, has_schema_privilege(r.rolname, 'onet', 'usage') as schema_usage,
       has_table_privilege(r.rolname, 'onet.bls_oews_estimate', 'select') as can_select,
       has_table_privilege(r.rolname, 'onet.bls_oews_estimate', 'insert') as can_insert
from pg_roles r where r.rolname in ('anon', 'authenticated');
