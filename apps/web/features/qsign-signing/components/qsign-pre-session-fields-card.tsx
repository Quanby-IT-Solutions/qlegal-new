"use client"

import * as React from "react"
import { Loading03Icon, MapsIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { AppointmentAttachment, ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useAppointmentAttachmentsQuery,
	useListMeetingDocumentSignersQuery,
} from "@/features/appointments/api/meeting.hooks"
import { meetingDocumentDisplayName } from "@/features/appointments/lib/export-session-charges"

import {
	fieldPlacementStatusKey,
	useConfirmSigningFieldsMutation,
	useFieldPlacementStatusQuery,
} from "../api/field-placement.hooks"
import { qsignFieldReviewMessage } from "../lib/field-placement-access"
import {
	openQsignWorkTab,
	QSIGN_WORK_POPUP_BLOCKED,
	qsignPlotHref,
	subscribeQsignWorkDone,
} from "../lib/qsign-work-tab"
import { isQsignSigningProvider } from "../lib/signing-ui-data-source"

/**
 * ENP appointment details, before the session: place signer fields on each
 * in-house (qsign) document, and confirm fields the secretary placed. Opens the
 * same placement editor as the live meeting, in its own tab, and never opens the
 * meeting page, so nothing here starts the session.
 */
export function QsignPreSessionFieldsCard({ appointmentId }: { appointmentId: string }) {
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId)
	const attachments = (attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []
	const live = attachments.filter(attachment => attachment.signingMode !== "pre_signed")

	if (attachmentsQ.isPending) {
		return <Skeleton className="h-28 w-full rounded-xl" />
	}
	if (live.length === 0) return null

	return (
		<Card className="min-w-0">
			<CardHeader>
				<CardTitle>Signature fields</CardTitle>
				<CardDescription>
					Place signer fields before the session so parties only need to sign once it opens. Placing
					fields does not start the session. The notary certificate field is placed for you.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3">
				{live.map((attachment, index) => (
					<PreSessionDocumentRow
						key={attachment.fileObjectId}
						appointmentId={appointmentId}
						attachment={attachment}
						index={index}
					/>
				))}
			</CardContent>
		</Card>
	)
}

function PreSessionDocumentRow({
	appointmentId,
	attachment,
	index,
}: {
	appointmentId: string
	attachment: AppointmentAttachment
	index: number
}) {
	const queryClient = useQueryClient()
	const documentId = attachment.fileObjectId
	const docName = meetingDocumentDisplayName(attachment, index)
	const scope = React.useMemo(
		() => ({ kind: "meeting" as const, appointmentId, documentFileObjectId: documentId }),
		[appointmentId, documentId]
	)
	const signersQ = useListMeetingDocumentSignersQuery(appointmentId, documentId, {
		pollWhileSigning: false,
	})
	const signers = signersQ.data as ListMeetingDocumentSignersResult | undefined
	const isQsign = isQsignSigningProvider(signers?.signingProvider)
	const statusQ = useFieldPlacementStatusQuery(scope, { enabled: isQsign })
	const status = statusQ.data
	const confirmFields = useConfirmSigningFieldsMutation(scope)

	React.useEffect(() => {
		return subscribeQsignWorkDone(appointmentId, message => {
			if (message.documentId !== documentId) return
			void queryClient.invalidateQueries({ queryKey: fieldPlacementStatusKey(scope) })
		})
	}, [appointmentId, documentId, queryClient, scope])

	if (signersQ.isPending || (isQsign && statusQ.isPending)) {
		return <Skeleton className="h-16 w-full rounded-lg" />
	}
	// DocOnChain / DocuSign documents keep their own flow in the meeting.
	if (!isQsign || !status) return null

	const signerCount = signers?.signers.filter(row => row.role !== "notary").length ?? 0
	const reviewMessage = qsignFieldReviewMessage(status, "enp")

	function openEditor() {
		const tab = openQsignWorkTab(
			qsignPlotHref({
				meetingId: appointmentId,
				documentId,
				documentName: docName,
				returnTo: "appointment",
			}),
			`qsign-plot-${appointmentId}-${documentId}`
		)
		if (!tab) {
			toast.error(QSIGN_WORK_POPUP_BLOCKED)
			return
		}
		tab.focus()
	}

	async function handleConfirm() {
		try {
			await confirmFields.mutateAsync()
			toast.success("Signature fields confirmed.")
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, "Could not confirm the signature fields."))
		}
	}

	return (
		<div className="bg-muted/30 flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center">
			<div className="min-w-0 flex-1 space-y-1">
				<div className="flex flex-wrap items-center gap-2">
					<p className="truncate text-sm font-medium">{docName}</p>
					{status.locked ? (
						<Badge variant="secondary">Signing started</Badge>
					) : status.confirmationRequired ? (
						<Badge
							variant="outline"
							className="border-amber-500/50 text-amber-700 dark:text-amber-400"
						>
							Needs your confirmation
						</Badge>
					) : status.fieldCount > 0 ? (
						<Badge variant="secondary">
							{status.fieldCount} {status.fieldCount === 1 ? "field" : "fields"} placed
						</Badge>
					) : (
						<Badge variant="outline">No fields yet</Badge>
					)}
				</div>
				<p className="text-muted-foreground text-xs">
					{reviewMessage ??
						(signerCount === 0
							? "Signers must be assigned to this document before you can place their fields."
							: status.canPlace
								? `${signerCount} ${signerCount === 1 ? "signer" : "signers"} assigned. You can still adjust fields in the session until someone signs.`
								: status.blockedReason)}
				</p>
			</div>
			<div className="flex shrink-0 flex-wrap gap-2">
				{status.confirmationRequired ? (
					<Button
						type="button"
						size="sm"
						disabled={confirmFields.isPending}
						onClick={() => void handleConfirm()}
					>
						{confirmFields.isPending ? (
							<HugeiconsIcon icon={Loading03Icon} className="mr-1.5 size-3.5 animate-spin" />
						) : null}
						Confirm fields
					</Button>
				) : null}
				{status.canPlace && signerCount > 0 ? (
					<Button
						type="button"
						size="sm"
						variant={status.confirmationRequired ? "outline" : "default"}
						onClick={openEditor}
					>
						<HugeiconsIcon icon={MapsIcon} className="mr-1.5 size-3.5" />
						{status.confirmationRequired
							? "Review fields"
							: status.fieldCount > 0
								? "Edit fields"
								: "Plot fields"}
					</Button>
				) : null}
			</div>
		</div>
	)
}
