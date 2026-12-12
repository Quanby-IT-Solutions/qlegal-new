"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { ListMeetingDocumentSignersResult, SigningScope } from "@repo/contracts"

import { Button, buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { authClient } from "@/services/better-auth/auth-client"
import { orpcClient } from "@/services/orpc/client"
import { useListMeetingDocumentSignersQuery } from "@/features/appointments/api/meeting.hooks"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"
import {
	fieldPlacementStatusKey,
	useConfirmSigningFieldsMutation,
	useFieldPlacementStatusQuery,
} from "@/features/qsign-signing/api/field-placement.hooks"
import { QsignFieldPlacement } from "@/features/qsign-signing/components/qsign-field-placement"
import {
	parseQsignPlotReturnTo,
	qsignFieldReviewMessage,
	qsignPlotReturnHref,
} from "@/features/qsign-signing/lib/field-placement-access"
import { returnToMeetingSession } from "@/features/qsign-signing/lib/qsign-work-tab"
import {
	isQsignSigningProvider,
	placementSignersFromMeeting,
} from "@/features/qsign-signing/lib/signing-ui-data-source"

export function QsignMeetingPlotPage({ meetingId }: { meetingId: string }) {
	const searchParams = useSearchParams()
	const queryClient = useQueryClient()
	const documentId = searchParams.get("documentFileId")?.trim() ?? ""
	const documentName = searchParams.get("documentName")?.trim() || "Document"
	const returnTo = parseQsignPlotReturnTo(searchParams.get("returnTo"))
	const preSession = returnTo !== "meeting"
	const { data: session, isPending: sessionPending } = authClient.useSession()
	const userId = session?.user?.id
	const scope = React.useMemo<SigningScope>(
		() => ({ kind: "meeting", appointmentId: meetingId, documentFileObjectId: documentId }),
		[documentId, meetingId]
	)
	const signersQ = useListMeetingDocumentSignersQuery(meetingId, documentId || "__missing__", {
		pollWhileSigning: false,
	})
	const statusQ = useFieldPlacementStatusQuery(documentId ? scope : null, {
		enabled: Boolean(session?.user),
	})
	const confirmFields = useConfirmSigningFieldsMutation(scope)
	const flushRef = React.useRef<(() => Promise<void>) | null>(null)
	const [closing, setClosing] = React.useState(false)

	const signersResult = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const isQsign = isQsignSigningProvider(signersResult?.signingProvider)
	const signers = placementSignersFromMeeting(signersResult?.signers, {
		preSigned: signersResult?.signingMode === "pre_signed",
	})
	const status = statusQ.data
	// The server decides: the assigned ENP or that ENP's assigned secretary, while the
	// appointment is open and nothing is signed. Signers and anyone else stay out.
	const canPlot = Boolean(status?.canPlace)
	const isEnp = status?.actor === "enp"
	const reviewMessage = qsignFieldReviewMessage(status, isEnp ? "enp" : "secretary")

	React.useEffect(() => {
		if (sessionPending) return
		if (session?.user) return
		const next = `/appointments/${meetingId}/qsign-plot?${searchParams.toString()}`
		savePostLoginRedirect(next)
		window.location.assign(`/login?next=${encodeURIComponent(next)}`)
	}, [meetingId, searchParams, session?.user, sessionPending])

	async function finish(complete = false) {
		if (closing) return
		setClosing(true)
		try {
			await flushRef.current?.()
			if (complete && isEnp)
				await (
					orpcClient as {
						qsignSigning: { completeFieldPlacement: (scope: SigningScope) => Promise<unknown> }
					}
				).qsignSigning.completeFieldPlacement(scope)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not save fields before closing."))
			setClosing(false)
			return
		}
		returnToMeetingSession({
			meetingId,
			documentId,
			kind: "plot",
			// Pre-session plotting never lands on the meeting page: opening it starts the session.
			fallbackHref: qsignPlotReturnHref(meetingId, returnTo),
		})
	}

	async function handleConfirm() {
		try {
			await flushRef.current?.()
			await confirmFields.mutateAsync()
			toast.success("Signature fields confirmed. Signers can sign once the session opens.")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not confirm the signature fields."))
		}
	}

	const backLabel = preSession ? "Back to appointment" : "Return to session"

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
					href={qsignPlotReturnHref(meetingId, returnTo) as Route}
					className={cn(buttonVariants({ variant: "outline" }))}
				>
					{backLabel}
				</Link>
			</div>
		)
	}

	if ((signersQ.isPending && !signersResult) || (statusQ.isPending && !status)) {
		return (
			<div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
				<Spinner />
				Loading document…
			</div>
		)
	}

	if (signersQ.isError || statusQ.isError) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">
					{statusQ.isError
						? getOrpcMutationErrorMessage(
								statusQ.error,
								"You do not have access to plot fields for this meeting document."
							)
						: "You do not have access to plot fields for this meeting document."}
				</p>
				<Button type="button" variant="outline" onClick={() => void finish()}>
					{backLabel}
				</Button>
			</div>
		)
	}

	if (!isQsign) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">This document is not using in-house plotting.</p>
				<Button type="button" variant="outline" onClick={() => void finish()}>
					{backLabel}
				</Button>
			</div>
		)
	}

	if (!canPlot) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">
					{status?.blockedReason ??
						"Only the assigned ENP or their assigned secretary can place signature fields."}
				</p>
				<Button type="button" variant="outline" onClick={() => void finish()}>
					{backLabel}
				</Button>
			</div>
		)
	}

	if (signers.length === 0) {
		return (
			<div className="mx-auto max-w-lg space-y-3 py-16 text-center">
				<p className="text-sm">
					{preSession
						? "Assign signers on the appointment's signing page before plotting fields."
						: "Assign signers in the meeting before plotting fields."}
				</p>
				<Button type="button" variant="outline" onClick={() => void finish()}>
					{backLabel}
				</Button>
			</div>
		)
	}

	return (
		<div className="bg-background flex h-[100dvh] min-h-0 flex-col">
			{/* Desktop/tablet chrome — phone shell (FieldPlacementEditor) owns header + dock. */}
			<header className="border-border hidden shrink-0 flex-wrap items-start justify-between gap-3 border-b px-3 py-2.5 sm:px-4 md:flex">
				<div className="min-w-0 flex-1">
					<h1 className="text-base font-semibold sm:text-lg">Place signature fields</h1>
					<p className="text-muted-foreground mt-0.5 text-xs sm:text-sm">
						{preSession
							? "Fields save as you work and carry into the session. Placing fields does not start the session. The notary certificate field is placed for you and cannot move."
							: "Fields save as you work. Complete plotting when every client or witness who still signs has a field. Your ENP signature on the document body is optional — the notary certificate field is placed for you and cannot move. Parties who already signed the upload need none. Meeting video stays open."}
					</p>
					<p className="text-muted-foreground mt-1 truncate text-xs">{documentName}</p>
					{reviewMessage ? (
						<p className="mt-1.5 text-xs font-medium text-amber-600 dark:text-amber-500">
							{reviewMessage}
						</p>
					) : !isEnp ? (
						<p className="text-muted-foreground mt-1.5 text-xs">
							The ENP reviews and confirms the fields you place before signing opens.
						</p>
					) : null}
				</div>
				<div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
					{isEnp && status?.confirmationRequired ? (
						<Button
							type="button"
							variant="outline"
							className="h-10 px-4 font-semibold"
							disabled={confirmFields.isPending || closing}
							onClick={() => void handleConfirm()}
						>
							{confirmFields.isPending ? "Confirming…" : "Confirm fields"}
						</Button>
					) : null}
					<Button
						type="button"
						variant="default"
						className="h-10 w-full shrink-0 px-4 font-semibold sm:w-auto"
						disabled={closing}
						onClick={() => void finish()}
					>
						{closing ? "Saving…" : preSession ? "Save and close" : "Return to session"}
					</Button>
				</div>
			</header>
			<div className="flex min-h-0 flex-1 flex-col px-3 pt-2 max-md:p-0 sm:px-4 md:pb-4">
				<QsignFieldPlacement
					scope={scope}
					signers={signers}
					documentName={documentName}
					fill
					doneLabel={preSession ? "Save and close" : "Complete plotting"}
					isSaving={closing}
					requireSignaturesToComplete={!preSession && isEnp}
					onSaved={() => {
						void queryClient.invalidateQueries({ queryKey: fieldPlacementStatusKey(scope) })
					}}
					onDone={() => {
						void finish(!preSession && isEnp)
					}}
					onRegisterFlush={flush => {
						flushRef.current = flush
					}}
				/>
			</div>
		</div>
	)
}
