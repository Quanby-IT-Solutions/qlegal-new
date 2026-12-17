import {
	createContext,
	createElement,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	type ReactNode,
} from "react"
import {
	useMutation,
	useQueries,
	useQuery,
	useQueryClient,
	type Query,
} from "@tanstack/react-query"

import type {
	AppointmentAttachment,
	CreateMeetingPaymentResult,
	ExternalPaymentDetails,
	ListMeetingDocumentSignersResult,
	MeetingClientKycId,
	MeetingEnbSignatureRequest,
	MeetingEnbSigningStatus,
	MeetingEnpKycId,
	MeetingPaymentBrands,
	MeetingPaymentStatus,
	MeetingRecording,
	SessionChatMessage,
	SigningScreenShareStatus,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent, useQlegalSocketConnected } from "@/services/ws/ws-client"
import { uploadPrincipalMeetingDocumentFile } from "@/features/appointments/lib/upload-appointment-file"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
const api = orpc as any

type SigningScreenShareGateInput = {
	appointmentId: string
	targetKind: "document" | "enb_entry"
	targetId: string
	signerRole: "notary" | "principal" | "witness" | "enp"
}

export function useAppointmentAttachmentsQuery(
	appointmentId: string | undefined,
	options?: { enabled?: boolean; refetchIntervalMs?: number | false }
) {
	const queryClient = useQueryClient()

	useEffect(() => {
		if (!appointmentId) return
		const invalidate = (payload: { appointmentId: string }) => {
			if (payload.appointmentId !== appointmentId) return
			void queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: appointmentId } }),
			})
		}
		const offAdded = subscribeQlegalEvent("appointments:meeting-document-added", invalidate)
		const offRemoved = subscribeQlegalEvent("appointments:meeting-document-removed", invalidate)
		return () => {
			offAdded()
			offRemoved()
		}
	}, [appointmentId, queryClient])

	return useQuery({
		...api.appointment.listAttachments.queryOptions({
			input: { id: appointmentId ?? "__skip__" },
		}),
		enabled: Boolean(appointmentId) && options?.enabled !== false,
		staleTime: 15 * 1000,
		retry: 1,
		refetchInterval: options?.refetchIntervalMs === false ? false : options?.refetchIntervalMs,
	})
}

export function useAppointmentBookedDocumentTypesQuery(appointmentId: string | undefined) {
	return useQuery({
		...api.appointment.listBookedDocumentTypes.queryOptions({
			input: { id: appointmentId ?? "__skip__" },
		}),
		enabled: Boolean(appointmentId),
		staleTime: 30 * 1000,
		retry: 1,
	})
}

export function useSessionChatQuery(sessionRoomId: string | undefined) {
	return useQuery({
		...api.session.listSessionChat.queryOptions({
			input: { id: sessionRoomId ?? "__skip__" },
		}),
		enabled: Boolean(sessionRoomId),
		staleTime: 5 * 1000,
	})
}

export function useSendSessionChatMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { sessionRoomId: string; body: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.sendSessionChat({
				id: input.sessionRoomId,
				body: input.body,
			}) as Promise<SessionChatMessage>,
		onSuccess: async (_message, input) => {
			await queryClient.invalidateQueries({
				queryKey: api.session.listSessionChat.key({ input: { id: input.sessionRoomId } }),
			})
		},
	})
}

