import { useEffect, useRef } from "react"
import { useMutation, useQuery, useQueryClient, type Query } from "@tanstack/react-query"

import type {
	AppointmentAttachment,
	CreateMeetingPaymentResult,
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
					| "skipped"
				message?: string | null
				recordingStartedAt?: string | null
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
			}>,
	})
}

export function useSyncMeetingTimeBlockMutation() {
	return useMutation({
		mutationFn: async (appointmentId: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.syncMeetingTimeBlock({
				appointmentId,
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
		mutationFn: async (input: { fileObjectId: string; feePhp: number }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.updateMeetingDocumentFee({
				id: appointmentId,
				fileObjectId: input.fileObjectId,
				feePhp: input.feePhp,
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
		mutationFn: async (input: { fileObjectId: string; feePhp?: number }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).appointment.createMeetingDocumentProject({
				id: appointmentId,
				fileObjectId: input.fileObjectId,
				...(input.feePhp !== undefined ? { feePhp: input.feePhp } : {}),
			}) as Promise<AppointmentAttachment>,
		onSuccess: async (_data, variables) => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listAttachments.key({ input: { id: appointmentId } }),
			})
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSigners.key({
					input: { meetingId: appointmentId, documentId: variables.fileObjectId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.session.listMeetingDocumentSignerAssignments.key({
					input: { meetingId: appointmentId, documentId: variables.fileObjectId },
				}),
			})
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

export function useMeetingSignerParticipantsQuery(meetingId: string | undefined) {
	return useQuery({
		...api.session.listMeetingSignerParticipants.queryOptions({
			input: { meetingId: meetingId ?? "__skip__" },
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

export function useListMeetingDocumentSignersQuery(
	meetingId: string | undefined,
	documentId: string | undefined,
	options?: { pollWhileSigning?: boolean }
) {
	const pollWhileSigning = Boolean(options?.pollWhileSigning)
	// While parties are signing, sync DocOnChain on each fetch — WS alone does not observe
	// external DocOnChain completions until something polls with `awaitDoconchainSync`.
	// Without it the endpoint answers from stored rows and never asks the provider, so a
	// poll could not discover a signature, which is the whole point of polling here. The
	// server throttles the provider read to once every 8s, so asking on every poll costs
	// one vendor call, not one each.
	const awaitDoconchainSync = pollWhileSigning

	return useQuery({
		...api.session.listMeetingDocumentSigners.queryOptions({
			input: {
				meetingId: meetingId ?? "__skip__",
				documentId: documentId ?? "__skip__",
				...(awaitDoconchainSync ? { awaitDoconchainSync: true } : {}),
			},
		}),
		enabled: Boolean(meetingId && documentId),
		staleTime: 5 * 1000,
		refetchOnMount: "always",
		refetchInterval: query => {
			if (!pollWhileSigning) return false
			if (typeof document !== "undefined" && document.visibilityState === "hidden") return false
			const data = query.state.data as
				| {
						completed?: boolean
						plotCompletedAt?: string | null
						doconchainProjectUuid?: string | null
						totalCount?: number
						notarizedPdfReady?: boolean
						signedCount?: number
				  }
				| undefined
			// **No data is not the same as "nothing to poll for"** (`WN-224`). A query in an
			// error state has no data, and this gate used to read that as a reason to stop —
			// so a single failed request switched polling off for good and the card sat there
			// until someone reloaded the page. That is exactly what happened while the signers
			// endpoint was answering 400: the ENP watched a client sign on their phone and the
			// meeting screen never moved, because it had stopped asking minutes earlier.
			//
			// Keep asking, a little slower. The server throttles its own provider read, so a
			// recovering poll costs one vendor call at most every 8s.
			if (!data) return 5_000
			if (!data.doconchainProjectUuid) return false
			if ((data as { doconchainDeclined?: boolean }).doconchainDeclined) return false

			// Polling used to stop entirely while a socket was connected, on the
			// assumption that we would be told. We are not: the signing provider pushes
			// nothing (F-10), and the websocket event is emitted by the very sync that
			// polling triggers. Nobody looked, so nobody announced.
			//
			// The interval is not stretched for a connected socket either. The polling
			// client is the one that *discovers* the change; the socket only relays that
			// discovery to everyone else. Slowing the discoverer slows everyone.
			//
			// Kept over dev's socket-aware variant on merge: that reintroduces the stretch
			// (`socketConnected ? 8_000 : 5_000`) this reasoning rejects, and drops the
			// `totalCount === 0` case, which is the pre-assignment window where the notary
			// has not named signers yet.
			if (data.totalCount === 0) return 10_000
			if (!data.completed) return 4_000
			if (!data.notarizedPdfReady) return 15_000
			return false
		},
		refetchIntervalInBackground: false,
	})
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
	options?: { enabled?: boolean }
) {
	return useQuery<MeetingClientKycId>({
		...api.session.getMeetingClientKycId.queryOptions({
			input: { meetingId: meetingId ?? "__skip__" },
		}),
		enabled: Boolean(meetingId) && (options?.enabled ?? true),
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
				// Also refetch the syncing variant used while parties are still signing.
				void queryClient.invalidateQueries({
					queryKey: api.session.listMeetingDocumentSigners.key({
						input: { meetingId, documentId, awaitDoconchainSync: true },
					}),
				})
				void queryClient.refetchQueries({
					queryKey: api.session.listMeetingDocumentSigners.key({
						input: { meetingId, documentId, awaitDoconchainSync: true },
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
						if (socketConnected) return false
						const data = query.state.data as MeetingEnbSigningStatus | undefined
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
