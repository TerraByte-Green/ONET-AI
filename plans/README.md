# Phases

| # | Phase | Status | Depends on |
|---|---|---|---|
| 01 | Schema & data prep | Done |  |
| 02 | Repo & Supabase deploy | Done | 01 |
| 03 | GUI foundation & deploy | Done | 02 |
| 04 | Data pages | Done | 03 |
| 05 | Search filters | Done | 04 |
| 06 | BLS OEWS data load | Done | 02 |
| 07 | Regional jobs and wages page | In progress | 06 |
| 08 | Occupational demographics source | Planned |  |
| 09 | Site fixes and CSV export | In progress | 06 |
| 10 | Simple search with advanced filters | Planned | 05 |
| 11 | Regions search by wage and state | Planned | 07 |
| 12 | Regions map and state tooltip | Planned | 07 |
| 13 | State unemployment source | Planned | 12, 14 |
| 14 | State profile pages | Planned | 12 |
| 15 | Refactor | Planned | 09 to 14 |
| 16 | OWASP Top 10 security sweep | Planned | 15 |

Status: Planned, In progress, Built (awaiting verify), Done.
Folders: `phase-NN-<slug>/README.md`; inserted phases get a letter (`phase-03a-<slug>`), never a renumber. Verified phases move to `done/`.
