# Grok Forge

Every idea on X, stress-tested and built.

Paste an X post ("someone should build…") and Forge fetches it, extracts the
idea, mines X for demand evidence, has Grok validate it (verdict, score,
risks, MVP cut), then generates a working single-file prototype and drafts a
reply to the original post — live, end to end.

## Stack

- Next.js 15 (App Router) + Tailwind — `apps/web`
- Grok (`grok-4.20`) via the xAI API — idea extraction, validation, spec, codegen
- X API v2 — post lookup + recent search for demand signals
- pnpm workspace

## Layout

```
apps/web                   UI + SSE API route
packages/artifact-schema   shared contract (frozen)
packages/x                 X API client + demo fallbacks
packages/orchestrator      Grok pipeline -> ValidationReport + BuildSpec
packages/builders          BuildSpec -> HTML prototype + reply draft
```

## Run

```bash
pnpm install
cp .env.example apps/web/.env   # fill in real values
pnpm dev                        # http://localhost:3000
```

`apps/web/.env`:

```
XAI_API_KEY=...
X_BEARER_TOKEN=...
```

## Team

| Member | Branch | Area |
| --- | --- | --- |
| Manraj | `manraj` | product / web / X |
| Adarsh | `adarsh` | orchestrator |
| Long | `long` | execution / builders |
