# Dataflow

## Models
Main tables only. Full schema: `src/supabase/migrations/`.
```mermaid
erDiagram
  occupation_data ||--o{ onet_oews_crosswalk : "maps to"
  bls_occupation ||--o{ onet_oews_crosswalk : "maps to"
  bls_occupation ||--o{ bls_oews_estimate : has
  bls_area ||--o{ bls_oews_estimate : has
  bls_industry ||--o{ bls_oews_estimate : has
  bls_ownership ||--o{ bls_oews_estimate : has
  occupation_data {
    text onetsoc_code PK
  }
  bls_occupation {
    text occ_code PK
  }
  bls_area {
    text area PK
  }
  bls_industry {
    text naics PK
  }
  bls_ownership {
    smallint own_code PK
  }
```

## Flows
```mermaid
flowchart LR
  Onet["onet-data xlsx"] -->|build_csv.py| Csv["data/ CSVs"]
  Bls["ref/ OEWS xlsx"] -->|build_bls_csv.py| Csv
  Csv -->|load.py| DB[("onet schema")]
  DB -->|web/lib queries| Pages["pages and CSV exports"]
```

## External integrations
| Service | Used for | Called from |
|---|---|---|
| Supabase | Postgres, migrations on push | src/web/lib/db.ts, src/scripts/load.py |
| Render | Hosts the site, deploys from main | render.yaml |
| GitHub Actions | CSV check and data load | .github/workflows/load-data.yml |
