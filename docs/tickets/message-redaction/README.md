# Feature: Message Redaction & Content Filtering

Block / redact profanity, slurs, and competitor terms in user-to-user messages across both messaging surfaces (DM messages page + in-session chat tab). English, Tagalog, and other Philippine dialects (Bisaya/Cebuano, Ilocano, Hiligaynon).

## Goal

1. **Profanity / slurs** → automatically **masked** (`****`) before storing; message still sends.
2. **Competitor terms** (`tiwala`, `unawa`) → **hard-block** the send with an error.
3. **Server is authoritative** (cannot be bypassed via direct API calls). Client does a preview check for instant feedback.
4. Word list is **DB-backed and admin-editable** — no redeploy to add/remove words.

## Behavior matrix (Hybrid mode)

| Term category | Action     | Send proceeds? | Storage                   |
| ------------- | ---------- | -------------- | ------------------------- |
| `profanity`   | mask       | yes            | content with `****` masks |
| `slur`        | mask       | yes            | content with `****` masks |
| `competitor`  | block      | no (error)     | nothing stored            |

Per-term `action` column (`mask` \| `block`) drives behavior, so categories are configurable later.

## Affected send paths (both must be filtered)

| Surface          | Contract                  | Service method                                      |
| ---------------- | ------------------------- | --------------------------------------------------- |
| DM messages page | `v1.message.send`         | `MessagesService.sendMessage` (`messages.service.ts:426`) |
| In-session chat  | `v1.session.sendSessionChat` | `SessionsService.sendSessionChat` (`sessions.service.ts:355`) |

Both call a shared `ContentFilterService` so logic lives in one place.

## Architecture

```
                 ┌─────────────────────────────┐
 client preview  │  ContentFilterService        │  ← single source of truth
 (FE-01)  ─────► │  - normalize(text)           │
                 │  - scan(text) → {            │
 DM send  ─────► │      blocked: string[],      │
 (BE-04)         │      maskedText: string }    │
 session send ─► │  - in-memory cache of terms  │
 (BE-04)         └──────────────┬──────────────┘
                                │ loads from
                       ┌────────▼─────────┐
                       │ message_filter_  │  ← DB table (BE-01)
                       │ terms            │     seeded BE-02, CRUD BE-05
                       └──────────────────┘
```

### Normalization (defeat evasion)

`normalize()` must catch `t1wala`, `t i w a l a`, `tíwala`, `tiiiwala`:
- lowercase
- strip diacritics (NFD + remove combining marks)
- leetspeak map: `4→a 1→i 3→e 0→o 5→s 7→t @→a $→s`
- collapse 3+ repeated chars to 1
- collapse separators (spaces/dots/dashes) **between single letters** so `t i w a l a` → `tiwala`

Match on normalized text using whole-word boundaries; map spans back to the original string to mask only the offending characters.

## Dataset sources (for BE-02 seed)

| Language          | Source                                                                                  | Notes                                  |
| ----------------- | --------------------------------------------------------------------------------------- | -------------------------------------- |
| English + Tagalog | [LDNOOBW List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) — `en.txt`, `tl.txt` | MIT-style, fetched at seed time        |
| Tagalog (extra)   | npm `leo-profanity` / community Filipino curse lists                                     | gago, tangina, putangina, etc.         |
| Bisaya / Ilocano  | Hand-curated list (committed in seed file)                                               | yawa, bilat, pisti, buang, etc. No clean public dataset exists |
| Competitor        | `tiwala`, `unawa`                                                                        | category `competitor`, action `block`  |

Seed fetches LDNOOBW at build/seed time; falls back to a committed snapshot if network unavailable. All seeded rows are `isActive=true`; admins extend via BE-05.

## Tickets

### Backend (`apps/backend`, `packages/db`, `packages/contracts`)
- **BE-01** — DB table `message_filter_terms` + migration
- **BE-02** — Seed script (LDNOOBW + curated dialect + competitor terms)
- **BE-03** — `ContentFilterService` (normalize + scan + in-memory cache) — common module
- **BE-04** — Wire filter into both send paths (DM + session chat), Hybrid behavior
- **BE-05** — Admin CRUD contract + controller for term management (+ cache invalidation)

### Frontend (`apps/web`)
- **FE-01** — Client filter util + hook (mirror normalization, fetch active terms)
- **FE-02** — Integrate preview into DM composer (`features/messages`)
- **FE-03** — Integrate preview into session chat panel (`features/appointments`)
- **FE-04** — Admin UI page to manage filter terms (optional, depends BE-05)

## Dependency order

```
BE-01 ─► BE-02 ─► BE-04
   └────► BE-03 ─► BE-04
   └────► BE-05 ─► FE-04
BE-03/BE-05 ─► FE-01 ─► FE-02, FE-03
```

BE-01 and BE-03 can start in parallel. FE-01 needs the client-terms endpoint (BE-05 list, or a public read endpoint added in BE-04).

## Out of scope

- ML / context-aware toxicity detection (this is dictionary-based).
- Filtering of AI chat panels (`contract-ai`, `commission-hearing`) — different feature.
- Image / file content scanning.
