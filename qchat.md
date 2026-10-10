# NotarioPH Mobile — QChat implementation tickets

**Scope:** bringing QChat — the direct-messaging product web serves at `/messages` — to the mobile app. Covers the conversation list, the thread, starting a conversation, attachments, live updates, read state, content filtering, and where QChat lives in mobile navigation.

**Branch audited:** `mt/notario-mobile-merged-schema` @ `a92779cea` · **Date:** 2026-10-10
**Baseline test state:** `flutter test test/features/help` → **103 tests, all passing**. Full suite: **3608 passing**, one unrelated pre-existing failure (`wn242_tablet_width_test` — "no screen escapes the column cap", an allowlist drift in `enp/` and `session/` widgets). Nothing below is a regression against the existing suite; every ticket is a gap the suite does not assert.

**The headline, because it changes how you read the rest:** QChat is **not** missing from mobile. The backend is complete, and mobile already ships a working subset — a conversation list, a thread, sending, and read-marking — filed under `features/help` as *support* messaging. What is missing is everything that makes it QChat rather than a help desk: you cannot start a conversation with anyone except a support contact, the thread does not update while you are looking at it, and a message cannot carry a file.

---

## 0. How to use this document

1. Tickets are ordered into waves (§4). Do not start a wave while an earlier wave's blocking ticket is open.
2. Each ticket states **Evidence** (`file:line`), **Why it matters**, **Change**, **Acceptance criteria**, and **Tests**. Acceptance criteria are the definition of done — a ticket without a new or changed test is not done.
3. Tickets marked **DECISION** need a product answer before code. State the question, stop, do not assume.
4. ARB edits (`lib/core/l10n/arb/app_en.arb`) must be a **JSON round-trip** (load → mutate → dump), never a regex or `sed` — a regex deletion corrupts the file far from the edit. Regenerate with `pnpm --filter @repo/mobile l10n:pseudo`, which also rebuilds `app_en_XA.arb`; `pnpm --filter @repo/mobile gate:l10n` enforces parity.
5. Any new screen added to `RouteRegistry` needs a frame in the design pack (`test/design/support/notario_*_screens.dart`), whose filenames are **position-numbered** — append, do not insert. `notario_reference_screen_pack_test` fails otherwise.
6. A screen that owns a `TextField` must wrap it in `Material(type: MaterialType.transparency, …)`: the design gates pump screens with no `Scaffold`, and `TextField` asserts on a missing `Material` ancestor.
7. Mobile transcribes the contract by hand — there is no generated client. Field names below are copied from `packages/contracts/src/modules/v1/messages/messages.schema.ts`; copy them exactly, and re-read that file rather than this document if the two ever disagree.

---

## 1. What exists today — the map

### Backend — complete, and none of it is in doubt

| Route | Input | Output | Mobile uses it |
|---|---|---|---|
| `GET /messages/conversations` | — | `Conversation[]` | **yes** |
| `GET /messages/conversations/{id}` | `limit` (1–100, default 50), `before` (message-id cursor) | `{ items, hasMore, nextCursor }` | yes, **without paging** |
| `POST /messages` | `{ conversationId, content ≤4000, type, fileUrl?, ticketId? }` | `Message` | yes, **text only** |
| `POST /messages/conversations/{id}/read` | — | — | **yes** |
| `GET /messages/peers/support` | — | `DmPeer[]` | **yes** |
| `POST /messages/conversations/open` | `{ peerUserId }` | `Conversation` | **yes** |
| `POST /messages/peers/search` | `{ query ≤80 }` | `DmPeer[]` | **no** |
| `POST /messages/peers/resolve` | `{ email }` | `DmPeer` | **no** |
| `POST /messages/peers/profile` | `{ peerUserId }` | `DmPeerProfile` | **no** |
| `GET /messages/filter-terms` | — | `PublicMessageFilterTerm[]` | **no** |
| `POST /files/dm-attachment` | multipart `file` | `{ fileObjectId }` | **no** |

Realtime (`messages.service.ts:331,333,1083,1085,1090,1149,1155`):