export function useStartSessionRecordingMutation() {
	return useMutation({
		mutationFn: async (sessionRoomId: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.startRecording({ id: sessionRoomId }) as Promise<{
				recordingActive: boolean
				reason?:
					| "started"
					| "already_active"
					| "not_configured"
					| "ended"
					| "finalized"
					| "failed"
					| "finalizing"
					| "skipped"
				message?: string | null
				recordingStartedAt?: string | null
				/** The room's current meeting run (1 = first); higher after a reschedule. */
				sessionRun?: number | null
			}>,
	})
}

export function usePauseMeetingMutation() {
	return useMutation({
		mutationFn: async (sessionRoomId: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.pauseMeeting({ id: sessionRoomId }) as Promise<{
				sessionRoomId: string
				paused: boolean
				pausedAt: string | null
				pausedByUserId: string | null
				meetingEndsAt?: string | null
			}>,
	})
}

export function useResumeMeetingMutation() {
	return useMutation({
		mutationFn: async (sessionRoomId: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.resumeMeeting({ id: sessionRoomId }) as Promise<{
				sessionRoomId: string
				paused: boolean
				pausedAt: string | null
				pausedByUserId: string | null
				meetingEndsAt?: string | null
			}>,
	})
}

export function useUnfinishedExtensionChoiceQuery(appointmentId: string, enabled: boolean) {
	return useQuery({
		queryKey: ["session", "unfinished-extension-choice", appointmentId],
		enabled,
		refetchInterval: enabled ? 5_000 : false,
		queryFn: async () =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.readUnfinishedExtensionChoice({
				appointmentId,
			}) as Promise<{
				choiceRequired: boolean
				canRequest: boolean
				canDecide: boolean
				holdsAutomaticEnd: boolean
				requestStatus: "none" | "pending" | "approved" | "rejected" | "granted" | "session_ended"
				clientFeePhp: number | null
				blockMinutes: number | null
			}>,
	})
}

export function useCreateClientExtensionRequestMutation() {
	return useMutation({
		mutationFn: async (input: { appointmentId: string; idempotencyKey: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.createClientExtensionRequest(input) as Promise<{
				replayed: boolean
				status: "pending" | "approved" | "rejected" | "granted"
			}>,
	})
}

export function useRejectClientExtensionRequestMutation() {
	return useMutation({
		mutationFn: async (appointmentId: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.rejectClientExtensionRequest({ appointmentId }) as Promise<{
				replayed: boolean
				status: "rejected"
			}>,
	})
}

export function useApproveUnfinishedClientExtensionMutation() {
	return useMutation({
		mutationFn: async (appointmentId: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.approveUnfinishedClientExtension({
				appointmentId,
			}) as Promise<{
				replayed: boolean
				charged: boolean
				waitingForPayment: boolean
				clientFeePhp: number
				meetingEndsAt: string | null
				message: string | null
			}>,
	})
}

export function useGrantEnpFaultMeetingExtensionMutation() {
	return useMutation({
		mutationFn: async (input: { appointmentId: string; reason: string; idempotencyKey: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.grantEnpFaultMeetingExtension({
				appointmentId: input.appointmentId,
				reason: input.reason,
				idempotencyKey: input.idempotencyKey,
			}) as Promise<{
				replayed: boolean
				charged: boolean
				blocksChargedTotal: number
				blocksJustCharged: number
				tokensCharged: number
				meetingEndsAt: string | null
				nextBlockWillChargeTokens: number
				message: string | null
				availableTokens: number
				tokenDebt: number
				sessionRoomId: string | null
			}>,
	})
}

export function useSwitchPendingExtensionToEnpFaultMutation() {
	return useMutation({
		mutationFn: async (input: { appointmentId: string; reason: string; idempotencyKey: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.switchPendingExtensionToEnpFault({
				appointmentId: input.appointmentId,
				reason: input.reason,
				idempotencyKey: input.idempotencyKey,
			}) as Promise<{
				replayed: boolean
				charged: boolean
				blocksChargedTotal: number
				blocksJustCharged: number
				tokensCharged: number
				meetingEndsAt: string | null
				nextBlockWillChargeTokens: number
				message: string | null
				availableTokens: number
				tokenDebt: number
				sessionRoomId: string | null
			}>,
	})
}

export function useUpdateInSessionSignerAppearanceMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			signerUserId: string
			appearanceMode: "in_person" | "remote"
		}) =>
			(orpcClient as any).session.updateInSessionSignerAppearance({
				appointmentId,
				signerUserId: input.signerUserId,
				appearanceMode: input.appearanceMode,
			}) as Promise<{
				appointmentId: string
				signerUserId: string
				appearanceMode: "in_person" | "remote"
				sessionMode: "remote" | "in_person" | "hybrid"
			}>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingSignerParticipants.key({
					input: { meetingId: appointmentId },
				}),
			})
		},
	})
}

export function useExtendIenSessionDurationMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input?: { additionalMinutes?: number }) =>
			(orpcClient as any).session.extendIenSessionDuration({
				appointmentId,
				additionalMinutes: input?.additionalMinutes ?? 30,
			}) as Promise<{
				appointmentId: string
				durationMinutes: number
				previousDurationMinutes: number
			}>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
			})
		},
	})
}

