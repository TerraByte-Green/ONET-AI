# Phase 11: Regions search by wage and state
Goal: /regions can list jobs that pay at least $X and jobs in a chosen state.
## Tasks
- [ ] S1: Minimum wage filter (hourly or annual) | Done when: entering $X lists only jobs whose median wage is at least $X, using the chosen area.
- [ ] S2: Jobs-in-a-state list | Done when: picking a state with no job picked lists that state's jobs, sortable by employment and median wage, with CSV export.
- [ ] S3: Fix state dropped before a job is picked (src/web/app/regions/page.tsx:74) | Done when: /regions?q=nurse&metric=amedian&state=TX keeps state=TX in the form and Pick links.
