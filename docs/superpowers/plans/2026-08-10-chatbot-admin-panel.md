# Chatbot Admin Panel Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the site chatbot's knowledge base from static files into Postgres, log every conversation, and give admins CRUD + OCR-intake tools for it — all inside the existing `AdminController`/`AdminService`/`admin.contract.ts` (not a new module).

**Architecture:** `ChatbotKnowledgeIndexService` becomes the single in-memory store for both retrieval chunks and quick-answers, loaded from the new `chatbot_knowledge_items` table at boot and kept in sync via single-item re-embed/remove calls from `AdminService`. Public chat logging is a small standalone service. Admin CRUD, conversation browsing, and OCR intake are new methods on the existing `AdminController`/`AdminService`, following the exact pattern already used for tickets/sales-leads (paginated list + get + mutate, `@Roles`-gated, drizzle queries inline in `AdminService`). OCR bypasses the multi-tenant `file_objects`/S3 system entirely (that system requires a `sub_org_id`, which admin users don't have) — uploaded images are sent as base64 directly in the request and never persisted to disk/S3, only the extracted text is kept.

**Tech Stack:** NestJS, Drizzle ORM (Postgres), oRPC contracts (Zod), Next.js App Router, TanStack Query, existing shadcn UI kit.

## Global Constraints

- DB tables already exist (pushed to local `qlegalai` in a prior session): `chatbot_knowledge_items`, `chatbot_conversations`, `chatbot_messages`, `chatbot_ocr_uploads` in `packages/db/src/schema.ts`. Task 1 below modifies `chatbot_ocr_uploads` before it's otherwise used (table is empty, safe to alter).
- Follow the existing `AdminController`/`AdminService` convention exactly: one controller, one service, drizzle queries written directly in `AdminService` methods — do **not** create a new `chatbot-admin` module.
- `@Roles("admin", "super_admin")` is already the controller-level default (`admin.controller.ts:16-17`) — new routes inherit it unless a step says otherwise. No route in this plan needs a tighter `@Roles("super_admin")`.
- This codebase does not unit-test NestJS services that are thin DB-CRUD wrappers over drizzle (verified: `apps/backend/src/modules/v1/admin` and `.../tickets` have zero `.spec.ts` files). Follow that convention: DB-CRUD tasks are verified with real typecheck/lint commands plus a concrete manual verification command (exact `curl`/query shown in the step) instead of a mocked unit test. Pure-logic code (keyword matching, cosine similarity, data transforms) still gets real `.spec.ts` unit tests per TDD.
- Money/format: all new backend files use tabs, matching every file already read from this repo.
- Run `npx tsc --noEmit`, `npx eslint <path> --max-warnings=0`, and `npx prettier --check <path>` after every task, scoped to the package touched (`apps/backend`, `apps/web`, or `packages/contracts`), before committing.

---

## File Structure

**Backend:**
- Modify `packages/db/src/schema.ts` — fix `chatbot_ocr_uploads` columns (Task 1).
- Create `apps/backend/scripts/migrate-chatbot-knowledge.ts` — one-off DB seeder from the static arrays (Task 2).
- Modify `apps/backend/src/modules/v1/chatbot/knowledge-index.service.ts` — DB-backed loading, quick-answer matching, single-item re-embed/remove (Task 3).
- Modify `apps/backend/src/modules/v1/chatbot/chatbot.service.ts` — use the index service's quick-answer matcher instead of `faq-answers.ts` (Task 4).
- Delete `apps/backend/src/modules/v1/chatbot/knowledge.ts`, `apps/backend/src/modules/v1/chatbot/faq-answers.ts` (Task 4).
- Create `apps/backend/src/modules/v1/chatbot/chatbot-logging.service.ts` — conversation/message persistence (Task 5).
- Modify `apps/backend/src/modules/v1/chatbot/chatbot.module.ts` — register logging service, export index service + OpenAI client (Task 3 & 5).
- Modify `packages/contracts/src/modules/v1/admin/admin.schema.ts`, `admin.contract.ts` — new chatbot-knowledge/conversation/OCR schemas + routes (Task 6, Task 9).
- Modify `apps/backend/src/modules/v1/admin/admin.service.ts`, `admin.controller.ts`, `admin.module.ts` — new methods, handlers, `ChatbotModule` import (Task 7, Task 10).
- Modify `apps/backend/src/modules/v1/chatbot/openai.client.ts` — add vision extraction (Task 9).

**Frontend:**
- Modify `apps/web/features/admin/api/admin.hooks.ts` — new hooks (Task 8, Task 11).
- Create `apps/web/features/admin/components/admin-chatbot-overview-content.tsx`, `admin-chatbot-faqs-content.tsx`, `admin-chatbot-knowledge-form-dialog.tsx`, `admin-chatbot-conversations-content.tsx`, `admin-chatbot-conversation-detail-content.tsx`, `admin-chatbot-knowledge-review-content.tsx`.
- Create `apps/web/app/(admin)/admin/chatbot/page.tsx`, `.../chatbot/faqs/page.tsx`, `.../chatbot/conversations/page.tsx`, `.../chatbot/conversations/[id]/page.tsx`, `.../chatbot/knowledge-review/page.tsx`.
- Modify `apps/web/features/navigation/nav-config.ts`, `apps/web/features/navigation/components/admin-sidebar-shell.tsx` — nav entries (Task 12).

---

### Task 1: Fix `chatbot_ocr_uploads` schema for base64 intake

The table was designed assuming the multi-tenant `file_objects`/S3 system, but that system requires a `sub_org_id` admins don't have. Switch it to store the uploaded image directly (base64) since this is a low-volume admin tool — no S3 dependency needed.

**Files:**
- Modify: `packages/db/src/schema.ts` (the `chatbotOcrUploads` table, added in a prior session)

**Interfaces:**
- Produces: `chatbotOcrUploads` table with columns `id, imageData (text, base64), mimeType (text), extractedText (text, nullable), status, reviewedBy, knowledgeItemId, createdAt` — consumed by Task 9 (OCR contract/service).

- [ ] **Step 1: Edit the table definition**

In `packages/db/src/schema.ts`, find the `chatbotOcrUploads` table (search for `"chatbot_ocr_uploads"`):

```ts
export const chatbotOcrUploads = createTable("chatbot_ocr_uploads", t => ({
	id: t.serial("id").primaryKey(),
	fileKey: t.text("file_key").notNull(),
	extractedText: t.text("extracted_text"),
	status: t.text("status").notNull().default("pending").$type<"pending" | "approved" | "discarded">(),
	reviewedBy: t.text("reviewed_by").references(() => users.id, { onDelete: "set null" }),
	knowledgeItemId: t.integer("knowledge_item_id").references(() => chatbotKnowledgeItems.id, {
		onDelete: "set null",
	}),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
}))
```

Replace with:

```ts
export const chatbotOcrUploads = createTable("chatbot_ocr_uploads", t => ({
	id: t.serial("id").primaryKey(),
	/** Base64-encoded source image. Never written to disk/S3 — this is a low-volume admin tool. */
	imageData: t.text("image_data").notNull(),
	mimeType: t.text("mime_type").notNull(),
	extractedText: t.text("extracted_text"),
	status: t.text("status").notNull().default("pending").$type<"pending" | "approved" | "discarded">(),
	reviewedBy: t.text("reviewed_by").references(() => users.id, { onDelete: "set null" }),
	knowledgeItemId: t.integer("knowledge_item_id").references(() => chatbotKnowledgeItems.id, {
		onDelete: "set null",
	}),
	createdAt: t.timestamp("created_at").notNull().defaultNow(),
}))
```

- [ ] **Step 2: Typecheck**

Run: `cd packages/db && npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Push to local DB**

Run: `cd packages/db && pnpm push`
Expected: output shows `chatbot_ocr_uploads` column changes (drop `file_key`, add `image_data` + `mime_type`) applied. Confirm active `DATABASE_URL` is `localhost:5432/qlegalai` before running (`grep "^DATABASE_URL=" apps/backend/.env`) — never run `push` against a non-local `DATABASE_URL`.

- [ ] **Step 4: Commit**

```bash
git add packages/db/src/schema.ts
git commit -m "fix: store chatbot OCR uploads as base64, not file_objects"
```

---

### Task 2: Migration script — seed `chatbot_knowledge_items` from static arrays

**Files:**
- Create: `apps/backend/scripts/migrate-chatbot-knowledge.ts`
- Modify: `apps/backend/package.json` (add script entry)
- Test: manual (see Step 3 — this is a data migration, not pure logic; verified by row-count query per Global Constraints)

**Interfaces:**
- Consumes: `KNOWLEDGE_CHUNKS` from `./src/modules/v1/chatbot/knowledge.ts`, `FAQ_ENTRIES`/`ABOUT_QUICK_ANSWERS`/`HOW_IT_WORKS_QUICK_ANSWERS`/`CONTACT_QUICK_ANSWERS`/`ENP_COMMISSION_QUICK_ANSWERS`/`PARTNER_QUICK_ANSWERS` from `./src/modules/v1/chatbot/faq-answers.ts` (both files still exist at this point — deleted in Task 4).
- Produces: rows in `chatbot_knowledge_items` with `source: "manual"`.

- [ ] **Step 1: Write the script**

Create `apps/backend/scripts/migrate-chatbot-knowledge.ts`:

```ts
import "dotenv/config"

import { chatbotKnowledgeItems, type ChatbotSection } from "@repo/db/schema"

import { db } from "../src/common/database/database.client"
import {
	ABOUT_QUICK_ANSWERS,
	CONTACT_QUICK_ANSWERS,
	ENP_COMMISSION_QUICK_ANSWERS,
	FAQ_ENTRIES,
	HOW_IT_WORKS_QUICK_ANSWERS,
	PARTNER_QUICK_ANSWERS,
	type FaqEntry,
} from "../src/modules/v1/chatbot/faq-answers"
import { KNOWLEDGE_CHUNKS } from "../src/modules/v1/chatbot/knowledge"

type Row = typeof chatbotKnowledgeItems.$inferInsert

function chunkRows(): Row[] {
	return KNOWLEDGE_CHUNKS.map(chunk => ({
		section: chunk.section,
		kind: "chunk" as const,
		heading: chunk.heading,
		question: null,
		answerText: chunk.text,
		source: "manual" as const,
	}))
}

function quickAnswerRows(entries: FaqEntry[], section: ChatbotSection): Row[] {
	return entries.map(entry => ({
		section,
		kind: "quick_answer" as const,
		heading: entry.question,
		question: entry.question,
		answerText: entry.answer,
		source: "manual" as const,
	}))
}

async function main(): Promise<void> {
	const [{ n }] = await db
		.select({ n: chatbotKnowledgeItems.id })
		.from(chatbotKnowledgeItems)
		.limit(1)
		.then(rows => (rows.length > 0 ? [{ n: 1 }] : [{ n: 0 }]))

	if (n > 0) {
		// eslint-disable-next-line no-console
		console.log("chatbot_knowledge_items already has rows — skipping (already migrated).")
		return
	}

	const rows: Row[] = [
		...chunkRows(),
		...quickAnswerRows(FAQ_ENTRIES, "faqs"),
		...quickAnswerRows(ABOUT_QUICK_ANSWERS, "about"),
		...quickAnswerRows(HOW_IT_WORKS_QUICK_ANSWERS, "how-it-works"),
		...quickAnswerRows(CONTACT_QUICK_ANSWERS, "contact"),
		...quickAnswerRows(ENP_COMMISSION_QUICK_ANSWERS, "enp-commission"),
		...quickAnswerRows(PARTNER_QUICK_ANSWERS, "partners"),
	]

	await db.insert(chatbotKnowledgeItems).values(rows)
	// eslint-disable-next-line no-console
	console.log(`Inserted ${rows.length} chatbot_knowledge_items rows.`)
}

main()
	.then(() => process.exit(0))
	.catch(error => {
		// eslint-disable-next-line no-console
		console.error(error)
		process.exit(1)
	})
```

- [ ] **Step 2: Add the npm script**

In `apps/backend/package.json`, in `"scripts"`, add (after `"typecheck"`):

```json
"migrate:chatbot-knowledge": "node -r ts-node/register -r tsconfig-paths/register scripts/migrate-chatbot-knowledge.ts"
```

- [ ] **Step 3: Run it and verify**

Run: `cd apps/backend && pnpm migrate:chatbot-knowledge`
Expected: `Inserted 199 chatbot_knowledge_items rows.` (11 chunks + 30 FAQ + 4 about + 5 how-it-works + 8 contact + 5 enp-commission + 1 partner = 64 — recount exact totals from the source files at implementation time; the number itself isn't load-bearing, just confirm it's non-zero and matches `KNOWLEDGE_CHUNKS.length + <sum of all *_QUICK_ANSWERS arrays' lengths>`).

Then verify directly:

```bash
cd packages/db && node -e "
require('dotenv').config();
const { Client } = require('pg');
const c = new Client({ connectionString: process.env.DATABASE_URL });
c.connect().then(async () => {
  const r = await c.query('select kind, count(*) from chatbot_knowledge_items group by kind');
  console.log(r.rows);
  await c.end();
});
"
```
Expected: two rows, `kind='chunk'` and `kind='quick_answer'`, both with non-zero counts.

- [ ] **Step 4: Typecheck and lint**

Run: `cd apps/backend && npx tsc --noEmit && npx eslint scripts/migrate-chatbot-knowledge.ts --max-warnings=0`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/scripts/migrate-chatbot-knowledge.ts apps/backend/package.json
git commit -m "feat: add one-off migration script for chatbot knowledge base"
```

---

### Task 3: `ChatbotKnowledgeIndexService` — load from DB, quick-answer matching, single-item sync

This replaces the static-array-based index (`KNOWLEDGE_CHUNKS` import) with DB-backed loading, and folds `faq-answers.ts`'s `matchFaq()` keyword-matching algorithm into this service so there's one in-memory store instead of two.

**Files:**
- Modify: `apps/backend/src/modules/v1/chatbot/knowledge-index.service.ts`
- Modify: `apps/backend/src/modules/v1/chatbot/chatbot.module.ts` (export the service)
- Test: `apps/backend/src/modules/v1/chatbot/knowledge-index.service.spec.ts`

**Interfaces:**
- Consumes: `chatbotKnowledgeItems` table (`@repo/db/schema`), `db` (`@/common/database/database.client`), `ChatbotOpenAiClient.embed()`.
- Produces: `ChatbotKnowledgeIndexService` with `isReady(): boolean`, `retrieve(queryEmbedding: number[], topK: number): RetrievedChunk[]`, `matchQuickAnswer(message: string): { answerText: string; section: ChatbotSection } | null`, `reembedItem(id: number): Promise<void>`, `removeItem(id: number): void` — `reembedItem`/`removeItem` consumed by Task 7 (`AdminService`).

- [ ] **Step 1: Write the failing test for the keyword-matching logic**

Create `apps/backend/src/modules/v1/chatbot/knowledge-index.service.spec.ts`:

```ts
import { keywordOverlapScore } from "./knowledge-index.service"

describe("keywordOverlapScore", () => {
	it("scores an exact-ish question match above the 0.6 threshold", () => {
		const score = keywordOverlapScore("Is creating an account free?", "is creating an account free")
		expect(score).toBeGreaterThanOrEqual(0.6)
	})

	it("scores unrelated text at 0", () => {
		const score = keywordOverlapScore("what is the weather today", "is creating an account free")
		expect(score).toBe(0)
	})

	it("ignores stop words and short tokens", () => {
		const score = keywordOverlapScore("what is it", "what is it")
		expect(score).toBe(0)
	})
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd apps/backend && npx jest knowledge-index.service.spec.ts`
Expected: FAIL — `keywordOverlapScore is not a function` (module doesn't export it yet).

- [ ] **Step 3: Rewrite the service**

Replace the full contents of `apps/backend/src/modules/v1/chatbot/knowledge-index.service.ts`:

```ts
import { Injectable, Logger, type OnModuleInit } from "@nestjs/common"
import { eq } from "drizzle-orm"

import type { ChatbotSection } from "@repo/contracts"
import { chatbotKnowledgeItems } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { ChatbotOpenAiClient } from "./openai.client"

export type KnowledgeItem = {
	id: number
	section: ChatbotSection
	kind: "chunk" | "quick_answer"
	heading: string
	question: string | null
	answerText: string
}

export type RetrievedChunk = {
	chunk: KnowledgeItem
	score: number
}

export type QuickAnswerMatch = {
	answerText: string
	section: ChatbotSection
}

function cosineSimilarity(a: number[], b: number[]): number {
	let dot = 0
	let normA = 0
	let normB = 0
	for (let i = 0; i < a.length; i++) {
		dot += a[i]! * b[i]!
		normA += a[i]! * a[i]!
		normB += b[i]! * b[i]!
	}
	if (normA === 0 || normB === 0) return 0
	return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

const STOP_WORDS = new Set([
	"a", "an", "the", "is", "are", "do", "does", "can", "i", "to", "for", "of", "in", "on",
	"what", "who", "how", "my", "your", "it", "be", "and", "or",
])

function keywordsOf(text: string): Set<string> {
	return new Set(
		text
			.toLowerCase()
			.replace(/[^a-z0-9\s]/g, " ")
			.split(/\s+/)
			.filter(word => word.length > 2 && !STOP_WORDS.has(word))
	)
}

/** Exported standalone for unit testing — overlap score between two arbitrary strings. */
export function keywordOverlapScore(a: string, b: string): number {
	const aWords = keywordsOf(a)
	const bWords = keywordsOf(b)
	if (aWords.size === 0 || bWords.size === 0) return 0
	let overlap = 0
	for (const word of aWords) {
		if (bWords.has(word)) overlap++
	}
	return overlap / Math.max(aWords.size, bWords.size)
}

const QUICK_ANSWER_MATCH_THRESHOLD = 0.6

/**
 * Single in-memory store for both retrieval chunks and quick-answers, loaded from
 * `chatbot_knowledge_items` at boot. Kept in sync with the DB by `reembedItem`/`removeItem`,
 * called by AdminService after every knowledge-item write. The corpus is small (low hundreds
 * of rows), so an in-memory index is simpler and cheaper than a vector database.
 */
@Injectable()
export class ChatbotKnowledgeIndexService implements OnModuleInit {
	private readonly logger = new Logger(ChatbotKnowledgeIndexService.name)
	private vectors: { item: KnowledgeItem; embedding: number[] }[] = []
	private quickAnswers: KnowledgeItem[] = []
	private ready = false

	constructor(private readonly openai: ChatbotOpenAiClient) {}

	async onModuleInit(): Promise<void> {
		if (!this.openai.isConfigured()) {
			this.logger.warn("CHATBOT_OPENAI_API_KEY unset — chatbot knowledge index disabled")
			return
		}
		try {
			const rows = await db.select().from(chatbotKnowledgeItems)
			const items = rows.map(row => this.toItem(row))
			this.quickAnswers = items.filter(item => item.kind === "quick_answer")
			const chunkItems = items.filter(item => item.kind === "chunk")
			this.vectors = await Promise.all(
				chunkItems.map(async item => ({
					item,
					embedding: await this.openai.embed(`${item.heading}\n${item.answerText}`),
				}))
			)
			this.ready = true
			this.logger.log(
				`Chatbot knowledge index ready (${this.vectors.length} chunks, ${this.quickAnswers.length} quick answers)`
			)
		} catch (error) {
			this.logger.error(
				`Failed to build chatbot knowledge index: ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	isReady(): boolean {
		return this.ready
	}

	retrieve(queryEmbedding: number[], topK: number): RetrievedChunk[] {
		return this.vectors
			.map(({ item, embedding }) => ({ chunk: item, score: cosineSimilarity(queryEmbedding, embedding) }))
			.sort((a, b) => b.score - a.score)
			.slice(0, topK)
	}

	matchQuickAnswer(message: string): QuickAnswerMatch | null {
		let best: { item: KnowledgeItem; score: number } | null = null
		for (const item of this.quickAnswers) {
			const score = keywordOverlapScore(message, item.question ?? item.heading)
			if (!best || score > best.score) best = { item, score }
		}
		if (best && best.score >= QUICK_ANSWER_MATCH_THRESHOLD) {
			return { answerText: best.item.answerText, section: best.item.section }
		}
		return null
	}

	/** Re-embeds (chunk) or re-indexes (quick_answer) a single item after an admin create/update. */
	async reembedItem(id: number): Promise<void> {
		const [row] = await db.select().from(chatbotKnowledgeItems).where(eq(chatbotKnowledgeItems.id, id)).limit(1)
		if (!row) return
		const item = this.toItem(row)
		this.removeItem(id)
		if (item.kind === "chunk") {
			if (!this.openai.isConfigured()) return
			const embedding = await this.openai.embed(`${item.heading}\n${item.answerText}`)
			this.vectors.push({ item, embedding })
		} else {
			this.quickAnswers.push(item)
		}
	}

	/** Removes a single item after an admin delete (or before reembedItem re-adds it). */
	removeItem(id: number): void {
		this.vectors = this.vectors.filter(v => v.item.id !== id)
		this.quickAnswers = this.quickAnswers.filter(q => q.id !== id)
	}

	private toItem(row: typeof chatbotKnowledgeItems.$inferSelect): KnowledgeItem {
		return {
			id: row.id,
			section: row.section as ChatbotSection,
			kind: row.kind,
			heading: row.heading,
			question: row.question,
			answerText: row.answerText,
		}
	}
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd apps/backend && npx jest knowledge-index.service.spec.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Export the service from the module**

In `apps/backend/src/modules/v1/chatbot/chatbot.module.ts`, add an `exports` array:

```ts
import { Module } from "@nestjs/common"

import { ChatbotController } from "./chatbot.controller"
import { ChatbotService } from "./chatbot.service"
import { ChatbotKnowledgeIndexService } from "./knowledge-index.service"
import { ChatbotOpenAiClient } from "./openai.client"
import { ChatbotRateLimitService } from "./rate-limit.service"

@Module({
	controllers: [ChatbotController],
	providers: [ChatbotService, ChatbotOpenAiClient, ChatbotKnowledgeIndexService, ChatbotRateLimitService],
	exports: [ChatbotKnowledgeIndexService, ChatbotOpenAiClient],
})
export class ChatbotModule {}
```

- [ ] **Step 6: Typecheck and lint**

Run: `cd apps/backend && npx tsc --noEmit && npx eslint src/modules/v1/chatbot --max-warnings=0`
Expected: errors in `chatbot.service.ts` (still imports `matchFaq` from `faq-answers.ts`, and `knowledge.ts`'s `KnowledgeChunk` type is gone) — expected, fixed in Task 4. Confirm the *only* errors are in `chatbot.service.ts`.

- [ ] **Step 7: Commit**

```bash
git add apps/backend/src/modules/v1/chatbot/knowledge-index.service.ts apps/backend/src/modules/v1/chatbot/knowledge-index.service.spec.ts apps/backend/src/modules/v1/chatbot/chatbot.module.ts
git commit -m "feat: load chatbot knowledge index from DB, add quick-answer matching"
```

---

### Task 4: Wire `chatbot.service.ts` to the DB-backed matcher, delete static files

**Files:**
- Modify: `apps/backend/src/modules/v1/chatbot/chatbot.service.ts`
- Delete: `apps/backend/src/modules/v1/chatbot/knowledge.ts`, `apps/backend/src/modules/v1/chatbot/faq-answers.ts`

**Interfaces:**
- Consumes: `ChatbotKnowledgeIndexService.matchQuickAnswer()` (Task 3).

- [ ] **Step 1: Update the service**

In `apps/backend/src/modules/v1/chatbot/chatbot.service.ts`, remove the `matchFaq` import and replace its call site:

```ts
// remove: import { matchFaq } from "./faq-answers"
```

```ts
// before
const faqMatch = matchFaq(message)
if (faqMatch) {
	return { reply: faqMatch.entry.answer, section: faqMatch.section }
}

// after
const quickAnswer = this.knowledgeIndex.matchQuickAnswer(message)
if (quickAnswer) {
	return { reply: quickAnswer.answerText, section: quickAnswer.section }
}
```

The `context` line further down currently reads `chunk.section`/`chunk.heading`/`chunk.text` — the new `KnowledgeItem` type (Task 3) uses `answerText` instead of `text`. Update:

```ts
// before
const context = retrieved.map(({ chunk }) => `[${chunk.section}] ${chunk.heading}: ${chunk.text}`).join("\n\n")

// after
const context = retrieved
	.map(({ chunk }) => `[${chunk.section}] ${chunk.heading}: ${chunk.answerText}`)
	.join("\n\n")
```

And the final return uses `retrieved[0]!.chunk.section` — unchanged, still valid since `KnowledgeItem` has `section`.

- [ ] **Step 2: Delete the static files**

```bash
git rm apps/backend/src/modules/v1/chatbot/knowledge.ts apps/backend/src/modules/v1/chatbot/faq-answers.ts
```

- [ ] **Step 3: Typecheck and lint**

Run: `cd apps/backend && npx tsc --noEmit && npx eslint src/modules/v1/chatbot --max-warnings=0`
Expected: no errors.

- [ ] **Step 4: Manual verification**

Run: `cd apps/backend && pnpm dev` (in one terminal), then in another:

```bash
curl -s -X POST http://localhost:3080/api/v1/chatbot/chat -H "Content-Type: application/json" -d "{\"message\":\"Is creating an account free?\"}"
```
Expected: JSON `{"reply":"Yes. Creating a Quanby Legal account is free...","section":"faqs"}` — same answer as before the migration, now served from the DB-backed quick-answer matcher.

- [ ] **Step 5: Commit**

```bash
git add apps/backend/src/modules/v1/chatbot/chatbot.service.ts
git commit -m "refactor: chatbot reads knowledge exclusively from DB, remove static files"
```

---

### Task 5: Public conversation/message logging

**Files:**
- Create: `apps/backend/src/modules/v1/chatbot/chatbot-logging.service.ts`
- Modify: `apps/backend/src/modules/v1/chatbot/chatbot.service.ts`, `apps/backend/src/modules/v1/chatbot/chatbot.module.ts`

**Interfaces:**
- Produces: `ChatbotLoggingService.log(args: { sessionId?: string; ip: string; userMessage: string; assistantReply: string; section: ChatbotSection | null; matchedVia: "quick_answer" | "llm" | "out_of_scope" }): Promise<void>` — fire-and-forget, never throws.

- [ ] **Step 1: Write the service**

Create `apps/backend/src/modules/v1/chatbot/chatbot-logging.service.ts`:

```ts
import { Injectable, Logger } from "@nestjs/common"
import { eq } from "drizzle-orm"

import type { ChatbotSection } from "@repo/contracts"
import { chatbotConversations, chatbotMessages } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export type ChatbotMatchedVia = "quick_answer" | "llm" | "out_of_scope"

/**
 * Fire-and-forget conversation/message logging for the admin panel. Never throws —
 * a logging failure must never block or fail the chat response.
 */
@Injectable()
export class ChatbotLoggingService {
	private readonly logger = new Logger(ChatbotLoggingService.name)

	async log(args: {
		sessionId?: string
		ip: string
		userMessage: string
		assistantReply: string
		section: ChatbotSection | null
		matchedVia: ChatbotMatchedVia
	}): Promise<void> {
		if (!args.sessionId) return
		try {
			const conversationId = await this.upsertConversation(args.sessionId, args.ip)
			await db.insert(chatbotMessages).values([
				{ conversationId, role: "user", content: args.userMessage, section: args.section, matchedVia: null },
				{
					conversationId,
					role: "assistant",
					content: args.assistantReply,
					section: args.section,
					matchedVia: args.matchedVia,
				},
			])
		} catch (error) {
			this.logger.warn(
				`Chatbot logging failed (non-fatal): ${error instanceof Error ? error.message : String(error)}`
			)
		}
	}

	private async upsertConversation(sessionId: string, ip: string): Promise<number> {
		const [existing] = await db
			.select({ id: chatbotConversations.id })
			.from(chatbotConversations)
			.where(eq(chatbotConversations.sessionId, sessionId))
			.limit(1)

		if (existing) {
			await db
				.update(chatbotConversations)
				.set({ lastMessageAt: new Date() })
				.where(eq(chatbotConversations.id, existing.id))
			return existing.id
		}

		const [created] = await db
			.insert(chatbotConversations)
			.values({ sessionId, ip })
			.returning({ id: chatbotConversations.id })
		return created!.id
	}
}
```

- [ ] **Step 2: Wire it into `ChatbotService`**

In `apps/backend/src/modules/v1/chatbot/chatbot.service.ts`, add the import and constructor param:

```ts
import { ChatbotLoggingService } from "./chatbot-logging.service"
```

```ts
constructor(
	private readonly openai: ChatbotOpenAiClient,
	private readonly knowledgeIndex: ChatbotKnowledgeIndexService,
	private readonly rateLimit: ChatbotRateLimitService,
	private readonly logging: ChatbotLoggingService
) {}
```

Wrap each of the three return points with a logging call. The quick-answer path:

```ts
const quickAnswer = this.knowledgeIndex.matchQuickAnswer(message)
if (quickAnswer) {
	void this.logging.log({
		sessionId: input.sessionId,
		ip: clientIp,
		userMessage: message,
		assistantReply: quickAnswer.answerText,
		section: quickAnswer.section,
		matchedVia: "quick_answer",
	})
	return { reply: quickAnswer.answerText, section: quickAnswer.section }
}
```

The unavailable/out-of-scope path (`CHATBOT_UNAVAILABLE_REPLY` case is a config issue, not logged — only the retrieval-threshold out-of-scope case is a real user turn):

```ts
if (topScore < env.CHATBOT_RETRIEVAL_SCORE_THRESHOLD) {
	void this.logging.log({
		sessionId: input.sessionId,
		ip: clientIp,
		userMessage: message,
		assistantReply: CHATBOT_OUT_OF_SCOPE_REPLY,
		section: null,
		matchedVia: "out_of_scope",
	})
	return { reply: CHATBOT_OUT_OF_SCOPE_REPLY, section: null }
}
```

The LLM path:

```ts
try {
	const reply = await this.openai.chat(buildChatbotSystemPrompt(context), message)
	const trimmedReply = reply.trim()
	const section = retrieved[0]!.chunk.section
	void this.logging.log({
		sessionId: input.sessionId,
		ip: clientIp,
		userMessage: message,
		assistantReply: trimmedReply,
		section,
		matchedVia: "llm",
	})
	return { reply: trimmedReply, section }
} catch (error) {
	...
}
```

- [ ] **Step 3: Register the provider**

In `apps/backend/src/modules/v1/chatbot/chatbot.module.ts`:

```ts
import { ChatbotLoggingService } from "./chatbot-logging.service"
```

```ts
providers: [
	ChatbotService,
	ChatbotOpenAiClient,
	ChatbotKnowledgeIndexService,
	ChatbotRateLimitService,
	ChatbotLoggingService,
],
```

- [ ] **Step 4: Typecheck and lint**

Run: `cd apps/backend && npx tsc --noEmit && npx eslint src/modules/v1/chatbot --max-warnings=0`
Expected: no errors.

- [ ] **Step 5: Manual verification**

With `pnpm dev` running:

```bash
curl -s -X POST http://localhost:3080/api/v1/chatbot/chat -H "Content-Type: application/json" -d "{\"message\":\"Is creating an account free?\",\"sessionId\":\"11111111-1111-1111-1111-111111111111\"}"
```

Then:

```bash
cd packages/db && node -e "
require('dotenv').config();
const { Client } = require('pg');
const c = new Client({ connectionString: process.env.DATABASE_URL });
c.connect().then(async () => {
  const r = await c.query(\"select role, matched_via, section from chatbot_messages m join chatbot_conversations c on c.id = m.conversation_id where c.session_id = '11111111-1111-1111-1111-111111111111' order by m.created_at\");
  console.log(r.rows);
  await c.end();
});
"
```
Expected: two rows — `{role: 'user', matched_via: null, section: 'faqs'}` and `{role: 'assistant', matched_via: 'quick_answer', section: 'faqs'}`.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src/modules/v1/chatbot/chatbot-logging.service.ts apps/backend/src/modules/v1/chatbot/chatbot.service.ts apps/backend/src/modules/v1/chatbot/chatbot.module.ts
git commit -m "feat: log chatbot conversations and messages for the admin panel"
```

---

### Task 6: Admin contract — knowledge CRUD + conversation schemas/routes

**Files:**
- Modify: `packages/contracts/src/modules/v1/admin/admin.schema.ts`
- Modify: `packages/contracts/src/modules/v1/admin/admin.contract.ts`
- Modify: `packages/contracts/src/index.ts`

**Interfaces:**
- Produces: `ChatbotKnowledgeItemSchema`, `AdminListChatbotKnowledgeInputSchema`/`ResultSchema`, `AdminCreateChatbotKnowledgeItemSchema`, `AdminUpdateChatbotKnowledgeItemSchema`, `AdminChatbotKnowledgeItemIdSchema`, `ChatbotConversationSummarySchema`, `ChatbotConversationDetailSchema`, `AdminListChatbotConversationsInputSchema`/`ResultSchema` + inferred types — consumed by Task 7 (`AdminService`), Task 8 (hooks).

- [ ] **Step 1: Add schemas**

In `packages/contracts/src/modules/v1/admin/admin.schema.ts`, add the import (near the top, alongside the other cross-module imports):

```ts
import { ChatbotSectionSchema } from "../chatbot/chatbot.schema.js"
```

Then add, anywhere after the existing schema blocks (e.g. right before `export type AdminCancellationAnalyticsInput = ...`):

```ts
export const ChatbotKnowledgeKindSchema = z.enum(["chunk", "quick_answer"])
export const ChatbotKnowledgeSourceSchema = z.enum(["manual", "ocr"])

export const ChatbotKnowledgeItemSchema = z.object({
	id: z.number().int().positive(),
	section: ChatbotSectionSchema,
	kind: ChatbotKnowledgeKindSchema,
	heading: z.string(),
	question: z.string().nullable(),
	answerText: z.string(),
	source: ChatbotKnowledgeSourceSchema,
	createdAt: z.string(),
	updatedAt: z.string(),
})

export const AdminListChatbotKnowledgeInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).optional().default(25),
	offset: z.coerce.number().int().min(0).optional().default(0),
	section: ChatbotSectionSchema.optional(),
	kind: ChatbotKnowledgeKindSchema.optional(),
	q: z.string().trim().max(255).optional(),
})

export const AdminListChatbotKnowledgeResultSchema = z.object({
	items: z.array(ChatbotKnowledgeItemSchema),
	total: z.number().int().nonnegative(),
})

export const AdminChatbotKnowledgeItemIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const AdminCreateChatbotKnowledgeItemSchema = z.object({
	section: ChatbotSectionSchema,
	kind: ChatbotKnowledgeKindSchema,
	heading: z.string().trim().min(1).max(200),
	question: z.string().trim().min(1).max(300).nullable(),
	answerText: z.string().trim().min(1).max(4000),
})

export const AdminUpdateChatbotKnowledgeItemSchema = AdminCreateChatbotKnowledgeItemSchema.extend({
	id: z.coerce.number().int().positive(),
})

export const ChatbotMessageRoleSchema = z.enum(["user", "assistant"])
export const ChatbotMatchedViaSchema = z.enum(["quick_answer", "llm", "out_of_scope"]).nullable()

export const ChatbotConversationSummarySchema = z.object({
	id: z.number().int().positive(),
	sessionId: z.string(),
	ip: z.string(),
	startedAt: z.string(),
	lastMessageAt: z.string(),
	messageCount: z.number().int().nonnegative(),
})

export const ChatbotConversationMessageSchema = z.object({
	id: z.number().int().positive(),
	role: ChatbotMessageRoleSchema,
	content: z.string(),
	section: ChatbotSectionSchema.nullable(),
	matchedVia: ChatbotMatchedViaSchema,
	createdAt: z.string(),
})

export const ChatbotConversationDetailSchema = ChatbotConversationSummarySchema.extend({
	messages: z.array(ChatbotConversationMessageSchema),
})

export const AdminListChatbotConversationsInputSchema = z.object({
	limit: z.coerce.number().int().min(1).max(200).optional().default(25),
	offset: z.coerce.number().int().min(0).optional().default(0),
})

export const AdminListChatbotConversationsResultSchema = z.object({
	items: z.array(ChatbotConversationSummarySchema),
	total: z.number().int().nonnegative(),
})

export const AdminChatbotConversationIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export type ChatbotKnowledgeItem = z.infer<typeof ChatbotKnowledgeItemSchema>
export type AdminListChatbotKnowledgeInput = z.infer<typeof AdminListChatbotKnowledgeInputSchema>
export type AdminListChatbotKnowledgeResult = z.infer<typeof AdminListChatbotKnowledgeResultSchema>
export type AdminCreateChatbotKnowledgeItemInput = z.infer<typeof AdminCreateChatbotKnowledgeItemSchema>
export type AdminUpdateChatbotKnowledgeItemInput = z.infer<typeof AdminUpdateChatbotKnowledgeItemSchema>
export type ChatbotConversationSummary = z.infer<typeof ChatbotConversationSummarySchema>
export type ChatbotConversationDetail = z.infer<typeof ChatbotConversationDetailSchema>
export type AdminListChatbotConversationsInput = z.infer<typeof AdminListChatbotConversationsInputSchema>
export type AdminListChatbotConversationsResult = z.infer<typeof AdminListChatbotConversationsResultSchema>
```

- [ ] **Step 2: Add routes**

In `packages/contracts/src/modules/v1/admin/admin.contract.ts`, add to the import block from `./admin.schema.js`:

```ts
AdminChatbotConversationIdSchema,
AdminChatbotKnowledgeItemIdSchema,
AdminCreateChatbotKnowledgeItemSchema,
AdminListChatbotConversationsInputSchema,
AdminListChatbotConversationsResultSchema,
AdminListChatbotKnowledgeInputSchema,
AdminListChatbotKnowledgeResultSchema,
AdminUpdateChatbotKnowledgeItemSchema,
ChatbotConversationDetailSchema,
ChatbotKnowledgeItemSchema,
```

Then add to the `adminContract` object (after `cancellationAnalytics`, before the closing `}`):

```ts
	listChatbotKnowledge: oc
		.route({
			method: "GET",
			path: "/admin/chatbot/knowledge",
			summary: "List chatbot knowledge base items",
			tags: ["Admin"],
		})
		.input(AdminListChatbotKnowledgeInputSchema)
		.output(AdminListChatbotKnowledgeResultSchema),

	createChatbotKnowledgeItem: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/knowledge",
			summary: "Create a chatbot knowledge base item",
			tags: ["Admin"],
		})
		.input(AdminCreateChatbotKnowledgeItemSchema)
		.output(ChatbotKnowledgeItemSchema),

	updateChatbotKnowledgeItem: oc
		.route({
			method: "PUT",
			path: "/admin/chatbot/knowledge",
			summary: "Update a chatbot knowledge base item",
			tags: ["Admin"],
		})
		.input(AdminUpdateChatbotKnowledgeItemSchema)
		.output(ChatbotKnowledgeItemSchema),

	deleteChatbotKnowledgeItem: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/knowledge/delete",
			summary: "Delete a chatbot knowledge base item",
			tags: ["Admin"],
		})
		.input(AdminChatbotKnowledgeItemIdSchema)
		.output(z.object({ ok: z.literal(true) })),

	listChatbotConversations: oc
		.route({
			method: "GET",
			path: "/admin/chatbot/conversations",
			summary: "List chatbot conversations",
			tags: ["Admin"],
		})
		.input(AdminListChatbotConversationsInputSchema)
		.output(AdminListChatbotConversationsResultSchema),

	getChatbotConversation: oc
		.route({
			method: "GET",
			path: "/admin/chatbot/conversations/{id}",
			summary: "Get a chatbot conversation transcript",
			tags: ["Admin"],
		})
		.input(AdminChatbotConversationIdSchema)
		.output(ChatbotConversationDetailSchema),
```

- [ ] **Step 3: Re-export types**

In `packages/contracts/src/index.ts`, in the block of `export type { ... } from "./modules/v1/admin/admin.schema.js"` (around line 255-280), add:

```ts
AdminChatbotConversationIdSchema is a schema not a type — skip.
```

Actually add the **types** (not schemas) to the existing type-only export block:

```ts
	AdminCreateChatbotKnowledgeItemInput,
	AdminListChatbotConversationsInput,
	AdminListChatbotConversationsResult,
	AdminListChatbotKnowledgeInput,
	AdminListChatbotKnowledgeResult,
	AdminUpdateChatbotKnowledgeItemInput,
	ChatbotConversationDetail,
	ChatbotConversationSummary,
	ChatbotKnowledgeItem,
```

(Insert alphabetically into the existing list at line 255-280.)

- [ ] **Step 4: Typecheck, lint, format**

Run: `cd packages/contracts && npx tsc --noEmit && npx eslint src/modules/v1/admin src/index.ts --max-warnings=0 && npx prettier --check src/modules/v1/admin/admin.schema.ts src/modules/v1/admin/admin.contract.ts src/index.ts`
Expected: no errors. If prettier flags formatting, run `npx prettier --write` on the same files and re-check.

- [ ] **Step 5: Commit**

```bash
git add packages/contracts/src/modules/v1/admin/admin.schema.ts packages/contracts/src/modules/v1/admin/admin.contract.ts packages/contracts/src/index.ts
git commit -m "feat: add chatbot knowledge + conversation admin contract routes"
```

---

### Task 7: `AdminService`/`AdminController` — knowledge CRUD + conversations

**Files:**
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.controller.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.module.ts`

**Interfaces:**
- Consumes: `ChatbotKnowledgeIndexService.reembedItem()`/`.removeItem()` (Task 3).
- Produces: `AdminService.listChatbotKnowledgeItems`, `.createChatbotKnowledgeItem`, `.updateChatbotKnowledgeItem`, `.deleteChatbotKnowledgeItem`, `.listChatbotConversations`, `.getChatbotConversation` — consumed by Task 8 (frontend hooks) via the controller.

- [ ] **Step 1: Import the new schema types and tables in `admin.service.ts`**

Add to the `@repo/contracts` import block:

```ts
type AdminCreateChatbotKnowledgeItemInput,
type AdminListChatbotConversationsInput,
type AdminListChatbotKnowledgeInput,
type AdminUpdateChatbotKnowledgeItemInput,
type ChatbotConversationDetail,
type ChatbotKnowledgeItem,
```

Add to the `@repo/db/schema` import block:

```ts
chatbotConversations,
chatbotKnowledgeItems,
chatbotMessages,
```

Add a constructor import and param for the index service:

```ts
import { ChatbotKnowledgeIndexService } from "@/modules/v1/chatbot/knowledge-index.service"
```

Find the `AdminService` constructor (it already injects `DoconchainAdapterService`, `PaymentRefundService`, `PaymentsService`, `WalletService` per the imports read earlier) and add `private readonly chatbotKnowledgeIndex: ChatbotKnowledgeIndexService` as another constructor param.

- [ ] **Step 2: Add the knowledge CRUD methods**

Add to `AdminService`, following the exact `listTickets`/`getTicket`/`updateTicketStatus` shape:

```ts
private toChatbotKnowledgeItem(row: typeof chatbotKnowledgeItems.$inferSelect): ChatbotKnowledgeItem {
	return {
		id: row.id,
		section: row.section,
		kind: row.kind,
		heading: row.heading,
		question: row.question,
		answerText: row.answerText,
		source: row.source,
		createdAt: row.createdAt.toISOString(),
		updatedAt: row.updatedAt.toISOString(),
	}
}

async listChatbotKnowledgeItems(input: AdminListChatbotKnowledgeInput) {
	const filters: SQL[] = []

	if (input.section) {
		filters.push(eq(chatbotKnowledgeItems.section, input.section))
	}
	if (input.kind) {
		filters.push(eq(chatbotKnowledgeItems.kind, input.kind))
	}
	const q = input.q?.trim()
	if (q) {
		const like = `%${q}%`
		filters.push(or(ilike(chatbotKnowledgeItems.heading, like), ilike(chatbotKnowledgeItems.answerText, like))!)
	}

	const where = filters.length > 0 ? and(...filters) : undefined

	const [countRow] = await db.select({ n: count() }).from(chatbotKnowledgeItems).where(where)
	const rows = await db
		.select()
		.from(chatbotKnowledgeItems)
		.where(where)
		.orderBy(desc(chatbotKnowledgeItems.updatedAt))
		.limit(input.limit)
		.offset(input.offset)

	return {
		items: rows.map(row => this.toChatbotKnowledgeItem(row)),
		total: Number(countRow?.n ?? 0),
	}
}

async createChatbotKnowledgeItem(input: AdminCreateChatbotKnowledgeItemInput, actorUserId: string) {
	const [row] = await db
		.insert(chatbotKnowledgeItems)
		.values({
			section: input.section,
			kind: input.kind,
			heading: input.heading,
			question: input.question,
			answerText: input.answerText,
			source: "manual",
			createdBy: actorUserId,
			updatedBy: actorUserId,
		})
		.returning()

	await this.chatbotKnowledgeIndex.reembedItem(row!.id)
	return this.toChatbotKnowledgeItem(row!)
}

async updateChatbotKnowledgeItem(input: AdminUpdateChatbotKnowledgeItemInput, actorUserId: string) {
	const [existing] = await db
		.select()
		.from(chatbotKnowledgeItems)
		.where(eq(chatbotKnowledgeItems.id, input.id))
		.limit(1)
	if (!existing) {
		throw new NotFoundException(`Chatbot knowledge item ${input.id} not found`)
	}

	const [updated] = await db
		.update(chatbotKnowledgeItems)
		.set({
			section: input.section,
			kind: input.kind,
			heading: input.heading,
			question: input.question,
			answerText: input.answerText,
			updatedBy: actorUserId,
			updatedAt: new Date(),
		})
		.where(eq(chatbotKnowledgeItems.id, input.id))
		.returning()

	await this.chatbotKnowledgeIndex.reembedItem(input.id)
	return this.toChatbotKnowledgeItem(updated!)
}

async deleteChatbotKnowledgeItem(id: number): Promise<void> {
	const [existing] = await db
		.select({ id: chatbotKnowledgeItems.id })
		.from(chatbotKnowledgeItems)
		.where(eq(chatbotKnowledgeItems.id, id))
		.limit(1)
	if (!existing) {
		throw new NotFoundException(`Chatbot knowledge item ${id} not found`)
	}
	await db.delete(chatbotKnowledgeItems).where(eq(chatbotKnowledgeItems.id, id))
	this.chatbotKnowledgeIndex.removeItem(id)
}
```

- [ ] **Step 3: Add the conversation methods**

```ts
async listChatbotConversations(input: AdminListChatbotConversationsInput) {
	const [countRow] = await db.select({ n: count() }).from(chatbotConversations)
	const rows = await db
		.select({
			id: chatbotConversations.id,
			sessionId: chatbotConversations.sessionId,
			ip: chatbotConversations.ip,
			startedAt: chatbotConversations.startedAt,
			lastMessageAt: chatbotConversations.lastMessageAt,
			messageCount: count(chatbotMessages.id),
		})
		.from(chatbotConversations)
		.leftJoin(chatbotMessages, eq(chatbotMessages.conversationId, chatbotConversations.id))
		.groupBy(chatbotConversations.id)
		.orderBy(desc(chatbotConversations.lastMessageAt))
		.limit(input.limit)
		.offset(input.offset)

	return {
		items: rows.map(row => ({
			id: row.id,
			sessionId: row.sessionId,
			ip: row.ip,
			startedAt: row.startedAt.toISOString(),
			lastMessageAt: row.lastMessageAt.toISOString(),
			messageCount: Number(row.messageCount),
		})),
		total: Number(countRow?.n ?? 0),
	}
}

async getChatbotConversation(id: number): Promise<ChatbotConversationDetail> {
	const [conversation] = await db
		.select()
		.from(chatbotConversations)
		.where(eq(chatbotConversations.id, id))
		.limit(1)
	if (!conversation) {
		throw new NotFoundException(`Chatbot conversation ${id} not found`)
	}

	const messages = await db
		.select()
		.from(chatbotMessages)
		.where(eq(chatbotMessages.conversationId, id))
		.orderBy(chatbotMessages.createdAt)

	return {
		id: conversation.id,
		sessionId: conversation.sessionId,
		ip: conversation.ip,
		startedAt: conversation.startedAt.toISOString(),
		lastMessageAt: conversation.lastMessageAt.toISOString(),
		messageCount: messages.length,
		messages: messages.map(m => ({
			id: m.id,
			role: m.role,
			content: m.content,
			section: m.section as ChatbotConversationDetail["messages"][number]["section"],
			matchedVia: m.matchedVia,
			createdAt: m.createdAt.toISOString(),
		})),
	}
}
```

- [ ] **Step 4: Wire the controller**

In `apps/backend/src/modules/v1/admin/admin.controller.ts`, add after `cancellationAnalytics` (still inside the class, before the closing `}`):

```ts
@Implement(v1.admin.listChatbotKnowledge)
async listChatbotKnowledge() {
	return implement(v1.admin.listChatbotKnowledge).handler(async ({ input }) => {
		return this.service.listChatbotKnowledgeItems(input)
	})
}

@Implement(v1.admin.createChatbotKnowledgeItem)
async createChatbotKnowledgeItem(@Session() session: UserSession) {
	return implement(v1.admin.createChatbotKnowledgeItem).handler(async ({ input }) => {
		const actorId = session.user?.id
		if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return this.service.createChatbotKnowledgeItem(input, actorId)
	})
}

@Implement(v1.admin.updateChatbotKnowledgeItem)
async updateChatbotKnowledgeItem(@Session() session: UserSession) {
	return implement(v1.admin.updateChatbotKnowledgeItem).handler(async ({ input }) => {
		const actorId = session.user?.id
		if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return this.service.updateChatbotKnowledgeItem(input, actorId)
	})
}

@Implement(v1.admin.deleteChatbotKnowledgeItem)
async deleteChatbotKnowledgeItem() {
	return implement(v1.admin.deleteChatbotKnowledgeItem).handler(async ({ input }) => {
		await this.service.deleteChatbotKnowledgeItem(input.id)
		return { ok: true as const }
	})
}

@Implement(v1.admin.listChatbotConversations)
async listChatbotConversations() {
	return implement(v1.admin.listChatbotConversations).handler(async ({ input }) => {
		return this.service.listChatbotConversations(input)
	})
}

@Implement(v1.admin.getChatbotConversation)
async getChatbotConversation() {
	return implement(v1.admin.getChatbotConversation).handler(async ({ input }) => {
		return this.service.getChatbotConversation(input.id)
	})
}
```

- [ ] **Step 5: Wire the module**

In `apps/backend/src/modules/v1/admin/admin.module.ts`:

```ts
import { Module } from "@nestjs/common"

import { ChatbotModule } from "../chatbot/chatbot.module"
import { PaymentsModule } from "../payments/payments.module"
import { WalletModule } from "../wallet/wallet.module"
import { AdminController } from "./admin.controller"
import { AdminService } from "./admin.service"

@Module({
	imports: [PaymentsModule, WalletModule, ChatbotModule],
	controllers: [AdminController],
	providers: [AdminService],
})
export class AdminModule {}
```

- [ ] **Step 6: Typecheck and lint**

Run: `cd apps/backend && npx tsc --noEmit && npx eslint src/modules/v1/admin --max-warnings=0`
Expected: no errors.

- [ ] **Step 7: Manual verification**

With `pnpm dev` running and an admin session cookie (sign in with a locally provisioned admin credential in the browser first, then copy the session cookie for curl, or verify via the browser directly once Task 12 wires the UI). Minimal DB-level check meanwhile:

```bash
curl -s http://localhost:3080/api/v1/admin/chatbot/knowledge?limit=5 -H "Cookie: <admin session cookie>"
```
Expected: `{"items":[...5 rows...],"total":<N>}` matching the migrated row count from Task 2.

- [ ] **Step 8: Commit**

```bash
git add apps/backend/src/modules/v1/admin/admin.service.ts apps/backend/src/modules/v1/admin/admin.controller.ts apps/backend/src/modules/v1/admin/admin.module.ts
git commit -m "feat: admin chatbot knowledge CRUD + conversation endpoints"
```

---

### Task 8: Admin frontend — hooks, FAQ/knowledge CRUD page

**Files:**
- Modify: `apps/web/features/admin/api/admin.hooks.ts`
- Create: `apps/web/features/admin/components/admin-chatbot-faqs-content.tsx`
- Create: `apps/web/features/admin/components/admin-chatbot-knowledge-form-dialog.tsx`
- Create: `apps/web/app/(admin)/admin/chatbot/faqs/page.tsx`

**Interfaces:**
- Consumes: `admin.listChatbotKnowledge`, `.createChatbotKnowledgeItem`, `.updateChatbotKnowledgeItem`, `.deleteChatbotKnowledgeItem` (Task 6/7).

- [ ] **Step 1: Add hooks**

In `apps/web/features/admin/api/admin.hooks.ts`, add to the `@repo/contracts` import block:

```ts
AdminCreateChatbotKnowledgeItemInput,
AdminListChatbotKnowledgeInput,
AdminListChatbotKnowledgeResult,
AdminUpdateChatbotKnowledgeItemInput,
ChatbotKnowledgeItem,
```

Add, following the `useAdminTicketsQuery`/`useUpdateAdminTicketStatusMutation` pattern exactly:

```ts
export function useAdminChatbotKnowledgeQuery(input: AdminListChatbotKnowledgeInput) {
	return useQuery<AdminListChatbotKnowledgeResult>({
		...api.admin.listChatbotKnowledge.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useCreateChatbotKnowledgeItemMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminCreateChatbotKnowledgeItemInput) =>
			(
				orpcClient as {
					admin: { createChatbotKnowledgeItem: (input: AdminCreateChatbotKnowledgeItemInput) => Promise<ChatbotKnowledgeItem> }
				}
			).admin.createChatbotKnowledgeItem(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}

export function useUpdateChatbotKnowledgeItemMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminUpdateChatbotKnowledgeItemInput) =>
			(
				orpcClient as {
					admin: { updateChatbotKnowledgeItem: (input: AdminUpdateChatbotKnowledgeItemInput) => Promise<ChatbotKnowledgeItem> }
				}
			).admin.updateChatbotKnowledgeItem(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}

export function useDeleteChatbotKnowledgeItemMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: number }) =>
			(orpcClient as { admin: { deleteChatbotKnowledgeItem: (input: { id: number }) => Promise<{ ok: true }> } })
				.admin.deleteChatbotKnowledgeItem(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}
```

- [ ] **Step 2: Build the form dialog**

Create `apps/web/features/admin/components/admin-chatbot-knowledge-form-dialog.tsx`:

```tsx
"use client"

import * as React from "react"

import type { ChatbotKnowledgeItem } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import {
	useCreateChatbotKnowledgeItemMutation,
	useUpdateChatbotKnowledgeItemMutation,
} from "@/features/admin/api/admin.hooks"

const SECTIONS = [
	"how-it-works",
	"features",
	"verify",
	"compliance",
	"faqs",
	"contact",
	"enp-commission",
	"partners",
	"about",
] as const

const KINDS = ["chunk", "quick_answer"] as const

export function AdminChatbotKnowledgeFormDialog({
	open,
	onOpenChange,
	item,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** undefined = create mode */
	item?: ChatbotKnowledgeItem
}) {
	const [section, setSection] = React.useState<(typeof SECTIONS)[number]>(item?.section ?? "faqs")
	const [kind, setKind] = React.useState<(typeof KINDS)[number]>(item?.kind ?? "quick_answer")
	const [heading, setHeading] = React.useState(item?.heading ?? "")
	const [question, setQuestion] = React.useState(item?.question ?? "")
	const [answerText, setAnswerText] = React.useState(item?.answerText ?? "")
	const [error, setError] = React.useState<string>()

	React.useEffect(() => {
		if (!open) return
		setSection(item?.section ?? "faqs")
		setKind(item?.kind ?? "quick_answer")
		setHeading(item?.heading ?? "")
		setQuestion(item?.question ?? "")
		setAnswerText(item?.answerText ?? "")
		setError(undefined)
	}, [open, item])

	const createMutation = useCreateChatbotKnowledgeItemMutation()
	const updateMutation = useUpdateChatbotKnowledgeItemMutation()
	const pending = createMutation.isPending || updateMutation.isPending

	async function handleSubmit(event: React.FormEvent) {
		event.preventDefault()
		setError(undefined)
		const payload = {
			section,
			kind,
			heading: heading.trim(),
			question: question.trim() ? question.trim() : null,
			answerText: answerText.trim(),
		}
		try {
			if (item) {
				await updateMutation.mutateAsync({ id: item.id, ...payload })
			} else {
				await createMutation.mutateAsync(payload)
			}
			onOpenChange(false)
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "Could not save this item.")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{item ? "Edit knowledge item" : "Add knowledge item"}</DialogTitle>
				</DialogHeader>
				<form onSubmit={handleSubmit} className="space-y-4">
					<div className="grid grid-cols-2 gap-3">
						<div className="space-y-1.5">
							<label className="text-sm font-medium">Section</label>
							<Select value={section} onValueChange={value => setSection(value as (typeof SECTIONS)[number])}>
								<SelectTrigger>
									<SelectValue>{section}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{SECTIONS.map(option => (
										<SelectItem key={option} value={option}>
											{option}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="space-y-1.5">
							<label className="text-sm font-medium">Kind</label>
							<Select value={kind} onValueChange={value => setKind(value as (typeof KINDS)[number])}>
								<SelectTrigger>
									<SelectValue>{kind}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{KINDS.map(option => (
										<SelectItem key={option} value={option}>
											{option}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>
					<div className="space-y-1.5">
						<label className="text-sm font-medium">Heading</label>
						<Input value={heading} onChange={e => setHeading(e.target.value)} required maxLength={200} />
					</div>
					{kind === "quick_answer" ? (
						<div className="space-y-1.5">
							<label className="text-sm font-medium">Question (for matching)</label>
							<Input value={question} onChange={e => setQuestion(e.target.value)} maxLength={300} />
						</div>
					) : null}
					<div className="space-y-1.5">
						<label className="text-sm font-medium">Answer text</label>
						<Textarea
							value={answerText}
							onChange={e => setAnswerText(e.target.value)}
							required
							maxLength={4000}
							rows={6}
						/>
					</div>
					{error ? <p className="text-destructive text-sm">{error}</p> : null}
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
							Cancel
						</Button>
						<Button type="submit" disabled={pending}>
							{pending ? "Saving..." : "Save"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
```

- [ ] **Step 3: Build the list content**

Create `apps/web/features/admin/components/admin-chatbot-faqs-content.tsx`:

```tsx
"use client"

import * as React from "react"

import type { ChatbotKnowledgeItem } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useAdminChatbotKnowledgeQuery,
	useDeleteChatbotKnowledgeItemMutation,
} from "@/features/admin/api/admin.hooks"

import { AdminChatbotKnowledgeFormDialog } from "./admin-chatbot-knowledge-form-dialog"

const PAGE_SIZE = 20
const KIND_FILTERS = ["all", "chunk", "quick_answer"] as const

export function AdminChatbotFaqsContent() {
	const [page, setPage] = React.useState(0)
	const [searchInput, setSearchInput] = React.useState("")
	const [query, setQuery] = React.useState("")
	const [kind, setKind] = React.useState<(typeof KIND_FILTERS)[number]>("all")
	const [dialogOpen, setDialogOpen] = React.useState(false)
	const [editingItem, setEditingItem] = React.useState<ChatbotKnowledgeItem>()

	React.useEffect(() => {
		const timer = window.setTimeout(() => {
			setQuery(searchInput.trim())
			setPage(0)
		}, 250)
		return () => window.clearTimeout(timer)
	}, [searchInput])

	const offset = page * PAGE_SIZE
	const listQuery = useAdminChatbotKnowledgeQuery({
		limit: PAGE_SIZE,
		offset,
		...(query ? { q: query } : {}),
		...(kind !== "all" ? { kind } : {}),
	})
	const deleteMutation = useDeleteChatbotKnowledgeItemMutation()

	const items = listQuery.data?.items ?? []
	const total = listQuery.data?.total ?? 0

	function openCreate() {
		setEditingItem(undefined)
		setDialogOpen(true)
	}

	function openEdit(item: ChatbotKnowledgeItem) {
		setEditingItem(item)
		setDialogOpen(true)
	}

	return (
		<Card>
			<CardHeader className="gap-4">
				<div className="flex items-start justify-between gap-4">
					<div>
						<CardTitle>Chatbot knowledge base</CardTitle>
						<p className="text-muted-foreground mt-1 text-sm">
							FAQ answers and retrieval content the chatbot draws from.
						</p>
					</div>
					<Button type="button" onClick={openCreate}>
						Add item
					</Button>
				</div>
				<div className="grid grid-cols-1 gap-3 sm:max-w-2xl sm:grid-cols-2">
					<Input
						placeholder="Search heading or answer"
						value={searchInput}
						onChange={e => setSearchInput(e.target.value)}
					/>
					<Select
						value={kind}
						onValueChange={value => {
							setKind(value as (typeof KIND_FILTERS)[number])
							setPage(0)
						}}
					>
						<SelectTrigger>
							<SelectValue>{kind === "all" ? "All kinds" : kind}</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{KIND_FILTERS.map(option => (
								<SelectItem key={option} value={option}>
									{option === "all" ? "All kinds" : option}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</CardHeader>
			<CardContent>
				{listQuery.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No knowledge base items found.</p>
				) : (
					<>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Section</TableHead>
									<TableHead>Kind</TableHead>
									<TableHead>Heading</TableHead>
									<TableHead>Source</TableHead>
									<TableHead className="text-right">Actions</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(item => (
									<TableRow key={item.id}>
										<TableCell>
											<Badge variant="outline">{item.section}</Badge>
										</TableCell>
										<TableCell>
											<Badge variant="secondary">{item.kind}</Badge>
										</TableCell>
										<TableCell className="max-w-[24rem]">
											<p className="truncate text-sm">{item.heading}</p>
										</TableCell>
										<TableCell>
											<Badge variant={item.source === "ocr" ? "default" : "outline"}>{item.source}</Badge>
										</TableCell>
										<TableCell className="space-x-2 text-right">
											<Button type="button" variant="outline" size="sm" onClick={() => openEdit(item)}>
												Edit
											</Button>
											<Button
												type="button"
												variant="destructive"
												size="sm"
												disabled={deleteMutation.isPending}
												onClick={() => deleteMutation.mutate({ id: item.id })}
											>
												Delete
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						<div className="mt-4 flex flex-wrap items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs">
								Showing {offset + 1}-{Math.min(offset + items.length, total)} of {total}
							</p>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={page === 0}
									onClick={() => setPage(p => Math.max(0, p - 1))}
								>
									Previous
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={offset + PAGE_SIZE >= total}
									onClick={() => setPage(p => p + 1)}
								>
									Next
								</Button>
							</div>
						</div>
					</>
				)}
			</CardContent>
			<AdminChatbotKnowledgeFormDialog open={dialogOpen} onOpenChange={setDialogOpen} item={editingItem} />
		</Card>
	)
}
```

- [ ] **Step 4: Add the page**

Create `apps/web/app/(admin)/admin/chatbot/faqs/page.tsx`:

```tsx
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotFaqsContent } from "@/features/admin/components/admin-chatbot-faqs-content"

export const metadata: Metadata = {
	title: "Chatbot Knowledge Base",
}

export default function AdminChatbotFaqsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Chatbot knowledge base"
				description="Edit the FAQ answers and retrieval content the site chatbot draws from."
			/>
			<AdminChatbotFaqsContent />
		</div>
	)
}
```

(No explicit role check needed here — the overview page (`/admin`) has none either, since `admin` and `super_admin` are both allowed by default at the controller level and there's no narrower restriction for this feature.)

- [ ] **Step 5: Typecheck, lint, format**

Run: `cd apps/web && npx tsc --noEmit && npx eslint features/admin/api/admin.hooks.ts features/admin/components/admin-chatbot-faqs-content.tsx features/admin/components/admin-chatbot-knowledge-form-dialog.tsx "app/(admin)/admin/chatbot/faqs/page.tsx" --max-warnings=0`
Expected: no errors. Then `npx prettier --write` the same files and re-check with `--check`.

- [ ] **Step 6: Manual verification**

Start `pnpm dev`, sign in as `admin@qlegal.local`, navigate to `/admin/chatbot/faqs`. Confirm the migrated rows (Task 2) show up, search/filter work, "Add item" creates a row that appears after refetch, "Edit" changes persist, "Delete" removes the row. Take a screenshot via the browser preview tools to confirm.

- [ ] **Step 7: Commit**

```bash
git add apps/web/features/admin/api/admin.hooks.ts apps/web/features/admin/components/admin-chatbot-faqs-content.tsx apps/web/features/admin/components/admin-chatbot-knowledge-form-dialog.tsx "apps/web/app/(admin)/admin/chatbot/faqs/page.tsx"
git commit -m "feat: admin chatbot knowledge base CRUD page"
```

---

### Task 9: Admin frontend — conversations list + detail pages

**Files:**
- Modify: `apps/web/features/admin/api/admin.hooks.ts`
- Create: `apps/web/features/admin/components/admin-chatbot-conversations-content.tsx`
- Create: `apps/web/features/admin/components/admin-chatbot-conversation-detail-content.tsx`
- Create: `apps/web/app/(admin)/admin/chatbot/conversations/page.tsx`
- Create: `apps/web/app/(admin)/admin/chatbot/conversations/[id]/page.tsx`

**Interfaces:**
- Consumes: `admin.listChatbotConversations`, `.getChatbotConversation` (Task 6/7).

- [ ] **Step 1: Add hooks**

In `apps/web/features/admin/api/admin.hooks.ts`, add to the `@repo/contracts` import:

```ts
AdminListChatbotConversationsInput,
AdminListChatbotConversationsResult,
ChatbotConversationDetail,
```

```ts
export function useAdminChatbotConversationsQuery(input: AdminListChatbotConversationsInput) {
	return useQuery<AdminListChatbotConversationsResult>({
		...api.admin.listChatbotConversations.queryOptions({
			input,
			staleTime: 15 * 1000,
		}),
	})
}

export function useAdminChatbotConversationQuery(id: number) {
	return useQuery<ChatbotConversationDetail>({
		...api.admin.getChatbotConversation.queryOptions({
			input: { id },
			enabled: Number.isInteger(id) && id > 0,
			staleTime: 15 * 1000,
		}),
	})
}
```

- [ ] **Step 2: Build the list content**

Create `apps/web/features/admin/components/admin-chatbot-conversations-content.tsx`:

```tsx
"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import { useAdminChatbotConversationsQuery } from "@/features/admin/api/admin.hooks"

const PAGE_SIZE = 20

export function AdminChatbotConversationsContent() {
	const router = useRouter()
	const [page, setPage] = React.useState(0)
	const offset = page * PAGE_SIZE
	const listQuery = useAdminChatbotConversationsQuery({ limit: PAGE_SIZE, offset })

	const items = listQuery.data?.items ?? []
	const total = listQuery.data?.total ?? 0

	return (
		<Card>
			<CardHeader>
				<CardTitle>Chatbot conversations</CardTitle>
				<p className="text-muted-foreground mt-1 text-sm">
					Every session the public chatbot widget has logged, most recent first.
				</p>
			</CardHeader>
			<CardContent>
				{listQuery.isPending ? (
					<div className="space-y-2">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				) : items.length === 0 ? (
					<p className="text-muted-foreground text-sm">No conversations logged yet.</p>
				) : (
					<>
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Started</TableHead>
									<TableHead>Last message</TableHead>
									<TableHead>IP</TableHead>
									<TableHead>Messages</TableHead>
									<TableHead className="text-right">Action</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{items.map(conversation => (
									<TableRow key={conversation.id}>
										<TableCell className="text-sm whitespace-nowrap">
											{new Date(conversation.startedAt).toLocaleString()}
										</TableCell>
										<TableCell className="text-sm whitespace-nowrap">
											{new Date(conversation.lastMessageAt).toLocaleString()}
										</TableCell>
										<TableCell className="text-sm">{conversation.ip}</TableCell>
										<TableCell className="text-sm">{conversation.messageCount}</TableCell>
										<TableCell className="text-right">
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => router.push(`/admin/chatbot/conversations/${conversation.id}`)}
											>
												View
											</Button>
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
						<div className="mt-4 flex flex-wrap items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs">
								Showing {offset + 1}-{Math.min(offset + items.length, total)} of {total}
							</p>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={page === 0}
									onClick={() => setPage(p => Math.max(0, p - 1))}
								>
									Previous
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={offset + PAGE_SIZE >= total}
									onClick={() => setPage(p => p + 1)}
								>
									Next
								</Button>
							</div>
						</div>
					</>
				)}
			</CardContent>
		</Card>
	)
}
```

- [ ] **Step 3: Build the detail content**

Create `apps/web/features/admin/components/admin-chatbot-conversation-detail-content.tsx`:

```tsx
"use client"

import { Badge } from "@/core/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { useAdminChatbotConversationQuery } from "@/features/admin/api/admin.hooks"

export function AdminChatbotConversationDetailContent({ conversationId }: { conversationId: number }) {
	const query = useAdminChatbotConversationQuery(conversationId)

	if (query.isPending) {
		return (
			<div className="space-y-2">
				<Skeleton className="h-16 w-full" />
				<Skeleton className="h-16 w-full" />
			</div>
		)
	}

	if (query.isError || !query.data) {
		return (
			<p className="text-destructive text-sm" role="alert">
				Could not load this conversation.
			</p>
		)
	}

	const conversation = query.data

	return (
		<Card>
			<CardHeader>
				<CardTitle>Session {conversation.sessionId}</CardTitle>
				<p className="text-muted-foreground text-sm">
					IP {conversation.ip} · started {new Date(conversation.startedAt).toLocaleString()}
				</p>
			</CardHeader>
			<CardContent className="space-y-4">
				{conversation.messages.map(message => (
					<div
						key={message.id}
						className={cn(
							"max-w-[80%] rounded-2xl border px-4 py-2.5 text-sm",
							message.role === "user" ? "ml-auto bg-muted" : "bg-primary/5 border-primary/10"
						)}
					>
						<p className="whitespace-pre-wrap">{message.content}</p>
						<div className="mt-1.5 flex items-center gap-2">
							<span className="text-muted-foreground text-xs">
								{new Date(message.createdAt).toLocaleTimeString()}
							</span>
							{message.matchedVia ? (
								<Badge variant="outline" className="text-[10px]">
									{message.matchedVia}
								</Badge>
							) : null}
							{message.section ? (
								<Badge variant="secondary" className="text-[10px]">
									{message.section}
								</Badge>
							) : null}
						</div>
					</div>
				))}
			</CardContent>
		</Card>
	)
}
```

- [ ] **Step 4: Add the pages**

Create `apps/web/app/(admin)/admin/chatbot/conversations/page.tsx`:

```tsx
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotConversationsContent } from "@/features/admin/components/admin-chatbot-conversations-content"

export const metadata: Metadata = {
	title: "Chatbot Conversations",
}

export default function AdminChatbotConversationsPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Chatbot conversations"
				description="Browse every session logged by the public chatbot widget."
			/>
			<AdminChatbotConversationsContent />
		</div>
	)
}
```

Create `apps/web/app/(admin)/admin/chatbot/conversations/[id]/page.tsx`:

```tsx
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotConversationDetailContent } from "@/features/admin/components/admin-chatbot-conversation-detail-content"

export const metadata: Metadata = {
	title: "Chatbot Conversation",
}

export default async function AdminChatbotConversationDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	const conversationId = Number(id)

	if (!Number.isInteger(conversationId) || conversationId <= 0) {
		return (
			<div className="space-y-6">
				<PageHeader title="Chatbot conversation" description="Conversation detail" />
				<p className="text-destructive text-sm">Invalid conversation ID.</p>
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader title={`Conversation #${conversationId}`} description="Full message transcript." />
			<AdminChatbotConversationDetailContent conversationId={conversationId} />
		</div>
	)
}
```

- [ ] **Step 5: Typecheck, lint, format**

Run: `cd apps/web && npx tsc --noEmit && npx eslint features/admin/api/admin.hooks.ts features/admin/components/admin-chatbot-conversations-content.tsx features/admin/components/admin-chatbot-conversation-detail-content.tsx "app/(admin)/admin/chatbot/conversations" --max-warnings=0`
Expected: no errors. Then `npx prettier --write` the same files and re-check.

- [ ] **Step 6: Manual verification**

With `pnpm dev` running, sign in as admin, generate a chat message or two via the public widget on `/`, then visit `/admin/chatbot/conversations` — confirm the session shows up, click "View", confirm the transcript renders with correct `matchedVia`/`section` badges.

- [ ] **Step 7: Commit**

```bash
git add apps/web/features/admin/api/admin.hooks.ts apps/web/features/admin/components/admin-chatbot-conversations-content.tsx apps/web/features/admin/components/admin-chatbot-conversation-detail-content.tsx "apps/web/app/(admin)/admin/chatbot/conversations"
git commit -m "feat: admin chatbot conversation browsing pages"
```

---

### Task 10: OCR — vision extraction client method + contract

**Files:**
- Modify: `apps/backend/src/modules/v1/chatbot/openai.client.ts`
- Modify: `packages/contracts/src/modules/v1/admin/admin.schema.ts`, `admin.contract.ts`, `packages/contracts/src/index.ts`
- Test: `apps/backend/src/modules/v1/chatbot/openai.client.spec.ts`

**Interfaces:**
- Produces: `ChatbotOpenAiClient.extractTextFromImage(imageBase64: string, mimeType: string): Promise<string>` — consumed by Task 11 (`AdminService`). `AdminChatbotOcrExtractSchema`, `ChatbotOcrUploadSchema`, `AdminApproveChatbotOcrUploadSchema`, `AdminChatbotOcrUploadIdSchema` — consumed by Task 11.

- [ ] **Step 1: Write the failing test**

Create `apps/backend/src/modules/v1/chatbot/openai.client.spec.ts`:

```ts
import { ChatbotOpenAiClient } from "./openai.client"

describe("ChatbotOpenAiClient", () => {
	it("reports not configured when CHATBOT_OPENAI_API_KEY is unset", () => {
		const client = new ChatbotOpenAiClient()
		expect(client.isConfigured()).toBe(false)
	})

	it("rejects extractTextFromImage when not configured", async () => {
		const client = new ChatbotOpenAiClient()
		await expect(client.extractTextFromImage("Zm9v", "image/png")).rejects.toThrow(
			"Chatbot OpenAI client is not configured"
		)
	})
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd apps/backend && npx jest openai.client.spec.ts`
Expected: FAIL — `client.extractTextFromImage is not a function`. (First test passes already since `isConfigured()` exists; confirm only the second fails.)

- [ ] **Step 3: Add the method**

In `apps/backend/src/modules/v1/chatbot/openai.client.ts`, add after `chat()`:

```ts
async extractTextFromImage(imageBase64: string, mimeType: string): Promise<string> {
	if (!this.client) {
		throw new Error("Chatbot OpenAI client is not configured")
	}
	const completion = await this.client.chat.completions.create({
		model: env.CHATBOT_OPENAI_MODEL,
		max_tokens: 1500,
		temperature: 0,
		messages: [
			{
				role: "user",
				content: [
					{
						type: "text",
						text: "Extract all readable text from this image, verbatim. Return only the extracted text, no commentary.",
					},
					{ type: "image_url", image_url: { url: `data:${mimeType};base64,${imageBase64}` } },
				],
			},
		],
	})
	const content = completion.choices[0]?.message?.content
	if (!content) {
		throw new Error("OpenAI returned no extraction content")
	}
	return content
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `cd apps/backend && npx jest openai.client.spec.ts`
Expected: PASS, 2 tests.

- [ ] **Step 5: Add contract schemas**

In `packages/contracts/src/modules/v1/admin/admin.schema.ts`, add after the conversation schemas from Task 6:

```ts
export const ChatbotOcrStatusSchema = z.enum(["pending", "approved", "discarded"])

export const ChatbotOcrUploadSchema = z.object({
	id: z.number().int().positive(),
	extractedText: z.string().nullable(),
	status: ChatbotOcrStatusSchema,
	createdAt: z.string(),
})

export const AdminChatbotOcrExtractSchema = z.object({
	imageBase64: z.string().min(1).max(8_000_000),
	mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
})

export const AdminChatbotOcrUploadIdSchema = z.object({
	id: z.coerce.number().int().positive(),
})

export const AdminApproveChatbotOcrUploadSchema = z.object({
	id: z.coerce.number().int().positive(),
	section: ChatbotSectionSchema,
	kind: ChatbotKnowledgeKindSchema,
	heading: z.string().trim().min(1).max(200),
	question: z.string().trim().min(1).max(300).nullable(),
	editedText: z.string().trim().min(1).max(4000),
})

export type ChatbotOcrUpload = z.infer<typeof ChatbotOcrUploadSchema>
export type AdminChatbotOcrExtractInput = z.infer<typeof AdminChatbotOcrExtractSchema>
export type AdminApproveChatbotOcrUploadInput = z.infer<typeof AdminApproveChatbotOcrUploadSchema>
```

(`8_000_000` chars ≈ 6MB raw image after base64 decoding — generous enough for a phone photo of a document page, small enough to keep in Postgres text columns and JSON request bodies without issue.)

- [ ] **Step 6: Add contract routes**

In `packages/contracts/src/modules/v1/admin/admin.contract.ts`, add the new schema names to the import block, then add to `adminContract`:

```ts
	extractChatbotOcrText: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/ocr/extract",
			summary: "Run OCR on an uploaded image and queue it for review",
			tags: ["Admin"],
		})
		.input(AdminChatbotOcrExtractSchema)
		.output(ChatbotOcrUploadSchema),

	listPendingChatbotOcrUploads: oc
		.route({
			method: "GET",
			path: "/admin/chatbot/ocr/pending",
			summary: "List OCR uploads awaiting review",
			tags: ["Admin"],
		})
		.output(z.array(ChatbotOcrUploadSchema)),

	approveChatbotOcrUpload: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/ocr/approve",
			summary: "Approve an OCR upload into the knowledge base",
			tags: ["Admin"],
		})
		.input(AdminApproveChatbotOcrUploadSchema)
		.output(ChatbotKnowledgeItemSchema),

	discardChatbotOcrUpload: oc
		.route({
			method: "POST",
			path: "/admin/chatbot/ocr/discard",
			summary: "Discard an OCR upload",
			tags: ["Admin"],
		})
		.input(AdminChatbotOcrUploadIdSchema)
		.output(z.object({ ok: z.literal(true) })),
```

- [ ] **Step 7: Re-export types**

In `packages/contracts/src/index.ts`, add to the admin type-export block:

```ts
	AdminApproveChatbotOcrUploadInput,
	AdminChatbotOcrExtractInput,
	ChatbotOcrUpload,
```

- [ ] **Step 8: Typecheck, lint, format**

Run: `cd apps/backend && npx tsc --noEmit && npx eslint src/modules/v1/chatbot --max-warnings=0` and `cd packages/contracts && npx tsc --noEmit && npx eslint src/modules/v1/admin src/index.ts --max-warnings=0 && npx prettier --check src/modules/v1/admin/admin.schema.ts src/modules/v1/admin/admin.contract.ts src/index.ts`
Expected: no errors (fix formatting with `--write` if flagged).

- [ ] **Step 9: Commit**

```bash
git add apps/backend/src/modules/v1/chatbot/openai.client.ts apps/backend/src/modules/v1/chatbot/openai.client.spec.ts packages/contracts/src/modules/v1/admin/admin.schema.ts packages/contracts/src/modules/v1/admin/admin.contract.ts packages/contracts/src/index.ts
git commit -m "feat: OCR vision extraction + admin OCR contract routes"
```

---

### Task 11: OCR — `AdminService`/`AdminController` wiring

**Files:**
- Modify: `apps/backend/src/modules/v1/admin/admin.service.ts`
- Modify: `apps/backend/src/modules/v1/admin/admin.controller.ts`

**Interfaces:**
- Consumes: `ChatbotOpenAiClient.extractTextFromImage()` (Task 10), `chatbotOcrUploads` table (Task 1).
- Produces: `AdminService.extractChatbotOcrText`, `.listPendingChatbotOcrUploads`, `.approveChatbotOcrUpload`, `.discardChatbotOcrUpload` — consumed by Task 12 (frontend).

- [ ] **Step 1: Add the OpenAI client dependency**

In `apps/backend/src/modules/v1/admin/admin.service.ts`, add the import:

```ts
import { ChatbotOpenAiClient } from "@/modules/v1/chatbot/openai.client"
```

Add `chatbotOcrUploads` to the `@repo/db/schema` import block. Add `private readonly chatbotOpenai: ChatbotOpenAiClient` to the constructor (alongside `chatbotKnowledgeIndex` from Task 7).

Add to the `@repo/contracts` import: `type AdminApproveChatbotOcrUploadInput`, `type AdminChatbotOcrExtractInput`, `type ChatbotOcrUpload`.

- [ ] **Step 2: Add the methods**

```ts
private toChatbotOcrUpload(row: typeof chatbotOcrUploads.$inferSelect): ChatbotOcrUpload {
	return {
		id: row.id,
		extractedText: row.extractedText,
		status: row.status,
		createdAt: row.createdAt.toISOString(),
	}
}

async extractChatbotOcrText(input: AdminChatbotOcrExtractInput): Promise<ChatbotOcrUpload> {
	const extractedText = await this.chatbotOpenai.extractTextFromImage(input.imageBase64, input.mimeType)
	const [row] = await db
		.insert(chatbotOcrUploads)
		.values({
			imageData: input.imageBase64,
			mimeType: input.mimeType,
			extractedText,
			status: "pending",
		})
		.returning()
	return this.toChatbotOcrUpload(row!)
}

async listPendingChatbotOcrUploads(): Promise<ChatbotOcrUpload[]> {
	const rows = await db
		.select()
		.from(chatbotOcrUploads)
		.where(eq(chatbotOcrUploads.status, "pending"))
		.orderBy(desc(chatbotOcrUploads.createdAt))
	return rows.map(row => this.toChatbotOcrUpload(row))
}

async approveChatbotOcrUpload(input: AdminApproveChatbotOcrUploadInput, actorUserId: string) {
	const [upload] = await db
		.select()
		.from(chatbotOcrUploads)
		.where(eq(chatbotOcrUploads.id, input.id))
		.limit(1)
	if (!upload) {
		throw new NotFoundException(`OCR upload ${input.id} not found`)
	}
	if (upload.status !== "pending") {
		throw new BadRequestException(`OCR upload ${input.id} is already ${upload.status}`)
	}

	const [knowledgeItem] = await db
		.insert(chatbotKnowledgeItems)
		.values({
			section: input.section,
			kind: input.kind,
			heading: input.heading,
			question: input.question,
			answerText: input.editedText,
			source: "ocr",
			createdBy: actorUserId,
			updatedBy: actorUserId,
		})
		.returning()

	await db
		.update(chatbotOcrUploads)
		.set({ status: "approved", reviewedBy: actorUserId, knowledgeItemId: knowledgeItem!.id })
		.where(eq(chatbotOcrUploads.id, input.id))

	await this.chatbotKnowledgeIndex.reembedItem(knowledgeItem!.id)
	return this.toChatbotKnowledgeItem(knowledgeItem!)
}

async discardChatbotOcrUpload(id: number, actorUserId: string): Promise<void> {
	const [upload] = await db.select({ id: chatbotOcrUploads.id }).from(chatbotOcrUploads).where(eq(chatbotOcrUploads.id, id)).limit(1)
	if (!upload) {
		throw new NotFoundException(`OCR upload ${id} not found`)
	}
	await db
		.update(chatbotOcrUploads)
		.set({ status: "discarded", reviewedBy: actorUserId })
		.where(eq(chatbotOcrUploads.id, id))
}
```

(`BadRequestException` is already imported in `admin.service.ts` — confirmed from the top-of-file import list read earlier.)

- [ ] **Step 3: Wire the controller**

In `apps/backend/src/modules/v1/admin/admin.controller.ts`, add after the conversation handlers from Task 7:

```ts
@Implement(v1.admin.extractChatbotOcrText)
async extractChatbotOcrText() {
	return implement(v1.admin.extractChatbotOcrText).handler(async ({ input }) => {
		return this.service.extractChatbotOcrText(input)
	})
}

@Implement(v1.admin.listPendingChatbotOcrUploads)
async listPendingChatbotOcrUploads() {
	return implement(v1.admin.listPendingChatbotOcrUploads).handler(async () => {
		return this.service.listPendingChatbotOcrUploads()
	})
}

@Implement(v1.admin.approveChatbotOcrUpload)
async approveChatbotOcrUpload(@Session() session: UserSession) {
	return implement(v1.admin.approveChatbotOcrUpload).handler(async ({ input }) => {
		const actorId = session.user?.id
		if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		return this.service.approveChatbotOcrUpload(input, actorId)
	})
}

@Implement(v1.admin.discardChatbotOcrUpload)
async discardChatbotOcrUpload(@Session() session: UserSession) {
	return implement(v1.admin.discardChatbotOcrUpload).handler(async ({ input }) => {
		const actorId = session.user?.id
		if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
		await this.service.discardChatbotOcrUpload(input.id, actorId)
		return { ok: true as const }
	})
}
```

- [ ] **Step 4: Typecheck and lint**

Run: `cd apps/backend && npx tsc --noEmit && npx eslint src/modules/v1/admin --max-warnings=0`
Expected: no errors.

- [ ] **Step 5: Manual verification**

With `pnpm dev` running and `CHATBOT_OPENAI_API_KEY` set:

```bash
node -e "console.log(require('fs').readFileSync('some-test-image.png').toString('base64'))" > /tmp/b64.txt
```

Then POST that base64 string to `/api/v1/admin/chatbot/ocr/extract` with an admin session cookie (via curl or the browser once Task 12 exists) and confirm a `chatbot_ocr_uploads` row appears with non-null `extracted_text`.

- [ ] **Step 6: Commit**

```bash
git add apps/backend/src/modules/v1/admin/admin.service.ts apps/backend/src/modules/v1/admin/admin.controller.ts
git commit -m "feat: admin OCR extract/approve/discard endpoints"
```

---

### Task 12: Admin frontend — OCR review page + nav registration

**Files:**
- Modify: `apps/web/features/admin/api/admin.hooks.ts`
- Create: `apps/web/features/admin/components/admin-chatbot-knowledge-review-content.tsx`
- Create: `apps/web/app/(admin)/admin/chatbot/knowledge-review/page.tsx`
- Create: `apps/web/app/(admin)/admin/chatbot/page.tsx` (overview — links to the three sub-pages)
- Create: `apps/web/features/admin/components/admin-chatbot-overview-content.tsx`
- Modify: `apps/web/features/navigation/nav-config.ts`
- Modify: `apps/web/features/navigation/components/admin-sidebar-shell.tsx`

**Interfaces:**
- Consumes: `admin.extractChatbotOcrText`, `.listPendingChatbotOcrUploads`, `.approveChatbotOcrUpload`, `.discardChatbotOcrUpload` (Task 10/11).

- [ ] **Step 1: Add hooks**

In `apps/web/features/admin/api/admin.hooks.ts`, add to the `@repo/contracts` import:

```ts
AdminApproveChatbotOcrUploadInput,
AdminChatbotOcrExtractInput,
ChatbotOcrUpload,
```

```ts
export function useChatbotOcrPendingQuery() {
	return useQuery<ChatbotOcrUpload[]>({
		...api.admin.listPendingChatbotOcrUploads.queryOptions({ staleTime: 15 * 1000 }),
	})
}

export function useExtractChatbotOcrTextMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminChatbotOcrExtractInput) =>
			(orpcClient as { admin: { extractChatbotOcrText: (input: AdminChatbotOcrExtractInput) => Promise<ChatbotOcrUpload> } })
				.admin.extractChatbotOcrText(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listPendingChatbotOcrUploads.key() })
		},
	})
}

export function useApproveChatbotOcrUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AdminApproveChatbotOcrUploadInput) =>
			(
				orpcClient as {
					admin: { approveChatbotOcrUpload: (input: AdminApproveChatbotOcrUploadInput) => Promise<unknown> }
				}
			).admin.approveChatbotOcrUpload(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listPendingChatbotOcrUploads.key() })
			await queryClient.invalidateQueries({ queryKey: api.admin.listChatbotKnowledge.key() })
		},
	})
}

export function useDiscardChatbotOcrUploadMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: number }) =>
			(orpcClient as { admin: { discardChatbotOcrUpload: (input: { id: number }) => Promise<{ ok: true }> } })
				.admin.discardChatbotOcrUpload(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.admin.listPendingChatbotOcrUploads.key() })
		},
	})
}
```

- [ ] **Step 2: Build the review content**

Create `apps/web/features/admin/components/admin-chatbot-knowledge-review-content.tsx`:

```tsx
"use client"

import * as React from "react"

import type { ChatbotOcrUpload } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Textarea } from "@/core/components/ui/textarea"
import {
	useApproveChatbotOcrUploadMutation,
	useChatbotOcrPendingQuery,
	useDiscardChatbotOcrUploadMutation,
	useExtractChatbotOcrTextMutation,
} from "@/features/admin/api/admin.hooks"

const SECTIONS = [
	"how-it-works", "features", "verify", "compliance", "faqs", "contact", "enp-commission", "partners", "about",
] as const

function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
	return new Promise((resolve, reject) => {
		const reader = new FileReader()
		reader.onload = () => {
			const result = reader.result as string
			const base64 = result.split(",")[1] ?? ""
			resolve({ base64, mimeType: file.type })
		}
		reader.onerror = () => reject(reader.error)
		reader.readAsDataURL(file)
	})
}

function ReviewRow({ upload }: { upload: ChatbotOcrUpload }) {
	const [section, setSection] = React.useState<(typeof SECTIONS)[number]>("faqs")
	const [heading, setHeading] = React.useState("")
	const [text, setText] = React.useState(upload.extractedText ?? "")
	const approveMutation = useApproveChatbotOcrUploadMutation()
	const discardMutation = useDiscardChatbotOcrUploadMutation()

	return (
		<div className="space-y-3 rounded-lg border p-4">
			<div className="grid grid-cols-2 gap-3">
				<Select value={section} onValueChange={value => setSection(value as (typeof SECTIONS)[number])}>
					<SelectTrigger>
						<SelectValue>{section}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{SECTIONS.map(option => (
							<SelectItem key={option} value={option}>
								{option}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Input placeholder="Heading" value={heading} onChange={e => setHeading(e.target.value)} />
			</div>
			<Textarea value={text} onChange={e => setText(e.target.value)} rows={6} />
			<div className="flex justify-end gap-2">
				<Button
					type="button"
					variant="outline"
					disabled={discardMutation.isPending}
					onClick={() => discardMutation.mutate({ id: upload.id })}
				>
					Discard
				</Button>
				<Button
					type="button"
					disabled={approveMutation.isPending || !heading.trim() || !text.trim()}
					onClick={() =>
						approveMutation.mutate({
							id: upload.id,
							section,
							kind: "chunk",
							heading: heading.trim(),
							question: null,
							editedText: text.trim(),
						})
					}
				>
					Approve
				</Button>
			</div>
		</div>
	)
}

export function AdminChatbotKnowledgeReviewContent() {
	const pendingQuery = useChatbotOcrPendingQuery()
	const extractMutation = useExtractChatbotOcrTextMutation()
	const [error, setError] = React.useState<string>()

	async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
		const file = event.target.files?.[0]
		event.target.value = ""
		if (!file) return
		setError(undefined)
		try {
			const { base64, mimeType } = await fileToBase64(file)
			if (mimeType !== "image/png" && mimeType !== "image/jpeg" && mimeType !== "image/webp") {
				setError("Only PNG, JPEG, or WEBP images are supported.")
				return
			}
			await extractMutation.mutateAsync({ imageBase64: base64, mimeType })
		} catch (caught) {
			setError(caught instanceof Error ? caught.message : "Could not extract text from this image.")
		}
	}

	const uploads = pendingQuery.data ?? []

	return (
		<Card>
			<CardHeader className="gap-4">
				<div>
					<CardTitle>OCR knowledge intake</CardTitle>
					<p className="text-muted-foreground mt-1 text-sm">
						Upload a scanned document or photo — extracted text is queued here for review before it
						becomes a knowledge base item.
					</p>
				</div>
				<Input
					type="file"
					accept="image/png,image/jpeg,image/webp"
					onChange={handleFileSelect}
					disabled={extractMutation.isPending}
				/>
				{extractMutation.isPending ? (
					<p className="text-muted-foreground text-sm">Extracting text...</p>
				) : null}
				{error ? <p className="text-destructive text-sm">{error}</p> : null}
			</CardHeader>
			<CardContent className="space-y-4">
				{pendingQuery.isPending ? (
					<p className="text-muted-foreground text-sm">Loading...</p>
				) : uploads.length === 0 ? (
					<p className="text-muted-foreground text-sm">No uploads awaiting review.</p>
				) : (
					uploads.map(upload => <ReviewRow key={upload.id} upload={upload} />)
				)}
			</CardContent>
		</Card>
	)
}
```

- [ ] **Step 3: Add the OCR review page**

Create `apps/web/app/(admin)/admin/chatbot/knowledge-review/page.tsx`:

```tsx
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotKnowledgeReviewContent } from "@/features/admin/components/admin-chatbot-knowledge-review-content"

export const metadata: Metadata = {
	title: "Chatbot OCR Review",
}

export default function AdminChatbotKnowledgeReviewPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="OCR knowledge intake"
				description="Turn scanned documents into chatbot knowledge base items."
			/>
			<AdminChatbotKnowledgeReviewContent />
		</div>
	)
}
```

- [ ] **Step 4: Add the overview page**

Create `apps/web/features/admin/components/admin-chatbot-overview-content.tsx`:

```tsx
"use client"

import Link from "next/link"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"

const LINKS = [
	{ href: "/admin/chatbot/faqs", title: "Knowledge base", description: "Edit FAQ answers and retrieval content." },
	{ href: "/admin/chatbot/conversations", title: "Conversations", description: "Browse logged chat sessions." },
	{
		href: "/admin/chatbot/knowledge-review",
		title: "OCR intake",
		description: "Turn scanned documents into knowledge items.",
	},
] as const

export function AdminChatbotOverviewContent() {
	return (
		<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
			{LINKS.map(link => (
				<Link key={link.href} href={link.href}>
					<Card className="hover:border-primary/40 transition-colors">
						<CardHeader>
							<CardTitle className="text-base">{link.title}</CardTitle>
						</CardHeader>
						<CardContent>
							<p className="text-muted-foreground text-sm">{link.description}</p>
						</CardContent>
					</Card>
				</Link>
			))}
		</div>
	)
}
```

Create `apps/web/app/(admin)/admin/chatbot/page.tsx`:

```tsx
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminChatbotOverviewContent } from "@/features/admin/components/admin-chatbot-overview-content"

export const metadata: Metadata = {
	title: "Chatbot",
}

export default function AdminChatbotOverviewPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Chatbot" description="Manage the site chatbot's knowledge, conversations, and intake." />
			<AdminChatbotOverviewContent />
		</div>
	)
}
```

- [ ] **Step 5: Register nav entries**

In `apps/web/features/navigation/nav-config.ts`, in `adminNavItems`, add after the `"Support Tickets"` entry:

```ts
	{
		label: "Chatbot",
		shortLabel: "Chatbot",
		href: "/admin/chatbot" as Route,
	},
```

In `apps/web/features/navigation/components/admin-sidebar-shell.tsx`:

Add to `navIconByHref` (import `BubbleChatIcon` — or reuse an existing icon like `Message01FreeIcons` already imported — from `@hugeicons/core-free-icons`; use `Message01FreeIcons` to avoid a new import):

```ts
"/admin/chatbot": Message01FreeIcons,
```

Add `/admin/chatbot` to the `"Operations"` group's `hrefs` array in `adminNavGroups`:

```ts
	{
		label: "Operations",
		hrefs: [
			"/admin/messages",
			"/admin/commission-applications",
			"/admin/users",
			"/admin/tickets",
			"/admin/sales-leads",
			"/admin/chatbot",
			"/admin/content-filter",
			"/admin/settings",
		],
	},
```

- [ ] **Step 6: Typecheck, lint, format**

Run: `cd apps/web && npx tsc --noEmit && npx eslint features/admin features/navigation "app/(admin)/admin/chatbot" --max-warnings=0`
Expected: no errors. Then `npx prettier --write` all files touched in this task and re-check with `--check`.

- [ ] **Step 7: Manual verification**

With `pnpm dev` running, sign in as `admin@qlegal.local`, confirm "Chatbot" appears in the sidebar under Operations, click through to `/admin/chatbot`, then each of the three cards. On `/admin/chatbot/knowledge-review`, upload a test image (a screenshot of a short paragraph of text works), confirm extracted text appears, edit it, pick a section + heading, click Approve, confirm the item now shows up in `/admin/chatbot/faqs` with `source: ocr`.

- [ ] **Step 8: Commit**

```bash
git add apps/web/features/admin/api/admin.hooks.ts apps/web/features/admin/components/admin-chatbot-knowledge-review-content.tsx apps/web/features/admin/components/admin-chatbot-overview-content.tsx "apps/web/app/(admin)/admin/chatbot" apps/web/features/navigation/nav-config.ts apps/web/features/navigation/components/admin-sidebar-shell.tsx
git commit -m "feat: admin chatbot OCR review page + nav registration"
```

---

## Self-Review Notes

- **Spec coverage:** conversation logging (Task 5, 9), FAQ/knowledge CRUD (Task 6-8), knowledge base DB migration (Task 1-4), OCR intake (Task 10-12) — all four spec capabilities have tasks. Rate-limit tier changes and the `sessionId` plumbing were already implemented in a prior session, not repeated here.
- **Placeholder scan:** no "TBD"/"handle appropriately" — every step has real code or an exact command with expected output.
- **Type consistency:** `KnowledgeItem` (Task 3) replaces `KnowledgeChunk` (deleted in Task 4) consistently — `chatbot.service.ts`'s `context` line and `AdminService`'s `toChatbotKnowledgeItem` both use `answerText`, not `text`. `matchQuickAnswer`/`reembedItem`/`removeItem` signatures match between Task 3's definition and Task 7/11's call sites.
- **Known gap, intentionally deferred:** deleting a knowledge item that's still referenced by an approved `chatbot_ocr_uploads.knowledge_item_id` row leaves that FK null (the column has `onDelete: "set null"`) — acceptable, the OCR upload row still shows its original extracted text either way.