export function useSyncMeetingTimeBlockMutation() {
	return useMutation({
		mutationFn: async (input: {
			appointmentId: string
			confirmExtension?: boolean
			confirmCashReceived?: boolean
			externalPayment?: ExternalPaymentDetails
		}) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.syncMeetingTimeBlock({
				appointmentId: input.appointmentId,
				confirmExtension: input.confirmExtension,
				confirmCashReceived: input.confirmCashReceived,
				externalPayment: input.externalPayment,
			}) as Promise<{
				charged: boolean
				blocksChargedTotal: number
				blocksJustCharged: number
				tokensCharged: number
				meetingEndsAt: string | null
				nextBlockWillChargeTokens: number
				message: string | null
				availableTokens: number
				tokenDebt: number
				sessionRoomId: string | null
			}>,
	})
}

function useRenExtensionPaymentMutation<TInput>(
	appointmentId: string,
	mutate: (input: TInput) => Promise<MeetingPaymentStatus>
) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: mutate,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.getMeetingPaymentStatus.key({
					input: { id: appointmentId },
				}),
			})
		},
	})
}

export function useCreateRenExtensionCashPaymentMutation(appointmentId: string) {
	return useRenExtensionPaymentMutation(appointmentId, () =>
		(orpcClient as any).appointment.createRenExtensionCashPayment({ id: appointmentId })
	)
}

export function useConfirmRenExtensionCashPaymentMutation(appointmentId: string) {
	return useRenExtensionPaymentMutation(appointmentId, () =>
		(orpcClient as any).appointment.confirmRenExtensionCashPayment({ id: appointmentId })
	)
}

export function useRejectRenExtensionCashPaymentMutation(appointmentId: string) {
	return useRenExtensionPaymentMutation(appointmentId, () =>
		(orpcClient as any).appointment.rejectRenExtensionCashPayment({ id: appointmentId })
	)
}

export function useCreateRenExtensionExternalPaymentMutation(appointmentId: string) {
	return useRenExtensionPaymentMutation(appointmentId, () =>
		(orpcClient as any).appointment.createRenExtensionExternalPayment({ id: appointmentId })
	)
}

export function useSubmitRenExtensionExternalProofMutation(appointmentId: string) {
	return useRenExtensionPaymentMutation(
		appointmentId,
		(input: { proofFileObjectId: string; referenceNo: string }) =>
			(orpcClient as any).appointment.submitRenExtensionExternalProof({
				id: appointmentId,
				proofFileObjectId: input.proofFileObjectId,
				referenceNo: input.referenceNo,
			})
	)
}

export function useConfirmRenExtensionExternalPaymentMutation(appointmentId: string) {
	return useRenExtensionPaymentMutation(appointmentId, () =>
		(orpcClient as any).appointment.confirmRenExtensionExternalPayment({ id: appointmentId })
	)
}

export function useRejectRenExtensionExternalPaymentMutation(appointmentId: string) {
	return useRenExtensionPaymentMutation(appointmentId, (input: { reason: string }) =>
		(orpcClient as any).appointment.rejectRenExtensionExternalPayment({
			id: appointmentId,
			reason: input.reason,
		})
	)
}

export function useMeetingPaymentStatusQuery(
	appointmentId: string | undefined,
	options?: { enabled?: boolean; paymentOptionCode?: string }
) {
	const paymentOptionCode = options?.paymentOptionCode?.trim() || undefined
	const paymentOptionCodeRef = useRef(paymentOptionCode)
	useEffect(() => {
		paymentOptionCodeRef.current = paymentOptionCode
	}, [paymentOptionCode])

	/** Stable key — brand preview must not cancel in-flight TLPE sync. */
	const stableInput = { id: appointmentId ?? "__skip__" }

	return useQuery({
		...api.appointment.getMeetingPaymentStatus.queryOptions({
			input: stableInput,
		}),
		// eslint-disable-next-line @tanstack/query/exhaustive-deps -- stable key; paymentOptionCode read from ref in queryFn
		queryKey: api.appointment.getMeetingPaymentStatus.key({
			input: stableInput,
		}),
		queryFn: async () =>
			(orpcClient as any).appointment.getMeetingPaymentStatus({
				id: appointmentId ?? "__skip__",
				...(paymentOptionCodeRef.current
					? { paymentOptionCode: paymentOptionCodeRef.current }
					: {}),
			}) as Promise<MeetingPaymentStatus>,
		enabled: Boolean(appointmentId) && options?.enabled !== false,
		staleTime: 0,
		refetchOnWindowFocus: true,
		cancelRefetch: false,
		refetchInterval: query => {
			if (query.state.fetchStatus === "fetching") return false
			const data = query.state.data as MeetingPaymentStatus | undefined
			if (!data?.required || data.paid) return false
			const hasActiveCheckout = Boolean(data.checkoutUrl?.trim() || data.qrCode?.trim())
			return hasActiveCheckout ? 5_000 : 8_000
		},
	})
}

