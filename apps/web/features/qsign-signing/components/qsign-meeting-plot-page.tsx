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
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, documentId || "__missing__", {
		pollWhileSigning: false,
	})
	const flushRef = React.useRef<(() => Promise<void>) | null>(null)
	const [closing, setClosing] = React.useState(false)

	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const isQsign = isQsignSigningProvider(signersResult?.signingProvider)
	const signers = placementSignersFromMeeting(signersResult?.signers)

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

	if (sessionPending || !session?.user) {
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
		<div className="flex h-[100dvh] min-h-0 flex-col gap-3 p-4">
			<header className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<h1 className="text-lg font-semibold">Place signature fields</h1>
					<p className="text-muted-foreground text-sm">
						Place fields for each signer. They save as you work. Return to session when finished —
						the meeting video stays open in the other tab.
					</p>
					<p className="text-muted-foreground mt-1 truncate text-xs">{documentName}</p>
				</div>
				<Button type="button" variant="default" disabled={closing} onClick={() => void finish()}>
					{closing ? "Saving…" : "Return to session"}
				</Button>
			</header>
			<div className="min-h-0 flex-1">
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
		</div>
	)
}
