# BE-02 — Seed `message_filter_terms`

**Layer:** Backend / Database
**Package:** `packages/db`
**Depends on:** BE-01
**Blocks:** BE-04 (needs data to test)
**Skills:** `drizzle-postgres`

## Goal

Populate `message_filter_terms` with profanity (en + tl + PH dialects) and competitor terms.

## Sources

| Set                 | Source                                                                                   | category     | action | language     |
| ------------------- | ---------------------------------------------------------------------------------------- | ------------ | ------ | ------------ |
| English profanity   | LDNOOBW `en.txt`                                                                          | `profanity`  | `mask` | `en`         |
| Tagalog profanity   | LDNOOBW `tl.txt` + committed extras (gago, tangina, putangina, etc.)                      | `profanity`  | `mask` | `tl`         |
| Bisaya/Ilocano/Hil. | Committed hand-curated list (yawa, bilat, pisti, buang, …)                                | `profanity`  | `mask` | `ceb`/`ilo`/`hil` |
| Competitor          | `tiwala`, `unawa`                                                                         | `competitor` | `block`| `other`      |

LDNOOBW raw URLs:
- `https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/en`
- `https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/tl`

## Implementation

- Add a seed script `packages/db/src/seed/filter-terms.seed.ts` (or extend the existing seed entrypoint if one exists — check `packages/db/src/` for a `seed*` file first).
- Commit a fallback snapshot (`filter-terms.data.ts` exporting arrays) so the seed works offline / in CI; attempt live LDNOOBW fetch, fall back to snapshot on failure.
- Compute `normalized` for every term using the SAME normalization that BE-03 implements. **Import the normalize fn from BE-03's service/util** so the two never drift. If BE-03 isn't merged yet, stub a local `normalize()` and replace with the shared import once available (leave a `// TODO: import from ContentFilterService` marker).
- Upsert on conflict (`onConflictDoNothing` against the `normalized` unique index) so re-running the seed is idempotent.
- Add a script entry: `"db:seed:filters"` in `packages/db/package.json` if not covered by a general seed.

## Acceptance criteria

- [ ] Running the seed inserts terms; `tiwala` and `unawa` exist with `category="competitor"`, `action="block"`.
- [ ] Profanity rows have `action="mask"`.
- [ ] Re-running the seed is idempotent (no duplicate-key errors).
- [ ] Offline run succeeds using the committed snapshot.
- [ ] `normalized` values match BE-03's `normalize()` output (spot-check `t1wala` → `tiwala`).

## Notes

- Keep slurs out of code comments/PR description where avoidable; the data file is the container.
- Do NOT expose raw fetched lists to the frontend bundle — frontend reads via API (FE-01).