| Event | Emitted to | Carries |
|---|---|---|
| `dm:message` | the conversation room | the whole `Message` |
| `dm:conversation-updated` | each participant's user room | conversation id + preview |
| `dm:read` | the conversation room and the peer | who read, and when |

Content filtering is **server-side and final**: `messages.service.ts:1015-1031` refuses a send with `MESSAGE_BLOCKED_ERROR_CODE` and the list of blocked terms, or masks the text. `GET /messages/filter-terms` exists so a client can show the same verdict *before* the user presses send.

### Web — the reference implementation

| File | Role |
|---|---|
| `apps/web/features/messages/components/messages-view.tsx`, `messages-content.tsx` | The page; subscribes to `dm:message`, `dm:conversation-updated`, `dm:read` (`messages-content.tsx:70-77`) |
| `.../messages-sidebar.tsx` | Conversation list, titled "QChat" |
| `.../messages-chat-area.tsx` | The thread and composer |
| `.../messages-new-chat-dialog.tsx` | Start a conversation: search peers, resolve by email |
| `.../dm-message-attachment.tsx`, `lib/upload-dm-attachment.ts` | Attachments — 10 MB cap (`DM_ATTACHMENT_MAX_BYTES`), mime allowlist, image vs file rendering |
| `.../messages-details-panel.tsx` | Peer profile, shared documents, prefilled-form generation |
| `.../support-peer-tag.tsx` | "Tech issues" / "Legal / notarial" labels |
| `.../dm-peer-chat-sheet.tsx` | QChat as a sheet, opened from elsewhere in the product |
| `features/messages/context/messages-context.tsx:110-117` | Client-side filter preview from `/messages/filter-terms` |
| `features/navigation/nav-config.ts:36,50,62` | **QChat is a top-level navigation item** for every signed-in role |

### Mobile — what is already built

| File | Role |
|---|---|
| `apps/mobile/lib/features/help/data/support_messages.dart` | The client: `peers()`, `open()`, `messages()`, `send()`, `markRead()`, `conversations()`, `unread()` — 585 lines, real HTTP, no stubs |
| `.../help/presentation/screens/messages_route.dart` | Conversation list wiring, deep-link by `?conversation=<id>` (`WN-260`), quiet background refresh |
| `.../help/presentation/screens/messages_screen.dart` | The list UI |
| `.../help/presentation/screens/support_chat_screen.dart` | The thread UI and composer — follows the end of the thread, keeps the reader's position when they scroll back (`SF-31`) |
| `.../notifications/data/message_alerts.dart` | Socket.IO: `dm:conversation-updated` → a local banner for a new message. One authenticated connection already open, carrying session and document events alongside it |
| `lib/core/navigation/route_registry.dart:457-464` | `/messages`, `RouteGate.session`, `helpTopic: 'help'`, full-screen, **no `NavDestination`** |

Domain already modelled: `unreadCount`, `lastMessagePreview`, `participantIds`/`participantNames` with web's exact `getPeerName` fallback (`WN-259`), `supportTag`, `existingConversationId`, system-vs-person message types.

### Verified working — do not "fix" these

- The conversation list, the thread, sending text, and read-marking all work against the real API.
- `getPeerName` matches web's fallback exactly, including the index-0 case.
- A new DM raises a notification banner while the app is backgrounded, with lock-screen redaction (`message_alerts.dart`).
- The deep link `/messages?conversation=<id>` opens that thread; the ENP appointments screen and the session lobby both use it (`enp_appointments_screen.dart:268`, `session_lobby_route.dart:1081`).
- `unreadCount` is read from the server, not counted locally.
- `supportTag` is passed through verbatim rather than re-worded — two vocabularies for one team is how a user picks the wrong one.

---

## 2. Findings → tickets

