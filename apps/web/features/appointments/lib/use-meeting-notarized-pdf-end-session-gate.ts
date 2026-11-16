"use client"

import * as React from "react"
import { useQueries, useQueryClient } from "@tanstack/react-query"

import type { AppointmentAttachment, ListMeetingDocumentSignersResult } from "@repo/contracts"

import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import { useAppointmentAttachmentsQuery } from "@/features/appointments/api/meeting.hooks"
import {
	documentNotarizedPdfFetchable,
	isDocumentSigningCompleteForNotarizedPdf,
	REN_END_SESSION_NOTARIZED_PDF_MESSAGE,
	renEndSessionNotarizedPdfGate,
	type RenNotarizedPdfGateDoc,
} from "@/features/appointments/lib/ren-end-session-notarized-pdf-gate"
import { useNotarizedPdfPrefetchMany } from "@/features/appointments/lib/use-notarized-pdf-prefetch-many"
import { env } from "@/env"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

/**
 * ENP REN End Session gate: wait until sealed notarized PDFs are fetchable/viewable.
 */
export function useMeetingNotarizedPdfEndSessionGate(
	appointmentId: string | undefined,
	options: { enabled: boolean }
) {
	const enabled = Boolean(appointmentId) && options.enabled
	const queryClient = useQueryClient()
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
				if (!data) return false
				const hasSigningProject =
					Boolean(data.doconchainProjectUuid?.trim()) || data.signingProvider === "qsign"
				if (!hasSigningProject) return false
				if (data.doconchainDeclined) return false
				const pdfAvailable =
					data.signingMode === "pre_signed"
						? data.notarizedPdfReady
						: data.notarizedStoredInDb || data.notarizedPdfReady
				if (data.completed && !pdfAvailable) return 4_000
				return false
			},
		})),
	})

	const apiBase = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const wakeKey = signerQueries.reduce((max, q) => Math.max(max, q.dataUpdatedAt ?? 0), 0)

	React.useEffect(() => {
		if (!enabled || !appointmentId) return undefined
		return subscribeQlegalEvent("session:meeting-signing-updated", event => {
			if (event.appointmentId !== appointmentId) return
			void queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: appointmentId } }),
			})
			void queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSigners.key(),
			})
		})
	}, [appointmentId, enabled, queryClient])

	const gateDocsWithoutPrefetch = React.useMemo((): RenNotarizedPdfGateDoc[] => {
		return attachments.map((att, index) => {
			const signers = signerQueries[index]?.data as ListMeetingDocumentSignersResult | undefined
			return {
				fileObjectId: att.fileObjectId,
				signingMode: att.signingMode,
				attachmentHasDoconchainProject: Boolean(att.doconchainProjectUuid?.trim()),
				attachmentHasQsignProject:
					att.signingProvider === "qsign" && Boolean(att.quicksignProjectId?.trim()),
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
							signingProvider: signers.signingProvider,
						}
					: null,
			}
		})
		// eslint-disable-next-line @tanstack/query/no-unstable-deps
	}, [attachmentIdsKey, attachments, signerQueries, wakeKey])

	const prefetchItems = React.useMemo(() => {
		if (!enabled || !appointmentId) return []
		return gateDocsWithoutPrefetch.map(doc => ({
			id: doc.fileObjectId,
			url: `${apiBase}/v1/sessions/meetings/${appointmentId}/documents/${doc.fileObjectId}/notarized-pdf`,
			enabled: documentNotarizedPdfFetchable(doc),
		}))
	}, [apiBase, appointmentId, enabled, gateDocsWithoutPrefetch])

	const prefetchById = useNotarizedPdfPrefetchMany(prefetchItems, wakeKey)

	const gateDocs = React.useMemo((): RenNotarizedPdfGateDoc[] => {
		return gateDocsWithoutPrefetch.map(doc => {
			const prefetch = prefetchById[doc.fileObjectId]
			return {
				...doc,
				prefetchReady: prefetch?.isReady === true,
				prefetchError: prefetch?.error ?? null,
			}
		})
	}, [gateDocsWithoutPrefetch, prefetchById])

	const { blocked, awaitingCount } = renEndSessionNotarizedPdfGate(gateDocs)

	const allDocumentsSigned =
		enabled &&
		attachments.length > 0 &&
		signerQueries.length === attachments.length &&
		signerQueries.every(q => q.isSuccess) &&
		gateDocsWithoutPrefetch.every(doc => isDocumentSigningCompleteForNotarizedPdf(doc.signers))

	return {
		blocked: enabled && blocked,
		awaitingCount,
		allDocumentsSigned,
		message: REN_END_SESSION_NOTARIZED_PDF_MESSAGE,
	}
}