export function useMeetingPaymentBrandsQuery(
	appointmentId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery<MeetingPaymentBrands>({
		...api.appointment.listMeetingPaymentBrands.queryOptions({
			input: { id: appointmentId ?? "__skip__" },
		}),
		enabled: Boolean(appointmentId) && options?.enabled !== false,
		staleTime: 60 * 1000,
		retry: 1,
	})
}

export function useCreateMeetingPaymentMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input?: { paymentOptionCode?: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.createMeetingPayment({
				id: appointmentId,
				...(input?.paymentOptionCode ? { paymentOptionCode: input.paymentOptionCode } : {}),
			}) as Promise<CreateMeetingPaymentResult>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.getMeetingPaymentStatus.key({ input: { id: appointmentId } }),
			})
		},
	})
}

export function useSimulateMeetingPaymentMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async () =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.simulateMeetingPayment({
				id: appointmentId,
			}) as Promise<CreateMeetingPaymentResult>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.getMeetingPaymentStatus.key({ input: { id: appointmentId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.getBookingQuotePaymentStatus.key({
					input: { id: appointmentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: appointmentId } }),
			})
		},
	})
}

export function useLinkMeetingDocumentMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			fileObjectId: string
			documentName: string
			documentType: string
			enpDocumentTypeId?: string
			feePhp: number
			feeRemarks?: string
		}) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.linkMeetingDocument({
				id: appointmentId,
				...input,
			}) as Promise<AppointmentAttachment>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: appointmentId } }),
			})
			await invalidateMeetingPaymentQueries(queryClient, appointmentId)
		},
	})
}

export function useUpdateMeetingDocumentFeeMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { fileObjectId: string; feePhp: number; feeRemarks?: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.updateMeetingDocumentFee({
				id: appointmentId,
				fileObjectId: input.fileObjectId,
				feePhp: input.feePhp,
				...(input.feeRemarks ? { feeRemarks: input.feeRemarks } : {}),
			}) as Promise<AppointmentAttachment>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: appointmentId } }),
			})
			await invalidateMeetingPaymentQueries(queryClient, appointmentId)
		},
	})
}

async function invalidateMeetingPaymentQueries(
	queryClient: ReturnType<typeof useQueryClient>,
	appointmentId: string
) {
	await queryClient.invalidateQueries({
		queryKey: api.appointment.getMeetingPaymentStatus.key({ input: { id: appointmentId } }),
	})
}

export function useMeetingRecordingsQuery(appointmentId: string | undefined) {
	const queryClient = useQueryClient()

	useEffect(() => {
		if (!appointmentId) return
		const invalidate = (payload: { appointmentId: string }) => {
			if (payload.appointmentId !== appointmentId) return
			void queryClient.invalidateQueries({
				queryKey: api.appointment.listMeetingRecordings.key({ input: { id: appointmentId } }),
			})
		}
		const offAdded = subscribeQlegalEvent("appointments:meeting-recording-added", invalidate)
		const offRemoved = subscribeQlegalEvent("appointments:meeting-recording-removed", invalidate)
		return () => {
			offAdded()
			offRemoved()
		}
	}, [appointmentId, queryClient])

	return useQuery({
		...api.appointment.listMeetingRecordings.queryOptions({
			input: { id: appointmentId ?? "__skip__" },
		}),
		enabled: Boolean(appointmentId),
		staleTime: 15 * 1000,
		retry: 1,
	})
}

export function useLinkMeetingRecordingMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { fileObjectId: string; fileName: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.linkMeetingRecording({
				id: appointmentId,
				...input,
			}) as Promise<MeetingRecording>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listMeetingRecordings.key({ input: { id: appointmentId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAllMeetingRecordings.key({ input: {} }),
			})
		},
	})
}

export function useDeleteMeetingRecordingMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { fileObjectId: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.deleteMeetingRecording({
				id: appointmentId,
				fileObjectId: input.fileObjectId,
			}) as Promise<{ ok: boolean }>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listMeetingRecordings.key({ input: { id: appointmentId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAllMeetingRecordings.key({ input: {} }),
			})
		},
	})
}

export function useDeleteMeetingDocumentMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { fileObjectId: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.deleteMeetingDocument({
				id: appointmentId,
				fileObjectId: input.fileObjectId,
			}) as Promise<{ ok: true; fileObjectId: string }>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: appointmentId } }),
			})
			await invalidateMeetingPaymentQueries(queryClient, appointmentId)
		},
	})
}

export function useCreateMeetingDocumentProjectMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { fileObjectId: string; feePhp?: number; feeRemarks?: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.createMeetingDocumentProject({
				id: appointmentId,
				fileObjectId: input.fileObjectId,
				...(input.feePhp !== undefined ? { feePhp: input.feePhp } : {}),
				...(input.feeRemarks ? { feeRemarks: input.feeRemarks } : {}),
			}) as Promise<AppointmentAttachment>,
		onSuccess: (data, variables) => {
			queryClient.setQueryData(
				api.appointment.listAttachments.queryKey({ input: { id: appointmentId } }),
				(prev: AppointmentAttachment[] | undefined) =>
					prev?.map(a =>
						a.fileObjectId === data.fileObjectId || a.fileObjectId === variables.fileObjectId
							? data
							: a
					)
			)
			void Promise.all([
				queryClient.invalidateQueries({
					queryKey: api.appointment.listAttachments.key({ input: { id: appointmentId } }),
				}),
				queryClient.invalidateQueries({
					queryKey: api.session.listMeetingDocumentSigners.key({
						input: { meetingId: appointmentId, documentId: variables.fileObjectId },
					}),
				}),
				queryClient.invalidateQueries({
					queryKey: api.session.listMeetingDocumentSignerAssignments.key({
						input: { meetingId: appointmentId, documentId: variables.fileObjectId },
					}),
				}),
			])
		},
	})
}

/**
 * Multipart upload for the principal/client during a live meeting. The file is uploaded
 * directly into the ENP's sub-org and linked to the appointment without provisioning a
 * DocOnChain project — the ENP must create the signing project later.
 */
export function usePrincipalMeetingDocumentUploadMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			file: File
			documentName: string
			documentType: string
			enpDocumentTypeId?: string
		}) =>
			uploadPrincipalMeetingDocumentFile({
				file: input.file,
				appointmentId,
				documentName: input.documentName,
				documentType: input.documentType,
				enpDocumentTypeId: input.enpDocumentTypeId,
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: appointmentId } }),
			})
		},
	})
}

export function useMeetingSignerParticipantsQuery(
	meetingId: string | undefined,
	documentId?: string
) {
	return useQuery({
		...api.session.listMeetingSignerParticipants.queryOptions({
			input: {
				meetingId: meetingId ?? "__skip__",
				documentId,
			},
		}),
		enabled: Boolean(meetingId),
		staleTime: 5 * 1000,
	})
}

export function useListMeetingDocumentSignerAssignmentsQuery(
	meetingId: string | undefined,
	documentId: string | undefined
) {
	return useQuery({
		...api.session.listMeetingDocumentSignerAssignments.queryOptions({
			input: {
				meetingId: meetingId ?? "__skip__",
				documentId: documentId ?? "__skip__",
			},
		}),
		enabled: Boolean(meetingId && documentId),
		staleTime: 10 * 1000,
	})
}

const NOTARY_PRESENCE_POLL_MS = 5_000
/** How often an invited signer's page re-reads the signer list until the notary assigns them. */
export const SIGNER_ASSIGNMENT_POLL_MS = 10_000

function listsSigner(data: unknown, userId: string): boolean {
	const signers = (data as ListMeetingDocumentSignersResult | undefined)?.signers
	return Boolean(signers?.some(signer => signer.userId === userId))
}

/**
 * One notary-presence poll per live session instead of one per document (PR #1296 Q1).
 *
 * `notaryPresent` is a meeting-level fact (is the ENP connected), returned inside each
 * document's signers list. This polls the signers list of a single qsign document every
 * NOTARY_PRESENCE_POLL_MS while the server says the ENP is absent, and exposes that one
 * value to the session through SessionNotaryPresenceProvider. Nothing is copied into other
 * documents' cached signer lists (PR #1296 m2), so a document cached later reads the same
 * value, and a slow poll response cannot spread into sibling caches.
 */
export type SessionNotaryPresence = {
	/** Shared poll is running for this viewer (non-ENP, video session, a qsign document exists). */
	active: boolean
	/** `undefined` until the polled signers list has loaded, or when the poll is inactive. */
	notaryPresent: boolean | undefined
}

