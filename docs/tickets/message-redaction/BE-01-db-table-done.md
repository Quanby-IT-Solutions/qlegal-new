# BE-01 — DB table `message_filter_terms`

**Layer:** Backend / Database
**Package:** `packages/db`
**Depends on:** none
**Blocks:** BE-02, BE-03, BE-05
**Skills:** `drizzle-postgres`

## Goal

Add a Drizzle table to store banned/filtered terms, editable at runtime.

## Context

- Schema is a single file: `packages/db/src/schema.ts` (~87KB). Add the new table near other feature tables; reuse the existing `createTable` helper.
- DM tables for reference: `dmConversations` (lines ~1902-1930), `dmMessages` (lines ~1932-1957).

## Schema

```ts
export const messageFilterTerms = createTable(
	"message_filter_terms",
	t => ({
		id: t.text("id").primaryKey().default(sql`gen_random_uuid()::text`),
		// raw term as entered by admin / seed
		term: t.text("term").notNull(),
		// normalized form used for matching (lowercase, de-leetspeaked, de-spaced) — computed on write
		normalized: t.text("normalized").notNull(),
		// language tag: "en" | "tl" | "ceb" | "ilo" | "hil" | "other"
		language: t.text("language").notNull().default("other"),
		// "profanity" | "slur" | "competitor"
		category: t.text("category").notNull().default("profanity"),
		// "mask" | "block"
		action: t.text("action").notNull().default("mask"),
		isActive: t.boolean("is_active").notNull().default(true),
		createdAt: t.timestamp("created_at").notNull().defaultNow(),
		updatedAt: t.timestamp("updated_at").notNull().defaultNow(),
	}),
	t => [
		uniqueIndex("message_filter_terms_normalized_uq").on(t.normalized),
		index("message_filter_terms_active_idx").on(t.isActive),
	]
)
```

> Use `$type<...>()` annotations for `language` / `category` / `action` union types matching the contract enums (BE-05). Keep them as `text` columns (project convention — see `dmMessages.type`).

## Acceptance criteria

- [ ] `messageFilterTerms` table exported from `packages/db/src/schema.ts`.
- [ ] Unique index on `normalized` (prevents duplicate banned words).
- [ ] Migration generated: `pnpm db:generate` produces a new migration file.
- [ ] `pnpm db:push` (or migrate) applies cleanly to a dev DB.
- [ ] `pnpm typecheck` passes.

## Notes

- `normalized` uniqueness means the seed (BE-02) and admin CRUD (BE-05) must compute `normalized` before insert and upsert on conflict.
- Do NOT bound `content` anywhere here — this ticket only adds the terms table.
