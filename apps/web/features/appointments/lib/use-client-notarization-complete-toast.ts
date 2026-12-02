"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { useQueries } from "@tanstack/react-query"
import { toast } from "sonner"

import type { AppointmentAttachment, ListMeetingDocumentSignersResult } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"
import {
	clientNotarizationCompleteToastCopy,
	clientNotarizationCompleteToastId,
	clientSessionNotarizationState,
	readClientNotarizationCompleteToastSeen,
	shouldNotifyClientNotarizationComplete,
	writeClientNotarizationCompleteToastSeen,
	type ClientNotarizationSessionState,
} from "@/features/appointments/lib/client-notarization-complete-toast"
import type { RenNotarizedPdfGateDoc } from "@/features/appointments/lib/ren-end-session-notarized-pdf-gate"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

/**
 * One-time client toast when this meeting's documents become notarized and the
 * sealed PDFs are stored. Skips the initial load of an already-complete session.
 */
export function useClientNotarizationCompleteToast(
	appointmentId: string | undefined,
	options: { enabled: boolean }
) {
	const enabled = Boolean(appointmentId) && options.enabled
	const router = useRouter()
	const attachmentsQ = useAppointmentAttachmentsQuery(appointmentId, { enabled })
	const attachments = React.useMemo(
		() => (enabled ? ((attachmentsQ.data as AppointmentAttachment[] | undefined) ?? []) : []),
		[attachmentsQ.data, enabled]
	)
	const attachmentIdsKey = attachments.map(att => att.fileObjectId).join(",")

	const signerQueries = useQueries({
		queries: attachments.map(att => ({
			...api.session.listMeetingDocumentSigners.queryOptions({
				input: {
					meetingId: appointmentId ?? "__skip__",
					documentId: att.fileObjectId,
				},
			}),
			enabled,
			staleTime: 5 * 1000,
			refetchOnMount: "always" as const,
			refetchInterval: (query: {
				state: { data: ListMeetingDocumentSignersResult | undefined }
			}) => {
				const data = query.state.data
				if (!data?.doconchainProjectUuid) return false
				if (data.doconchainDeclined) return false
				if (data.completed && !data.notarizedStoredInDb) return 4_000
				return false
			},
		})),
	})

	const wakeKey = signerQueries.reduce((max, q) => Math.max(max, q.dataUpdatedAt ?? 0), 0)

	const docs = React.useMemo((): RenNotarizedPdfGateDoc[] => {
		if (!enabled) return []
		return attachments.map((att, index) => {
			const signers = signerQueries[index]?.data as ListMeetingDocumentSignersResult | undefined
			return {
				fileObjectId: att.fileObjectId,
				signingMode: att.signingMode,
				attachmentHasDoconchainProject: Boolean(att.doconchainProjectUuid?.trim()),
				signers: signers
					? {
							completed: signers.completed,
							totalCount: signers.totalCount,
							signedCount: signers.signedCount,
							doconchainDeclined: signers.doconchainDeclined,
							doconchainProjectUuid: signers.doconchainProjectUuid,
							notarizedStoredInDb: signers.notarizedStoredInDb,
							notarizedPdfReady: signers.notarizedPdfReady,
							signingMode: signers.signingMode,
						}
					: null,
			}
		})
		// eslint-disable-next-line @tanstack/query/no-unstable-deps
	}, [attachmentIdsKey, attachments, enabled, signerQueries, wakeKey])

	const current = enabled ? clientSessionNotarizationState(docs) : "unknown"
	const previousRef = React.useRef<ClientNotarizationSessionState>("unknown")
	const documentCount = attachments.length

	// A different appointment starts from "unknown". Declared before the notify effect so it
	// runs first in the same commit, exactly where the render-time reset used to happen.
	React.useEffect(() => {
		previousRef.current = "unknown"
	}, [appointmentId])

	React.useEffect(() => {
		if (!enabled || !appointmentId) return
		const decision = shouldNotifyClientNotarizationComplete({
			previous: previousRef.current,
			current,
			alreadyNotified: readClientNotarizationCompleteToastSeen(appointmentId),
		})
		previousRef.current = decision.nextPrevious
		if (decision.markNotified) writeClientNotarizationCompleteToastSeen(appointmentId)
		if (!decision.notify) return
		const copy = clientNotarizationCompleteToastCopy(documentCount)
		toast.success(copy.title, {
			id: clientNotarizationCompleteToastId(appointmentId),
			description: copy.description,
			duration: 12_000,
			action: {
				label: copy.actionLabel,
				onClick: () => router.push("/transactions" as Route),
			},
		})
	}, [appointmentId, current, documentCount, enabled, router])
}