export function useSharedNotaryPresencePoll(args: {
	meetingId: string | undefined
	/** A qsign document of this meeting whose signers list carries `notaryPresent`. */
	documentId: string | undefined
	enabled: boolean
}): SessionNotaryPresence {
	const { meetingId, documentId } = args
	const active = Boolean(args.enabled && meetingId && documentId)
	const q = useListMeetingDocumentSignersQuery(
		active ? meetingId : undefined,
		active ? documentId : undefined,
		{ pollNotaryPresence: active }
	)
	const notaryPresent = active
		? (q.data as ListMeetingDocumentSignersResult | undefined)?.notaryPresent
		: undefined
	return useMemo(() => ({ active, notaryPresent }), [active, notaryPresent])
}

const SessionNotaryPresenceContext = createContext<SessionNotaryPresence | null>(null)

/** Provides the session's shared notary-presence value to the document cards below. */
export function SessionNotaryPresenceProvider({
	value,
	children,
}: {
	value: SessionNotaryPresence
	children: ReactNode
}) {
	return createElement(SessionNotaryPresenceContext.Provider, { value }, children)
}

/**
 * Notary presence for a document card. Inside a live session whose shared poll is active, this
 * is the shared session-level value; otherwise (pages outside the session, ENP, in-person) it
 * is the card's own signers list value.
 */
export function useSessionNotaryPresence(
	ownNotaryPresent: boolean | undefined
): boolean | undefined {
	const shared = useContext(SessionNotaryPresenceContext)
	if (shared?.active && shared.notaryPresent !== undefined) return shared.notaryPresent
	return ownNotaryPresent
}

/**
 * Re-reads every signers list of a meeting (all documents). Used when LiveKit reports the
 * ENP joining or leaving, so the notary-presence gate updates without waiting for a poll.
 */
export function useRefetchMeetingSigners(meetingId: string | undefined) {
	const queryClient = useQueryClient()
	return useCallback(() => {
		if (!meetingId) return
		void queryClient.invalidateQueries({
			queryKey: api.session.listMeetingDocumentSigners.key({ input: { meetingId } }),
		})
	}, [meetingId, queryClient])
}

export function useListMeetingDocumentSignersQuery(
	meetingId: string | undefined,
	documentId: string | undefined,
	options?: {
		pollWhileSigning?: boolean
		/**
		 * Non-notary signers: re-read while the server reports the meeting's ENP is not
		 * connected, so signing unlocks when they join and locks again if they leave.
		 */
		pollNotaryPresence?: boolean
		/**
		 * Invited signers: re-read until this user appears in the signer list, so a page opened
		 * before the notary assigns them updates on its own.
		 */
		pollUntilSignerUserId?: string | null
	}
) {
	// DocOnChain status arrives on the completed webhook, which fetches the sealed file and
	// pushes session:meeting-signing-updated. The short refresh below only rereads our database
	// while that file is still being saved. awaitDoconchainSync was a GET /my/projects every 15 seconds.
	void options?.pollWhileSigning

	const syncedQ = useQuery({
		...api.session.listMeetingDocumentSigners.queryOptions({
			input: {
				meetingId: meetingId ?? "__skip__",
				documentId: documentId ?? "__skip__",
			},
		}),
		enabled: Boolean(meetingId && documentId),
		staleTime: 5 * 1000,
		refetchOnMount: "always",
		refetchInterval: query => {
			const data = query.state.data as
				| {
						completed?: boolean
						doconchainProjectUuid?: string | null
						notarizedStoredInDb?: boolean
						notarizedPdfReady?: boolean
						signingMode?: string
				  }
				| undefined
			if (
				options?.pollNotaryPresence &&
				(data as { notaryPresent?: boolean; signingProvider?: string | null } | undefined)
					?.signingProvider === "qsign" &&
				(data as { notaryPresent?: boolean } | undefined)?.notaryPresent === false
			) {
				return NOTARY_PRESENCE_POLL_MS
			}
			const awaitedSigner = options?.pollUntilSignerUserId
			if (awaitedSigner && !listsSigner(data, awaitedSigner)) return SIGNER_ASSIGNMENT_POLL_MS
			if (!data?.doconchainProjectUuid) return false
			if ((data as { doconchainDeclined?: boolean }).doconchainDeclined) return false
			// Database read only — keep polling until vault storage is reported (live and
			// pre_signed). View stays clickable with the 10s Pending cooldown before that.
			if (data.completed && !data.notarizedStoredInDb) return 4_000
			return false
		},
	})

	return syncedQ
}