| ID | Finding | Severity | Area |
|---|---|---|---|
| **QC-1** | A mobile user can only message **support**. `peers/search` and `peers/resolve` have no caller, so a client cannot start a QChat with their own notary | **Blocker** | Reach |
| **QC-2** | An open thread never updates. No `dm:message` or `dm:read` subscription exists; `dm:message` is declared as a constant and used nowhere | **High** | Realtime |
| **QC-3** | A message cannot carry a file. `send()` hard-codes `type: 'text'`; `fileUrl` and `POST /files/dm-attachment` are unused; `DirectMessage` has no `fileUrl` field | **High** | Attachments |
| **QC-4** | The thread loads one page and can never load another. `messages()` sends no `limit`/`before` and ignores `hasMore`/`nextCursor` | **Medium** | Thread |
| **QC-5** | A blocked message fails as a generic error, and there is no warning before sending | **Medium** | Filtering |
| **QC-6** | The peer's read state is never shown, though the server emits `dm:read` and every message carries `isRead` | **Medium** | Thread |
| **QC-7** | No peer profile. `participantVerified` and `peers/profile` are unused, so the thread cannot say whether the person claiming to be a notary is verified | **Medium** | Trust |
| **QC-8** | A support message's linked ticket (`ticketId`, `ticketCode`) is dropped on the floor | **Low** | Support |
| **QC-9** | QChat has no home in mobile navigation — no `NavDestination`, filed under `helpTopic: 'help'`, reachable only from Help, an ENP appointment, or a session lobby | **Medium** | Navigation |
| **QC-10** | A send that fails is lost: no queue, no retry, no offline behaviour — unlike document uploads, which have all three | **Medium** | Reliability |
| **QC-11** | There is no QChat test directory at all; `test/features/help` covers Help, not messaging | **High** | Test debt |

---

## 3. Decisions needed before code

- **D-1 (blocks QC-1): who may a mobile client search for?** `POST /messages/peers/search` takes a free-text query and the server decides the result set. Before putting a people-search box in a consumer app, confirm what that endpoint returns for an ordinary client — every user in the platform, or only people they have a relationship with. If it is the former, QC-1 should ship as "message a notary you have worked with" sourced from the user's own appointments, not as an open directory search. **Do not ship an open people-search on a product holding notarial records without this answer.**
- **D-2 (blocks QC-3): which attachments, from where?** Web allows a 10 MB file against a mime allowlist. Mobile has a camera and a gallery, and `DocumentIntake` already owns picking, constraint-checking and uploading for documents. Decide whether QChat attachments reuse that pipeline (and inherit its refusals) or get their own, and whether the camera is offered at all.
- **D-3 (shapes QC-7): how much profile?** Web's details panel shows profile, shared documents and prefilled-form generation. The latter two are secretary/accounting workflows with no mobile counterpart. Confirm mobile needs only the identity half: name, role, verified, support tag.
- **D-4 (shapes QC-9): where does QChat live?** Mobile's bottom bar is four binding destinations (Home, Documents, Notifications, Help) per Annex A-2. QChat is a top-level item on web. Either it replaces something, it becomes a fifth destination (a change to a binding spec), or it stays a push from Help and Home. This is a product decision, not an engineering one.

---

## 4. Waves

**Wave 1 — the conversation you cannot have.** QC-1, QC-2. After this wave a client can start a QChat with a real person and watch it update.
**Wave 2 — the message you cannot send.** QC-3, QC-4, QC-5. Depends on Wave 1 landing: all three touch the thread's composer and list.
**Wave 3 — what the thread does not say.** QC-6, QC-7, QC-8.
**Wave 4 — reaching it, and keeping it.** QC-9, QC-10.
**Throughout — QC-11.** Every ticket in every wave adds to `test/features/messages/`; QC-11 is the directory and the harness, and it is done when the last ticket is.

---

## 5. Tickets

### QC-1 — A client can start a QChat with a real person, not only with support

**Severity:** Blocker · **Wave:** 1 · **DECISION: D-1 must be answered first**

**Evidence**
- `apps/mobile/lib/features/help/data/support_messages.dart:205` — `peersEndpoint` is `/messages/peers/support` and nothing else.
- `SupportMessages` (`:174-192`) has no `search` or `resolveByEmail`.
- `packages/contracts/src/modules/v1/messages/messages.contract.ts` publishes `searchPeers` (`{ query }` ≤80 chars) and `resolvePeerByEmail` (`{ email }`), both returning `DmPeer` with `existingConversationId`.
- Web starts every non-support conversation through `messages-new-chat-dialog.tsx`.

