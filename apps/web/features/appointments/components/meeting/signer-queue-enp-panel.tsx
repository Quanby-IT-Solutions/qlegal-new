"use client"

import * as React from "react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useCallNextSignerMutation,
	useMarkSignerNoShowMutation,
	useSessionSignerQueueQuery,
	useSkipSignerMutation,
	type SessionSignerQueueStatus,
} from "@/features/sessions/api/session-signer-queue.hooks"

function statusLabel(status: SessionSignerQueueStatus): string {
	switch (status) {
		case "waiting":
			return "Waiting"
		case "next":
			return "Next"
		case "connecting":
			return "Connecting"
		case "in_notarization":
			return "In session"
		case "completed":
			return "Done"
		case "skipped":
			return "Skipped"
		case "no_show":
			return "No show"
		default:
			return status
	}
}

function statusTone(status: SessionSignerQueueStatus): string {
	switch (status) {
		case "in_notarization":
		case "connecting":
			return "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100"
		case "next":
			return "border-amber-500/40 bg-amber-500/10 text-amber-950 dark:text-amber-100"
		case "completed":
			return "border-border bg-muted/40 text-muted-foreground"
		case "skipped":
		case "no_show":
			return "border-destructive/30 bg-destructive/5 text-destructive"
		default:
			return "border-border bg-background"
	}
}

export function SignerQueueEnpPanel({ appointmentId }: { appointmentId: string }) {
	const queueQ = useSessionSignerQueueQuery(appointmentId, true)
	const callNext = useCallNextSignerMutation()
	const noShow = useMarkSignerNoShowMutation()
	const skip = useSkipSignerMutation()
	// eslint-disable-next-line react-hooks/purity
	const idempotencyRef = React.useRef(`call-next-${appointmentId}-${Date.now()}`)

	React.useEffect(() => {
		return subscribeQlegalEvent("session:signer-queue-updated", payload => {
			if (payload.appointmentId !== appointmentId) return
			void queueQ.refetch()
		})
	}, [appointmentId, queueQ])

	const busy = callNext.isPending || noShow.isPending || skip.isPending
	const entries = queueQ.data?.entries ?? []
	const current = entries.find(e => e.status === "in_notarization" || e.status === "connecting")

	async function onCallNext() {
		try {
			idempotencyRef.current = `call-next-${appointmentId}-${Date.now()}`
			await callNext.mutateAsync({
				appointmentId,
				idempotencyKey: idempotencyRef.current,
			})
			toast.success("Next signer called")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not call the next signer"))
		}
	}

	async function onNoShow(signerUserId: string) {
		try {
			await noShow.mutateAsync({ appointmentId, signerUserId })
			toast.success("Marked as no-show")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not mark no-show"))
		}
	}

	async function onSkip(signerUserId: string) {
		try {
			await skip.mutateAsync({ appointmentId, signerUserId })
			toast.success("Signer skipped")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not skip signer"))
		}
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
			<div className="space-y-1 px-1">
				<p className="text-sm font-medium">Signer admission queue</p>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Only the current signer joins LiveKit with you. Complete their documents, then call the
					next person.
				</p>
			</div>

			<div className="flex flex-wrap gap-2 px-1">
				<Button type="button" size="sm" disabled={busy} onClick={() => void onCallNext()}>
					{current ? "Complete & call next" : "Call next"}
				</Button>
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={queueQ.isFetching}
					onClick={() => void queueQ.refetch()}
				>
					Refresh
				</Button>
			</div>

			{queueQ.isLoading ? (
				<p className="text-muted-foreground px-1 text-xs">Loading queue…</p>
			) : entries.length === 0 ? (
				<p className="text-muted-foreground px-1 text-xs">
					No signers in the queue yet. Assign document signers (or wait for the client to join
					waiting), then call next.
				</p>
			) : (
				<ul className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-y-contain px-1 pb-2">
					{entries.map(entry => (
						<li
							key={entry.id}
							className={cn("rounded-lg border p-3 text-xs", statusTone(entry.status))}
						>
							<div className="flex items-start justify-between gap-2">
								<div className="min-w-0 space-y-1">
									<p className="truncate text-sm font-medium">{entry.signerName}</p>
									<p className="text-muted-foreground">
										#{entry.queueNumber}
										{entry.pendingDocumentFileObjectIds.length > 0
											? ` · ${entry.pendingDocumentFileObjectIds.length} pending doc(s)`
											: ""}
									</p>
								</div>
								<Badge variant="secondary" className="shrink-0 text-[0.625rem]">
									{statusLabel(entry.status)}
								</Badge>
							</div>
							{entry.status === "waiting" ||
							entry.status === "next" ||
							entry.status === "connecting" ? (
								<div className="mt-2 flex flex-wrap gap-2">
									<Button
										type="button"
										size="sm"
										variant="outline"
										disabled={busy}
										onClick={() => void onSkip(entry.signerUserId)}
									>
										Skip
									</Button>
									<Button
										type="button"
										size="sm"
										variant="destructive"
										disabled={busy}
										onClick={() => void onNoShow(entry.signerUserId)}
									>
										No show
									</Button>
								</div>
							) : null}
						</li>
					))}
				</ul>
			)}
		</div>
	)
}
