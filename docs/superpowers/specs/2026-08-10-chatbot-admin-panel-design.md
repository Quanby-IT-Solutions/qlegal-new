# Chatbot Admin Panel Design

## Goal

Give admins a way to manage the site chatbot (`apps/backend/src/modules/v1/chatbot/`, `apps/web/features/home/chatbot/`) that is currently invisible and unmanaged once deployed: no one can see what visitors are asking, the FAQ/knowledge content can only be changed by editing and redeploying `knowledge.ts`/`faq-answers.ts`, and there's no way to feed scanned/printed source documents into the knowledge base without hand-transcribing them into those files.

## Scope

Four capabilities, all admin-only:

1. **Conversation history** — every chat session and its messages are persisted and browsable per session.
2. **Knowledge/FAQ CRUD** — the content currently hardcoded in `knowledge.ts` and `faq-answers.ts` moves into the database and becomes editable (add/edit/remove) from the admin panel.
3. **Knowledge base source migration** — `KNOWLEDGE_CHUNKS`, `FAQ_ENTRIES`, and all `*_QUICK_ANSWERS` arrays are seeded into a new DB table, which becomes the chatbot's live source of truth. The static files are deleted once confirmed.
4. **OCR intake** — admins upload a scanned document/image, the system extracts text via OCR, the admin reviews/edits the extraction, and approves it into a new knowledge item.

Non-goals: no change to the public widget's UI/UX, no change to the retrieval/quick-answer matching algorithm itself, no pgvector or external vector DB, no new auth system.

## Data Model

New Drizzle tables in `packages/db` (alongside the existing schema, migrated the same way as every other table in this repo):

- **`chatbot_knowledge_items`** — replaces `knowledge.ts` + `faq-answers.ts` as the source of truth.
  `id, section (enum: how-it-works | features | verify | compliance | faqs | contact | enp-commission | partners | about), kind ('chunk' | 'quick_answer'), heading, question, answer_text, source ('manual' | 'ocr'), created_by, updated_by, created_at, updated_at`.
- **`chatbot_conversations`** — one row per chat session.
  `id, session_id (uuid, client-generated), ip, started_at, last_message_at`.
- **`chatbot_messages`** — one row per turn.
  `id, conversation_id (FK -> chatbot_conversations), role ('user' | 'assistant'), content, section, matched_via ('quick_answer' | 'llm' | 'out_of_scope'), created_at`.
- **`chatbot_ocr_uploads`** — review queue for OCR intake.
  `id, file_key (existing file-storage adapter), extracted_text, status ('pending' | 'approved' | 'discarded'), reviewed_by, knowledge_item_id (FK -> chatbot_knowledge_items, nullable), created_at`.

Embeddings stay **in-memory**, not pgvector. The corpus is small (~150 items today), and this matches the existing `ChatbotKnowledgeIndexService` boot-time-embed pattern — no new infra dependency. On boot, the index loads from `chatbot_knowledge_items` instead of the static arrays. On any admin create/update/delete, the service re-embeds just that one item in place rather than rebuilding the whole index.

## Public Chatbot Changes

Minimal changes to the existing, working module:

- `ChatSiteBotInputSchema` (`packages/contracts/src/modules/v1/chatbot/chatbot.schema.ts`) gains a required `sessionId: z.string().uuid()`.
- Frontend (`chatbot-widget.tsx`) generates one UUID the first time the widget opens, persists it in `localStorage`, and sends it with every message. `resetChat()` does not rotate it — a reset clears the visible transcript but stays the same conversation for logging purposes (matches user-visible behavior: it's still the same visitor/session).
- `ChatbotService.chat()` additionally upserts a `chatbot_conversations` row by `session_id` and inserts a `chatbot_messages` row for the user turn and one for the assistant reply, tagging `matched_via` (`quick_answer` when `matchFaq()` hits, `llm` when it falls through to retrieval + OpenAI, `out_of_scope` when the guardrail refuses). This lets the admin overview show FAQ-shortcut hit-rate vs LLM hit-rate.
- Logging is fire-and-forget: a DB write failure never blocks or fails the chat response.
- Knowledge retrieval and `matchFaq()` now read from the DB-backed in-memory index instead of the static `KNOWLEDGE_CHUNKS`/`QUICK_ANSWER_POOL` arrays. The matching/scoring logic itself is unchanged.

## Admin Backend

This repo's convention (confirmed against the existing `AdminModule`/`AdminController`/`AdminService`/`admin.contract.ts`) is **one** admin module owning every admin sub-resource under a single `v1.admin.*` namespace, querying tables directly via drizzle rather than spinning up a parallel per-feature admin module. This design follows that convention rather than introducing a standalone `chatbot-admin` module.

- **`admin.contract.ts`** gains: `admin.chatbotConversations.list` / `.get`, `admin.chatbotKnowledge.list` / `.create` / `.update` / `.delete`, `admin.chatbotOcr.upload` / `.listPending` / `.approve` / `.discard`.
- **`AdminController`** gains the matching handlers, guarded the same way as the rest of the controller (`@UseGuards(QlegalSessionGuard, RoleGuard)` at the class level, `@Roles("admin", "super_admin")` by default; mutating routes can be tightened to `@Roles("super_admin")` if desired, matching how ticket/sales-lead status mutations are already gated).
- **`AdminService`** gains the query/mutation methods, querying `chatbot_conversations`, `chatbot_messages`, `chatbot_knowledge_items`, `chatbot_ocr_uploads` directly via drizzle — same style as its existing `listTickets`/`listSalesLeads` methods.
- **OCR extraction** uses OpenAI vision (`gpt-4o-mini`, via a new method on the existing `ChatbotOpenAiClient`) rather than a dedicated OCR vendor — reuses the API key and client already wired up for the chatbot, no new credential to provision.
- **`AdminModule`** imports `ChatbotModule` (for `ChatbotKnowledgeIndexService`'s single-item re-embed method and `ChatbotOpenAiClient`'s new vision-extraction method), the same way it already imports `PaymentsModule`/`WalletModule` for methods it needs from those services.

## Admin Frontend

Matches the existing per-resource admin page/component convention:

- Pages: `apps/web/app/(admin)/admin/chatbot/page.tsx` (overview), `.../chatbot/conversations/page.tsx` + `.../conversations/[id]/page.tsx` (list + transcript detail), `.../chatbot/faqs/page.tsx` (knowledge CRUD table), `.../chatbot/knowledge-review/page.tsx` (OCR upload + review queue).
- Components: `features/admin/components/admin-chatbot-overview-content.tsx`, `admin-chatbot-conversations-content.tsx`, `admin-chatbot-conversation-detail-content.tsx`, `admin-chatbot-faqs-content.tsx`, `admin-chatbot-knowledge-review-content.tsx` — named and structured like the existing `admin-tickets-content.tsx` / `admin-ticket-detail-content.tsx` pair.
- Hooks: added to the existing `features/admin/api/admin.hooks.ts` (no new hooks file), following the existing `useAdminXQuery`/`useXMutation` naming.
- Overview page: conversation count, FAQ-shortcut hit-rate vs LLM hit-rate, recent conversations.
- Conversations list: paginated, filterable by date range and section; detail view renders the transcript read-only (reuses `ChatMessageContent` rendering logic from the public widget where practical).
- FAQ/knowledge table: filterable by section and kind (`chunk` vs `quick_answer`), inline edit, delete, "add new" form. Saving triggers the single-item re-embed on the backend.
- Knowledge review: upload dropzone → shows OCR-extracted text in an editable textarea → admin assigns section/kind → Approve (creates the knowledge item, marks the upload approved, triggers re-embed) or Discard.

## Migration

A one-off script in `packages/db/scripts/` reads the current `KNOWLEDGE_CHUNKS`, `FAQ_ENTRIES`, and all `*_QUICK_ANSWERS` arrays from `apps/backend/src/modules/v1/chatbot/{knowledge.ts,faq-answers.ts}` and inserts them as `chatbot_knowledge_items` rows (`source: 'manual'`). Once verified against the running app, `knowledge.ts` and `faq-answers.ts` are deleted and the chatbot module reads exclusively from the DB.

## Testing

- Migration script: dry-run against a disposable DB (existing `assert-disposable-database.ts` pattern), verify row count matches source array lengths.
- Backend: unit tests for the new `AdminService` methods (list/create/update/delete/approve/discard) and for `ChatbotService`'s conversation/message logging.
- Manual: run the full stack, have a conversation with the public widget, confirm it shows up in `/admin/chatbot/conversations`; edit an FAQ answer in `/admin/chatbot/faqs` and confirm the public widget's answer changes on the next question; upload a scanned image in `/admin/chatbot/knowledge-review`, approve it, confirm it's retrievable by the public widget.
