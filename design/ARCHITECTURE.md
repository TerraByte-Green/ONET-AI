# Architecture

How the parts connect. The path-by-path map is INDEX.md.

## Stack
Next.js 16, React 19, TypeScript and Tailwind 4 on Render. Postgres on Supabase. Python for data prep and loading. GitHub Actions runs the load.

## Overview
```mermaid
flowchart LR
  User([Visitor]) -->|HTTPS| Proxy
  subgraph Render
    Proxy["web/proxy.ts"] --> App["web/app"] --> Lib["web/lib"]
    App --> Comp["web/components"]
  end
  Lib -->|SQL| DB[("Supabase Postgres, onet schema")]
  subgraph "GitHub push to main"
    Action["load-data.yml"] --> Load["scripts/load.py"]
    Mig["supabase/migrations"]
  end
  Load -->|COPY| DB
  Mig -->|Supabase integration| DB
```