**Why it matters**
The one conversation a notarisation client actually needs is with the notary handling their document, and mobile cannot start it. The pieces are all present — `POST /messages/conversations/open` takes a `peerUserId` and mobile already calls it — so the gap is the step before: finding the person. Today the app can only open a thread with someone the support-peers endpoint happens to name.

**Change**
1. Add `searchPeers(String query)` and `resolvePeerByEmail(String email)` to `SupportMessages`, returning a `DmPeer` model (`id`, `name`, `email`, `isVerified`, `existingConversationId`, `supportTag`).
2. Rename the seam. `SupportMessages`/`SupportPeer`/`SupportConversation` are now wrong about their own scope; this is QChat, and the support contacts are one source of peers within it. Keep the file in one move so later tickets are not merging a rename.
3. A "New message" entry on the conversation list opening a peer picker: support contacts first (they need no search), then a search field, then resolve-by-email as the exact-match path.
4. Choosing a peer with an `existingConversationId` opens **that** conversation; choosing one without calls `conversations/open` and opens the result.

**Acceptance criteria**
- From the conversation list a user can reach a peer picker, find a person, and land in a thread with them.
- A peer already in conversation opens the existing thread — never a second one.
- Search is debounced and never sends a query shorter than 1 or longer than 80 characters (the schema's own bounds).
- An empty result says so in words; a failed search says it failed, and the two are not the same sentence.
- Whatever D-1 decides is implemented as decided and written into the file's doc comment, including what was *not* done and why.

**Tests** — `test/features/messages/qc1_peer_picker_test.dart`
- `searchPeers` sends `{query}` to `/messages/peers/search` and maps `DmPeer` including `existingConversationId`.
- A peer with an existing conversation opens it without calling `conversations/open`.
- A peer without one calls `conversations/open` with `{peerUserId}` exactly.
- Query bounds are enforced client-side (no request below 1 or above 80 characters).
- Empty-result and failed-search states are distinguishable in the widget tree.

---

### QC-2 — The thread updates while the user is looking at it

**Severity:** High · **Wave:** 1

**Evidence**
- `apps/mobile/lib/features/session/data/socket_session_events.dart:45` declares `static const String directMessage = 'dm:message'` — **and nothing references it**.
- `message_alerts.dart:161` subscribes to `dm:conversation-updated`, and `:164` to the session and document record events — but to **no** `dm:message`. Its consumer raises a banner and invalidates the notification centre (`notification_centre_route.dart:177`).
- `messages_route.dart:73,92-116` refreshes the **list** quietly; the thread has no stream, no timer, and no listener.
- Web subscribes to all three events (`messages-content.tsx:70-77`).

**Why it matters**
Two people on a call, one on web and one on the phone: the web user sends a message and the phone shows nothing until its owner backs out of the thread and opens it again. A chat that does not update is not a chat — and the app already holds an authenticated socket for exactly these events, so this is wiring, not new infrastructure.

**Change**
1. A `DmEvents` seam over the existing Socket.IO connection exposing `dm:message` and `dm:read` as streams, alongside the `dm:conversation-updated` the alerts already consume. One connection, not a second.
2. The thread subscribes while mounted: a `dm:message` for the open conversation appends, one for another conversation is ignored by the thread and left to the list.
3. The list refreshes its row for any `dm:conversation-updated` without re-sorting under the reader's finger.
4. An appended message must not fight the thread's follow-the-end behaviour: append, then scroll only if the reader was already at the end (`support_chat_screen.dart:55-99` already owns this rule — reuse it, do not re-derive it).

**Acceptance criteria**
- A `dm:message` for the open conversation appears without any user action, in order, exactly once.
- A `dm:message` for a different conversation never appears in the open thread.
- A reader scrolled back into history is not yanked to the end by an arriving message.
- A message that the socket delivers *and* a refetch returns is rendered once, not twice (de-duplicate by message id).
- Unsubscribing happens on dispose; two visits do not double-deliver.

**Tests** — `test/features/messages/qc2_live_thread_test.dart`
- A fake event source emits `dm:message`; the open thread shows it with no refetch.
- The same message id delivered twice renders once.
- An event for another conversation does not enter the thread.
- A reader scrolled away from the end stays where they were; a reader at the end is carried along.
- Dispose unsubscribes (the fake records listener counts).

---

### QC-3 — A message can carry a file

**Severity:** High · **Wave:** 2 · **DECISION: D-2**

**Evidence**
- `support_messages.dart:268-288` — `send()` takes `(conversationId, body)` and posts `type: 'text'` hard-coded; there is no `fileUrl` parameter.
- `DirectMessage` (`:138-147`) models `content`, `senderId`, `sentAt`, `isRead`, `isSystem` — **no `fileUrl`**, so an attachment sent from web renders in mobile as whatever text came with it, or as a bare "Shared a file".
- Backend: `SendMessageSchema` accepts `fileUrl`, `messages.service.ts:1034` coerces `type` to `file` when one is present, and `files.controller.ts:298` is the upload route.
- Web: 10 MB cap and a mime allowlist in `lib/upload-dm-attachment.ts`.

**Why it matters**
A client asked for "a copy of the ID you mentioned" has no way to send it, and — worse and already happening — a file sent *from* web is invisible on the phone: the mobile model drops `fileUrl`, so the recipient sees a message with no attachment and no indication that one exists.

**Change**
1. `DirectMessage` gains `fileUrl` and the message `type`; the thread renders an image attachment inline and any other file as a named, tappable row.
2. `send()` gains an optional `fileUrl` and stops hard-coding the type: `file` when there is one, `text` when there is not — matching the server's own coercion.
3. An attach control on the composer: upload to `POST /files/dm-attachment`, then send the message carrying the returned URL. Enforce the 10 MB cap and the mime allowlist **before** uploading, with the same refusal wording the document picker already uses.
4. Progress while a file uploads, and a failed upload that does not silently drop the message the user typed with it.

**Acceptance criteria**
- An image attachment renders inline; a PDF renders as a named row that opens in the existing viewer.
- A file over 10 MB or outside the allowlist is refused before any bytes leave the device, naming the limit.
- A message sent with a file and no caption is still a message (the server stores "Shared a file" — do not send an empty body and let the server name it, show that text).
- An upload failure leaves the composer's text intact.
- An attachment sent from web appears correctly on mobile — this is the regression half of the ticket and must have its own test.

**Tests** — `test/features/messages/qc3_attachments_test.dart`
- `DirectMessage.fromJson` reads `fileUrl` and `type` (an image, a PDF, and a null).
- `send()` posts `type: 'file'` with a `fileUrl` and `type: 'text'` without one.
- Oversize and disallowed-mime files are refused with no request made.
- The thread renders an image inline and a non-image as a row.
- Composer text survives a failed upload.

---

### QC-4 — A long thread can be read to its beginning

**Severity:** Medium · **Wave:** 2

**Evidence**
- `support_messages.dart:247` — `messages(String conversationId)` sends no `limit` and no `before`, and reads only the items.
- `GetMessagesInputSchema`: `limit` 1–100 default **50**, `before` = a message-id cursor; the response carries `hasMore` and `nextCursor`.

**Why it matters**
Every conversation past fifty messages is silently truncated. Nothing in the app says so, so a user scrolling up hits the oldest message they are allowed to see and reasonably concludes that is where the conversation started — in a product where the conversation may be the record of what a notary was asked to do.

**Change**
1. Thread into `messages()` the `limit` and `before` the contract declares, and return `hasMore`/`nextCursor` alongside the items.
2. Load the next page when the reader reaches the top, preserving scroll position across the insert — the thread already owns a position-preserving scroll controller.
3. A spinner while an older page loads, and nothing at all once `hasMore` is false.

**Acceptance criteria**
- Opening a thread fetches one page; reaching the top fetches the next with `before` set to the oldest id held.
- Scroll position is preserved across a page insert — the message under the reader's eye does not move.
- A thread with `hasMore: false` shows no loader and makes no further requests at the top.
- A failed page load can be retried without losing what is already on screen.

**Tests** — `test/features/messages/qc4_thread_paging_test.dart`
- The first request carries no `before`; the second carries the oldest id.
- `hasMore: false` stops further requests.
- A failed page leaves existing messages on screen and offers a retry.

---

### QC-5 — A blocked message is explained, not merely refused

**Severity:** Medium · **Wave:** 2

**Evidence**
- `messages.service.ts:1015-1019` throws with `code: MESSAGE_BLOCKED_ERROR_CODE` and `blocked: [terms]`.
- Mobile's `send()` (`support_messages.dart:268-288`) maps every non-2xx through the generic failure mapper; nothing reads that code.
- `GET /messages/filter-terms` has no mobile caller; web previews the verdict as the user types (`messages-context.tsx:110-117`).

**Why it matters**
A user whose message is refused is told something generic went wrong, with no idea which word caused it, and will retry the same message. Web tells them before they press send. The asymmetry is worst for the people the filter is meant to protect, who are the least likely to guess what tripped it.

**Change**
1. Read `MESSAGE_BLOCKED` out of the error body and show the blocked terms in the composer's error slot, keeping the typed text.
2. Fetch `/messages/filter-terms` once per session, cache it, and run the same preview web runs so the warning appears before sending. If the fetch fails, fall back to server-side refusal — never block a send on a list we could not load.

**Acceptance criteria**
- A refused send names the term(s) and leaves the text in the composer.
- With terms loaded, a draft containing one is warned about before send, and the send control says why it is unavailable (SF-08).
- A failed terms fetch is invisible to the user and never prevents sending.

**Tests** — `test/features/messages/qc5_blocked_content_test.dart`
- A `MESSAGE_BLOCKED` response surfaces the terms and keeps the draft.
- A draft containing a loaded term disables send with a reason.
- A failed terms fetch leaves sending enabled.

---

### QC-6 — The thread shows when a message was read

**Severity:** Medium · **Wave:** 3

**Evidence** — `MessageSchema.isRead` is modelled (`support_messages.dart:143`) and never rendered; `dm:read` (`messages.service.ts:1149,1155`) has no mobile subscriber. Mobile sends `markRead` (`:291`) but shows nothing of the other direction.

**Why it matters** Mobile tells the other side when you have read their message but never tells you when yours was read. "Did they see it?" is the question a chat exists to answer.

**Change** Subscribe to `dm:read` through QC-2's seam; mark the reader's own sent messages read up to the timestamp the event carries; render one read marker on the last read outgoing message, not one per message.

**Acceptance criteria** A `dm:read` marks every outgoing message at or before its timestamp; exactly one marker is drawn, on the newest read outgoing message; incoming messages never carry one.

**Tests** — `test/features/messages/qc6_read_state_test.dart`: the event marks the right set; one marker renders; an unread thread renders none.

---

### QC-7 — The thread says who you are talking to

**Severity:** Medium · **Wave:** 3 · **DECISION: D-3**

**Evidence** — `ConversationSchema.participantVerified` is not in mobile's `SupportConversation` (`:46-65`); `POST /messages/peers/profile` returns name, role, image, verified, support tag, bio and join date, and has no mobile caller. Web shows this in `messages-details-panel.tsx`.

**Why it matters** A message claiming to come from a notary is a message a user may act on. Web shows a verified badge and a role; mobile shows a name, which is the one thing an impersonator can choose freely.

**Change** Add `participantVerified` to the conversation model and a verified marker beside the peer's name in the list and thread header; add `peerProfile(peerUserId)` and a profile sheet from the thread header showing name, role, verified state and support tag. Per D-3, shared documents and prefilled forms are **out of scope** unless product says otherwise.

**Acceptance criteria** A verified peer is marked in both list and thread, and the marker is not colour-alone (SF-07); an unverified peer is not marked rather than marked "unverified"; the profile sheet opens from the header and survives a failed fetch without an empty shell.

**Tests** — `test/features/messages/qc7_peer_identity_test.dart`: verified and unverified render differently in greyscale; the profile sheet maps every field; a failed profile fetch shows a stated error, not a blank sheet.

---

### QC-8 — A support message keeps its ticket

**Severity:** Low · **Wave:** 3

**Evidence** — `MessageSchema.ticketId`/`ticketCode` are dropped by mobile's `DirectMessage` (`:138-147`). Mobile already has ticket authorship elsewhere (`test/features/help/wn268_ticket_authorship_test.dart`).

**Why it matters** A support thread about ticket `QL-1234` loses the one reference that lets either side find it again.

**Change** Carry `ticketId`/`ticketCode` on `DirectMessage` and show the code on messages that have one, linked to the ticket where the app can open it.

**Acceptance criteria** A message with a ticket shows its code; a message without one shows nothing; the code is never fabricated from the conversation.

**Tests** — `test/features/messages/qc8_ticket_link_test.dart`.

---

### QC-9 — QChat has a home in navigation

**Severity:** Medium · **Wave:** 4 · **DECISION: D-4**

**Evidence** — `route_registry.dart:457-464`: `/messages` has `helpTopic: 'help'`, `isFullScreen: true` and **no `destination`**. Entry points today are Help, `enp_appointments_screen.dart:268` and `session_lobby_route.dart:1081`. Web lists QChat as a top-level item for every role (`nav-config.ts:36,50,62`).

**Why it matters** QChat is a destination on web and a side door on mobile. A user who has an unread message has no way to find it except by remembering which screen hides the link — which is also why this was reported as "not available on mobile" when the thread screen has existed all along.

**Change** Per D-4: either a fifth destination (and a change to the Annex A-2 binding bar, which needs the same product sign-off), or a persistent entry on Home with an unread badge. Whichever is chosen, the unread count comes from the server's `unreadCount`, which mobile already reads.

**Acceptance criteria** QChat is reachable in at most two taps from Home; an unread count is visible without opening it; the count matches the server's own, summed across conversations and never counted locally.

**Tests** — `test/features/messages/qc9_navigation_test.dart`, plus the design-pack frame the registry requires if a new screen is added.

---

### QC-10 — A message that fails to send is not lost

**Severity:** Medium · **Wave:** 4

**Evidence** — `send()` (`:268-288`) throws on failure and the thread surfaces an error; there is no queue, no retry, no offline hold. `UploadManager` already implements all three for documents, including the offline-pause rule (`NFR-OFF-02`).

**Why it matters** Mobile data drops mid-sentence. A document upload survives that; a message does not, and the user has no way to know whether the other side got it.

**Change** Hold a failed message in the thread marked as unsent, with one tap to retry; pause rather than fail when the connectivity monitor says offline, and send on reconnection — the same rule and the same monitor the upload queue uses.

**Acceptance criteria** A failed send stays visible, marked unsent, with its text intact; retry sends exactly one copy; an offline send waits and goes on reconnection; nothing is duplicated when a send succeeds after being marked failed.

**Tests** — `test/features/messages/qc10_send_reliability_test.dart`: failure marks and keeps; retry sends once; offline holds then sends; a late success does not double-post.

---

### QC-11 — QChat has a test directory

**Severity:** High · **Wave:** throughout

**Evidence** — `ls test/features/` has no `messages`. The existing 103 tests under `test/features/help` cover Help, not messaging: no conversation list, no thread, no send.

**Why it matters** Every ticket above is a change to code with no test coverage behind it, in the part of the app that carries what a client told their notary.

**Change** Create `test/features/messages/` with a shared harness: a fake `QChat` client, a fake event source for QC-2, and a pump helper matching the house pattern (`MaterialApp` + `AppTheme.light()` + `AppL10n.localizationsDelegates` + `AnalyticsScope`).

**Acceptance criteria** Every ticket in waves 1–4 lands its tests in this directory using the shared harness; no ticket ships with a `// TODO: test`.

---

## 6. Out of scope

- The web-only role inboxes — secretary, warehouse, accounting, sales, admin QChat shells. Mobile has no counterpart to those roles.
- The details panel's shared-documents list and prefilled-form generation (web's secretary/accounting workflow). Revisit only if D-3 says otherwise.
- Group conversations. The schema carries `participantIds` as an array, but every current producer makes two-party conversations; building for a third party nobody creates would be building for a guess.
- Typing indicators and presence. No server event exists; adding one is a backend ticket, not a mobile one.
- Message editing and deletion. Neither exists on web, and neither should be invented here first — in a product that may be asked what a client told their notary, "the record changed" is a decision for the people who own the record, not for a chat screen.
