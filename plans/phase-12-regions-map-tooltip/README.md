# Phase 12: Regions map and state tooltip
Goal: /regions shows a map of all states below the search bar, with a hover tooltip of OEWS facts for each state.
## Tasks
- [ ] S1: Map directly below the search bar, shown with no job picked, colored by the all-jobs median wage (occ 00-0000) | Done when: /regions with no query shows the map; picking a job switches it to that job's metric.
- [ ] S2: Tooltip query: median wage (all jobs), total employment, most common job, highest-paying job, lowest-paying job, most concentrated job (location quotient) | Done when: one query returns these per state; ties handled per the tie rule in ref/decisions.md.
- [ ] S3: Tooltip UI on hover, keyboard focus and tap | Done when: the tooltip opens on hover, focus and tap, closes on Escape, and has a "More details" link.
- [ ] S4: User check on the live site | Done when: user confirms the map and tooltip in a browser.
