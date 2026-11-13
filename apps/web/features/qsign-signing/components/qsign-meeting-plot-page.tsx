"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"

import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import { QsignFieldPlacement } from "@/features/qsign-signing/components/qsign-field-placement"
import {
	isQsignSigningProvider,
	placementSignersFromMeeting,
} from "@/features/qsign-signing/lib/signing-ui-data-source"
import { returnToMeetingSession } from "@/features/qsign-signing/lib/qsign-work-tab"

export function QsignMeetingPlotPage({ meetingId }: { meetingId: string }) {
	const searchParams = useSearchParams()
	const documentId = searchParams.get("documentFileId")?.trim() ?? ""
	const documentName = searchParams.get("documentName")?.trim() || "Document"
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, documentId || "__missing__", {
		pollWhileSigning: false,
	})
	const flushRef = React.useRef<(() => Promise<void>) | null>(null)
	const [closing, setClosing] = React.useState(false)

	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const isQsign = isQsignSigningProvider(signersResult?.signingProvider)
	const signers = placementSignersFromMeeting(signersResult?.signers)
	const self = userId
		? (signersResult?.signers ?? []).find(row => row.userId === userId)
		: undefined
	const canPlot = self?.role === "notary"

	React.useEffect(() => {
		if (sessionPending) return
		if (session?.user) return
		const next = `/appointments/${meetingId}/qsign-plot?${searchParams.toString()}`
		savePostLoginRedirect(next)
		window.location.assign(`/login?next=${encodeURIComponent(next)}`)
	}, [meetingId, searchParams, session?.user, sessionPending])

	async function finish() {
		if (closing) return
		setClosing(true)
		try {
			await flushRef.current?.()
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not save fields before closing."))
			setClosing(false)
			return
		}
		returnToMeetingSession({
			meetingId,
			documentId,
			kind: "plot",
		})
	}

	if (sessionPending || !session?.user || !userId) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
				<Spinner />
				Loading…
			</div>
		)
	}

	if (!documentId) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-destructive text-sm">Missing document for plotting.</p>
				<Link
					href={`/appointments/${meetingId}/meeting` as Route}
					className={cn(buttonVariants({ variant: "outline" }))}
				>
					Back to meeting
				</Link>
			</div>
		)
	}

	if (signersQ.isPending && !signersResult) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
				<Spinner />
				Loading document…
			</div>
		)
	}

	if (signersQ.isError) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">
					You do not have access to plot fields for this meeting document.
				</p>
				<Button type="button" variant="outline" onClick={() => void finish()}>
					Return to session
				</Button>
			</div>
		)
	}

	if (!isQsign) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">This document is not using in-house plotting.</p>
				<Button type="button" variant="outline" onClick={() => void finish()}>
					Return to session
				</Button>
			</div>
		)
	}

	if (!canPlot) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">Only the assigned ENP can place signature fields.</p>
				<Button type="button" variant="outline" onClick={() => void finish()}>
					Return to session
				</Button>
			</div>
		)
	}

	if (signers.length === 0) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">Assign signers in the meeting before plotting fields.</p>
				<Button type="button" variant="outline" onClick={() => void finish()}>
					Return to session
				</Button>
			</div>
		)
	}

	return (
		<div className="bg-background flex h-[100dvh] min-h-0 flex-col">
			<header className="border-border flex shrink-0 flex-wrap items-start justify-between gap-3 border-b px-3 py-2.5 sm:px-4">
				<div className="min-w-0">
					<h1 className="text-base font-semibold sm:text-lg">Place signature fields</h1>
					<p className="text-muted-foreground mt-0.5 text-xs sm:text-sm">
						Fields save as you work. Return to session when done — meeting video stays open.
					</p>
					<p className="text-muted-foreground mt-1 truncate text-xs">{documentName}</p>
				</div>
				<Button
					type="button"
					variant="default"
					className="hidden h-10 shrink-0 px-4 font-semibold lg:inline-flex"
					disabled={closing}
					onClick={() => void finish()}
				>
					{closing ? "Saving…" : "Return to session"}
				</Button>
			</header>
			<div className="min-h-0 flex-1 px-3 pt-2 pb-[calc(4.75rem+env(safe-area-inset-bottom))] sm:px-4 lg:pb-4">
				<QsignFieldPlacement
					scope={{
						kind: "meeting",
						appointmentId: meetingId,
						documentFileObjectId: documentId,
					}}
					signers={signers}
					documentName={documentName}
					fill
					onRegisterFlush={flush => {
						flushRef.current = flush
					}}
				/>
			</div>
			<div className="border-border bg-background fixed inset-x-0 bottom-0 z-40 border-t px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden">
				<Button
					type="button"
					className="h-11 w-full font-semibold"
					disabled={closing}
					onClick={() => void finish()}
				>
					{closing ? "Saving…" : "Return to session"}
				</Button>
			</div>
		</div>
	)
}