/**
 * The appointment documents that list `userId` as a signer, in `documentIds` order, with the
 * ones they still have to sign first. Each document's signer list is re-read every 10 s until
 * the user appears on it, so a page opened before the notary assigns them picks it up.
 */
export function useViewerAssignedMeetingDocuments(args: {
	appointmentId: string | undefined
	documentIds: readonly string[]
	userId: string | null | undefined
	enabled: boolean
}): { documentIds: string[]; loading: boolean } {
	const { appointmentId, userId } = args
	const active = Boolean(args.enabled && appointmentId && userId)
	const ids = active ? args.documentIds : []
	const queries = useQueries({
		queries: ids.map(documentId => ({
			...api.session.listMeetingDocumentSigners.queryOptions({
				input: { meetingId: appointmentId, documentId },
			}),
			staleTime: 5_000,
			refetchInterval: (query: { state: { data: unknown } }) =>
				userId && listsSigner(query.state.data, userId) ? false : SIGNER_ASSIGNMENT_POLL_MS,
		})),
	})
	const pending: string[] = []
	const signed: string[] = []
	ids.forEach((documentId, index) => {
		const data = queries[index]?.data as ListMeetingDocumentSignersResult | undefined
		const mine = data?.signers?.filter(signer => signer.userId === userId) ?? []
		if (mine.length === 0) return
		if (mine.every(signer => signer.status === "signed")) signed.push(documentId)
		else pending.push(documentId)
	})
	return {
		documentIds: [...pending, ...signed],
		loading: queries.some(query => query.isPending),
	}
}

/** ENP government ID images for in-meeting document preview (participants only). */
export function useMeetingEnpKycIdQuery(
	meetingId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery<MeetingEnpKycId>({
		...api.session.getMeetingEnpKycId.queryOptions({
			input: { meetingId: meetingId ?? "__skip__" },
		}),
		enabled: Boolean(meetingId) && (options?.enabled ?? true),
		staleTime: 60_000,
	})
}

/** Client government ID images for ENP in-meeting document preview (ENP/secretary only). */
export function useMeetingClientKycIdQuery(
	meetingId: string | undefined,
	documentId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery<MeetingClientKycId>({
		...api.session.getMeetingClientKycId.queryOptions({
			input: {
				meetingId: meetingId ?? "__skip__",
				documentId: documentId ?? "__skip__",
			},
		}),
		enabled: Boolean(meetingId) && Boolean(documentId) && (options?.enabled ?? true),
		staleTime: 60_000,
	})
}

/** Refetch meeting signer status immediately when a participant finishes signing. */
export function useMeetingSigningUpdatedSync(
	meetingId: string | undefined,
	documentId: string | undefined,
	options?: { enabled?: boolean; onUpdated?: () => void }
) {
	const queryClient = useQueryClient()
	const enabled = options?.enabled !== false
	const onUpdated = options?.onUpdated

	useEffect(() => {
		if (!enabled || !meetingId) return undefined

		const off = subscribeQlegalEvent("session:meeting-signing-updated", event => {
			if (event.appointmentId !== meetingId) return
			if (documentId && event.documentFileObjectId && event.documentFileObjectId !== documentId) {
				return
			}

			if (documentId) {
				void queryClient.invalidateQueries({
					queryKey: api.session.listMeetingDocumentSigners.key({
						input: { meetingId, documentId },
					}),
				})
				void queryClient.invalidateQueries({
					queryKey: api.session.listMeetingDocumentSignerAssignments.key({
						input: { meetingId, documentId },
					}),
				})
			} else {
				void queryClient.invalidateQueries({ queryKey: api.session.key() })
			}

			onUpdated?.()
		})

		return () => off()
	}, [documentId, enabled, meetingId, onUpdated, queryClient])
}

export function useSetMeetingDocumentSignersMutation(meetingId: string, documentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			signers: {
				userId: string
				role: "notary" | "principal" | "witness"
				appearanceMode?: "in_person" | "remote"
			}[]
		}) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.setMeetingDocumentSigners({
				meetingId,
				documentId,
				signers: input.signers,
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSignerAssignments.key({
					input: { meetingId, documentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSigners.key({
					input: { meetingId, documentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: meetingId } }),
			})
		},
	})
}

export function useReorderMeetingDocumentSignersMutation(meetingId: string, documentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { pendingSignerUserIds: string[] }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.reorderMeetingDocumentSigners({
				meetingId,
				documentId,
				pendingSignerUserIds: input.pendingSignerUserIds,
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSignerAssignments.key({
					input: { meetingId, documentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSigners.key({
					input: { meetingId, documentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: meetingId } }),
			})
		},
	})
}

