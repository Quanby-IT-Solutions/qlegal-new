# F02 — Tabbed sidebar (Participants | Chat) + participants panel

## Problem

The commission hearing meeting sidebar is a single chat-only panel. The appointments room has a
**tabbed** right sidebar (Participants, Chat, Docs, Payment, Recordings). User wants the hearing to
have the participants layout + a tabbed sidebar like appointments.

Scope for hearings: **Participants** + **Chat** tabs only. Docs / Payment / Recordings are
intentionally excluded (summary hearing — no payment, signing, or notarization, per the existing
in-room note banner).

## Reference

`apps/web/features/appointments/components/appointment-meeting-content.tsx:735-852`
— shadcn `Tabs` / `TabsList` / `TabsTrigger` / `TabsContent` inside the right sidebar div.
Participants panel: `apps/web/features/appointments/components/meeting/session-participants-panel.tsx`
(generic — reads LiveKit `useParticipants()`, takes `selfDisplayName`).

## Files

- **Edit:** `apps/web/features/commission-hearing/components/commission-hearing-meeting-content.tsx`
- **Reuse (import):** `apps/web/features/appointments/components/meeting/session-participants-panel.tsx`
  — it is feature-agnostic (only uses LiveKit + display name), so import directly rather than
  duplicating. If a hearing-specific copy is preferred, create
  `apps/web/features/commission-hearing/components/commission-hearing-participants-panel.tsx`
  as a 1:1 copy. **Default: reuse the appointments one.**

## Implementation

In `commission-hearing-meeting-content.tsx`, replace the current right sidebar block
(lines ~216-223, the single `<CommissionHearingChatPanel>` wrapper) with a `Tabs` layout.

Add imports:

```tsx
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { SessionParticipantsPanel } from "@/features/appointments/components/meeting/session-participants-panel"
```

Add state near the other `useState`s:

```tsx
const [sidebarTab, setSidebarTab] = React.useState("participants")
```

Replace the sidebar `<div className="bg-background border-border ...">…</div>` contents with:

```tsx
<div className="bg-background border-border flex h-full min-h-0 w-full shrink-0 flex-col overflow-hidden border-t px-3 py-3 lg:w-[22rem] lg:border-t-0 lg:border-l xl:w-[23rem]">
	<Tabs
		value={sidebarTab}
		onValueChange={setSidebarTab}
		className="flex min-h-0 flex-1 flex-col gap-2"
	>
		<TabsList className="grid h-auto w-full shrink-0 grid-cols-2 gap-1 p-1">
			<TabsTrigger value="participants" className="text-xs">
				Participants
			</TabsTrigger>
			<TabsTrigger value="chat" className="text-xs">
				Chat
			</TabsTrigger>
		</TabsList>
		<TabsContent
			value="participants"
			className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
		>
			<div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain">
				<SessionParticipantsPanel selfDisplayName={payload.displayName} />
			</div>
		</TabsContent>
		<TabsContent
			value="chat"
			keepMounted
			className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden px-1 pt-0.5 pb-2"
		>
			<CommissionHearingChatPanel
				hearingRoomId={hearingRoomId}
				selfDisplayHint={payload.displayName}
				messages={(chatQ.data as CommissionHearingChatMessage[] | undefined) ?? []}
				isLoading={chatQ.isLoading}
			/>
		</TabsContent>
	</Tabs>
</div>
```

Notes:
- `keepMounted` on the Chat tab keeps the chat scroll/state alive when switching tabs (and keeps
  the socket-driven refetch effect mounted — important for F03).
- The video stage div (left) is unchanged; F01 already removed the in-stage recording banner from it.

## Acceptance criteria

- [ ] Right sidebar shows two tabs: **Participants** and **Chat**, defaulting to Participants.
- [ ] Participants tab lists everyone in the LiveKit room (self marked "You"), "Waiting for others
      to join…" when alone.
- [ ] Chat tab renders the existing hearing chat unchanged.
- [ ] Switching tabs does not reset chat draft/scroll (chat tab `keepMounted`).
- [ ] Layout matches appointments sidebar sizing (`lg:w-[22rem] xl:w-[23rem]`, scrollable panes).
- [ ] `pnpm lint && pnpm typecheck` clean.
