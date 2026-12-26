I just added BLS occupational data to the ref/ folder in a XLSX format, we want to use this data to visualize occupational demographics with national/state/county regions coinciding with
ONET data. the first step to do this, is to migrate this data into our supabase database, can you please help with that.

- please create a page where we can visualize this data along with ONET data, please walk me through it, so we can cover gaps, and create a detailed plan.

---
## 2026-12-26 asks (user list, with answers from the 2026-12-26 session)

- AI widget: never auto-open on page load; always start collapsed. Once opened, it stays open as the visitor moves between pages.
- /search: research UI/UX practice and fill gaps. Filters are too many and overwhelming. Build a simple search (short filter row) with an "Advanced filters" switch. The simple search still covers most filters in an easy way. Users: job seekers, students and counselors. Talk through the design with the user first.
- /regions: search by wage (show jobs that pay at least $X) and by state (show jobs in a state).
- /regions: USA map of all states directly below the search bar.
- /regions map hover tooltip per state: median wage (all jobs), most common job, highest-paying job, lowest-paying job, % employed, % unemployed, plus other high-level items.
- Tooltip has a "More details" link to a state profile page with full details for that state.
- Unemployment and employment rates are not in OEWS; load them from a separate source as their own phase.
- General: every table on the site can be exported as .csv.
- Order of work: build base > add features > iterate on features > refactor code > OWASP Top 10 security sweep.
- Pages listed with no notes yet: /, /occupations, /compare, /explore.