export function useRestartMeetingDocumentSigningMutation(meetingId: string, documentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async () =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.restartMeetingDocumentSigning({
				meetingId,
				documentId,
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSignerAssignments.key({
					input: { meetingId, documentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSigners.key({
					input: { meetingId, documentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: meetingId } }),
			})
		},
	})
}

export function useMeetingEnbSigningStatusQuery(
	meetingId: string | undefined,
	options?: {
		enabled?: boolean
		refetchInterval?: number | false | ((query: Query) => number | false | undefined)
	}
) {
	const socketConnected = useQlegalSocketConnected()

	return useQuery({
		...api.session.getMeetingEnbSigningStatus.queryOptions({
			input: { meetingId: meetingId ?? "__skip__" },
		}),
		enabled: Boolean(meetingId) && options?.enabled !== false,
		staleTime: 5 * 1000,
		refetchInterval:
			options?.refetchInterval !== undefined
				? options.refetchInterval
				: query => {
						const data = query.state.data as MeetingEnbSigningStatus | undefined
						// Sealed-PDF publish window: signing is done but ending stays blocked until the
						// notarized PDF is stored. Poll so End session enables even if the webhook-driven
						// ws event is missed.
						if (data?.canEndSession === false && data.status !== "not_started") return 5_000
						if (socketConnected) return false
						if (data?.status === "active" && data.pendingCount > 0) return 5_000
						return false
					},
	})
}

export function useMeetingEnbSignatureRequestsQuery(
	meetingId: string | undefined,
	options?: { enabled?: boolean }
) {
	const socketConnected = useQlegalSocketConnected()

	return useQuery({
		...api.session.listMeetingEnbSignatureRequests.queryOptions({
			input: { meetingId: meetingId ?? "__skip__" },
		}),
		enabled: Boolean(meetingId) && options?.enabled !== false,
		staleTime: 5 * 1000,
		refetchInterval: query => {
			if (socketConnected) return false
			const data = query.state.data as MeetingEnbSignatureRequest[] | undefined
			if (!data?.length) return false
			if (data.some(r => r.status === "pending")) return 5_000
			return false
		},
	})
}

export function useSigningScreenShareStatusQuery(
	input: SigningScreenShareGateInput | null,
	enabled = true
) {
	return useQuery({
		...api.appointment.getSigningScreenShareStatus.queryOptions({
			input: input
				? {
						id: input.appointmentId,
						targetKind: input.targetKind,
						targetId: input.targetId,
						signerRole: input.signerRole,
					}
				: {
						id: "__skip__",
						targetKind: "document",
						targetId: "__skip__",
						signerRole: "principal",
					},
		}),
		enabled: Boolean(enabled && input),
		staleTime: 5_000,
	})
}

export function useAcknowledgeSigningScreenShareMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: Omit<SigningScreenShareGateInput, "appointmentId">) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.acknowledgeSigningScreenShare({
				id: appointmentId,
				targetKind: input.targetKind,
				targetId: input.targetId,
				signerRole: input.signerRole,
				screenShareActive: true,
			}) as Promise<SigningScreenShareStatus>,
		onSuccess: async (_data, input) => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.getSigningScreenShareStatus.key({
					input: {
						id: appointmentId,
						targetKind: input.targetKind,
						targetId: input.targetId,
						signerRole: input.signerRole,
					},
				}),
			})
		},
	})
}

export function useStartMeetingEnbSigningMutation(meetingId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async () =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.startMeetingEnbSigning({
				meetingId,
			}) as Promise<MeetingEnbSigningStatus>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.session.getMeetingEnbSigningStatus.key({ input: { meetingId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingEnbSignatureRequests.key({ input: { meetingId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: meetingId } }),
			})
		},
	})
}

export function useSignMeetingEnbEntryMutation(meetingId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			requestId: string
			signatureAcknowledgment: string
			signatureImageData?: string
		}) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.signMeetingEnbEntry({
				meetingId,
				requestId: input.requestId,
				signatureAcknowledgment: input.signatureAcknowledgment,
				...(input.signatureImageData ? { signatureImageData: input.signatureImageData } : {}),
			}) as Promise<{ ok: boolean; status: MeetingEnbSigningStatus }>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.session.getMeetingEnbSigningStatus.key({ input: { meetingId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingEnbSignatureRequests.key({ input: { meetingId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: meetingId } }),
			})
		},
	})
}

export type { AppointmentAttachment }
