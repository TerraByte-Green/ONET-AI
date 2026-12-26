# Phase 09: Site fixes and CSV export
Goal: AI widget starts collapsed, and every data table on the site can be downloaded as CSV.
## Stories
- [ ] S1: AI widget starts closed; once opened it stays open across pages (sessionStorage) | Done when: live site opens every page with the widget closed; opening it then navigating keeps it open; build passes.
- [ ] S2: CSV export for /regions state and metro tables | Done when: each table has a Download CSV link that returns the rows shown with the current filters.
- [ ] S3: CSV export for the WageRange percentile table | Done when: the wage range table on /regions has a Download CSV link.
- [ ] S4: User decides whether list-style data counts as a table (/compare results, occupation detail lists and bar lists, /occupations list) | Done when: decision is logged and any added exports work.
