"use client"

import * as React from "react"
import { format, parseISO } from "date-fns"
import { toast } from "sonner"

import type { SessionChatMessage } from "@repo/contracts"

import { LinkifiedText } from "@/core/components/linkified-text"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { useFilterTerms } from "@/core/hooks/use-filter-terms"
import { scan } from "@/core/lib/content-filter/client-filter"

import { useSendSessionChatMutation } from "../../api/meeting.hooks"

export function SessionChatPanel({
	sessionRoomId,
	selfDisplayHint,
	messages,
	isLoading,
	active = true,
}: {
	sessionRoomId: string
	selfDisplayHint: string | undefined
	messages: SessionChatMessage[]
	isLoading: boolean
	/**
	 * Whether this chat is on screen. An inactive tab panel is `hidden` (display:none), so its
	 * scrollHeight is 0; scroll to the latest message again when it becomes visible.
	 */
	active?: boolean
}) {
	const send = useSendSessionChatMutation()
	const filterTermsQuery = useFilterTerms()
	const [draft, setDraft] = React.useState("")
	const messagesRef = React.useRef<HTMLDivElement>(null)
	const draftFilter = React.useMemo(() => {
		const terms = filterTermsQuery.data ?? []
		if (!draft || terms.length === 0) {
			return { blocked: [], masked: false, maskedText: draft }
		}
		return scan(draft, terms)
	}, [draft, filterTermsQuery.data])
	const hasBlock = draftFilter.blocked.length > 0

	React.useLayoutEffect(() => {
		if (!active) return
		const scroller = messagesRef.current
		if (!scroller) return
		scroller.scrollTop = scroller.scrollHeight
	}, [messages.length, active])

	function submit() {
		const body = draft.trim()
		if (!body || send.isPending) return
		if (hasBlock) return
		setDraft("")
		send.mutate(
			{ sessionRoomId, body },
			{
				onError: error => {
					setDraft(body)
					if (isMessageBlockedError(error)) {
						toast.error("This message can't be sent.")
						return
					}
					toast.error("Could not send message. Please try again.")
				},
			}
		)
	}

	return (
		<Card className="flex h-full min-h-[20rem] w-full flex-1 flex-col lg:min-h-0">
			<CardHeader className="shrink-0 pb-2">
				<CardTitle className="text-sm font-semibold">Meeting log</CardTitle>
				<CardDescription className="text-xs">
					Messages are saved with the session for your audit trail. Signing uses the instruments
					panel.
				</CardDescription>
			</CardHeader>
			<CardContent className="flex min-h-0 flex-1 flex-col gap-2">
				<div className="border-input bg-muted/30 flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border">
					<div
						ref={messagesRef}
						className="min-h-[12rem] flex-1 space-y-3 overflow-y-auto overscroll-y-contain p-2 max-lg:min-h-0 lg:min-h-0"
					>
						{isLoading && <p className="text-muted-foreground text-xs">Loading chat…</p>}
						{!isLoading && messages.length === 0 && (
							<p className="text-muted-foreground text-xs">Say hello — this thread is persisted.</p>
						)}
						{messages.map(m => (
							<div key={m.id} className="text-xs">
								<div className="text-muted-foreground flex flex-wrap gap-x-2 gap-y-0.5">
									<span className="text-foreground font-medium">
										{selfDisplayHint && m.senderName === selfDisplayHint ? "You" : m.senderName}
									</span>
									<span title={m.createdAt} className="font-mono text-[0.625rem]">
										{format(parseISO(m.createdAt), "h:mm a")}
									</span>
								</div>
								<LinkifiedText
									text={m.body}
									className="text-foreground/90 mt-1 whitespace-pre-wrap"
									linkClassName="text-primary"
								/>
							</div>
						))}
					</div>
				</div>
				<form
					className="shrink-0 space-y-1"
					onSubmit={e => {
						e.preventDefault()
						submit()
					}}
				>
					<div className="flex gap-2">
						<Input
							value={draft}
							onChange={e => setDraft(e.target.value)}
							placeholder="Type a message…"
							maxLength={4000}
							disabled={send.isPending}
							title="Message is persisted on the server for this session"
							className="min-w-0 flex-1 text-sm"
							aria-invalid={hasBlock}
						/>
						<Button
							type="submit"
							size="sm"
							disabled={send.isPending || hasBlock || !draft.trim()}
							title="Send to all participants"
						>
							Send
						</Button>
					</div>
					{hasBlock ? (
						<p className="text-destructive text-xs" role="alert">
							This message can&apos;t be sent.
						</p>
					) : draftFilter.masked && draftFilter.maskedText !== draft ? (
						<p className="text-muted-foreground text-xs">
							Some words will be hidden before sending.
						</p>
					) : null}
				</form>
			</CardContent>
		</Card>
	)
}

function isMessageBlockedError(error: unknown): boolean {
	if (!error || typeof error !== "object") return false
	const record = error as Record<string, unknown>
	if (record.code === "MESSAGE_BLOCKED") return true
	const data = record.data as Record<string, unknown> | undefined
	if (data?.code === "MESSAGE_BLOCKED") return true
	const body = record.body as Record<string, unknown> | undefined
	if (body?.code === "MESSAGE_BLOCKED") return true
	const nestedError = body?.error as Record<string, unknown> | undefined
	return nestedError?.code === "MESSAGE_BLOCKED"
}
