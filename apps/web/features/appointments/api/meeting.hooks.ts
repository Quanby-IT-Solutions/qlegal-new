import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import * as React from "react"

import type { AppointmentAttachment, SessionChatMessage } from "@repo/contracts"

import { env } from "@/env"
import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
const api = orpc as any

/** Browser DevTools only — Nest logs for the same flows appear in the **backend** terminal, not here. */
function devMeetingObs(tag: string, phase: "request" | "success", detail: Record<string, unknown>): void {
	if (env.NODE_ENV !== "development") return
	// eslint-disable-next-line no-console -- local monitoring for meeting DocOnChain mutations
	console.info(`[${tag}] ${phase}`, detail)
}

let lastMeetingVaultDiagFingerprint = ""

/** Tracks `completed` across polls so we can log the exact response when the chain first completes. */
const prevSignersCompletedByMeetingDoc = new Map<string, boolean>()

/** Why the meeting UI may not show View/Download for the sealed PDF (server resolves URL; browser only sees this payload). */
function logMeetingDocumentSignersVaultDiag(args: {
	meetingId: string | undefined
	documentId: string | undefined
	data: {
		completed: boolean
		notarizedDocumentUrl: string | null
		plotCompletedAt: string | null
		signers: Array<{ sequence: number; role: string; status: string; email?: string }>
		persistedSignerCount?: number
		signedCount?: number
		totalCount?: number
	}
}): void {
	if (typeof window === "undefined") return
	const { meetingId, documentId, data } = args
	const fingerprint = JSON.stringify({
		meetingId,
		documentId,
		completed: data.completed,
		hasUrl: Boolean(data.notarizedDocumentUrl?.trim()),
		signedCount: data.signedCount,
		totalCount: data.totalCount,
		plot: data.plotCompletedAt,
	})
	if (fingerprint === lastMeetingVaultDiagFingerprint) return
	lastMeetingVaultDiagFingerprint = fingerprint
	const url = data.notarizedDocumentUrl?.trim() || null
	const urlForLog =
		url === null
			? null
			: env.NODE_ENV === "production"
				? (() => {
						try {
							return { present: true as const, host: new URL(url).hostname }
						} catch {
							return { present: true as const, host: "?" }
						}
					})()
				: url.length > 120
					? `${url.slice(0, 120)}…`
					: url

	let whyNoVaultUrl: string
	if (!data.completed) {
		whyNoVaultUrl =
			"`completed` is false — not every signer is `signed` yet in the API response, or signers list empty."
	} else if (!url) {
		whyNoVaultUrl =
			"`completed` is true but `notarizedDocumentUrl` is null — Nest could not resolve a vault HTTPS URL for this in-meeting DocOnChain project (list/detail/download, token, or `doconchainProjectUuid`). Search backend logs: `DoconchainAdapterService` / `fetchVaultItemForProject`."
	} else {
		whyNoVaultUrl = "Sealed PDF URL present — View/Download should unlock if this tab has fresh data."
	}

	// eslint-disable-next-line no-console -- intentional operator diagnostics (filter DevTools by `qlegal:meeting-vault`)
	console.info("[qlegal:meeting-vault] listMeetingDocumentSigners response", {
		meetingId,
		documentId,
		completed: data.completed,
		plotCompletedAt: data.plotCompletedAt,
		persistedSignerCount: data.persistedSignerCount,
		signedCount: data.signedCount,
		totalCount: data.totalCount,
		notarizedDocumentUrl: urlForLog,
		signerRows: data.signers.map(s => ({
			sequence: s.sequence,
			role: s.role,
			status: s.status,
			email: s.email ? `${s.email.slice(0, 2)}…@${s.email.split("@")[1] ?? "?"}` : undefined,
		})),
		whyNoVaultUrl,
	})
}

export function useAppointmentAttachmentsQuery(appointmentId: string | undefined) {
	return useQuery({
		...api.appointment.listAttachments.queryOptions({
			input: { id: appointmentId ?? "__skip__" },
		}),
		enabled: Boolean(appointmentId),
		staleTime: 15 * 1000,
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

export function useMeetingSignerParticipantsQuery(meetingId: string | undefined) {
	return useQuery({
		queryKey: ["meeting-signer-participants", meetingId],
		enabled: Boolean(meetingId),
		queryFn: async () =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			((orpcClient as any).session.listMeetingSignerParticipants({ meetingId }) as Promise<
				Array<{ userId: string; displayName: string; email: string; role: "enp" | "client" | "guest_signer" }>
			>),
		staleTime: 30 * 1000,
	})
}

export type MeetingDocumentSignersPayload = {
	signers: Array<{
		email: string
		displayName: string
		sequence: number
		role: "notary" | "principal" | "witness"
		signedAt: string | null
		status: "signed" | "current" | "waiting"
	}>
	persistedSignerCount: number
	signedCount: number
	totalCount: number
	completed: boolean
	plotCompletedAt: string | null
	notarizedDocumentUrl: string | null
}

export function meetingDocumentSignersQueryKey(meetingId: string, documentId: string) {
	return ["meeting-document-signers", meetingId, documentId] as const
}

/** Backend `completed` can lag one poll behind signer rows right after markSigned. */
export function reconcileMeetingSignersCompletedFlag(
	data: MeetingDocumentSignersPayload,
): MeetingDocumentSignersPayload {
	if (data.completed) return data
	const allSigned = data.signers.length > 0 && data.signers.every(s => s.status === "signed")
	if (!allSigned) return data
	return {
		...data,
		completed: true,
		signedCount: data.totalCount,
	}
}

/** Short burst refetches after sign popup closes — avoids waiting for the slow interval poll. */
export async function burstRefetchMeetingDocumentSigners(
	refetch: () => Promise<{ data?: MeetingDocumentSignersPayload | undefined }>,
	until: (d: MeetingDocumentSignersPayload) => boolean,
	delaysMs = [0, 350, 800, 1500, 2600, 4000, 6000],
): Promise<MeetingDocumentSignersPayload | undefined> {
	let last: MeetingDocumentSignersPayload | undefined
	for (let i = 0; i < delaysMs.length; i++) {
		const wait = i === 0 ? 0 : delaysMs[i]! - delaysMs[i - 1]!
		if (wait > 0) await new Promise<void>(resolve => setTimeout(resolve, wait))
		const r = await refetch()
		if (r.data) {
			last = reconcileMeetingSignersCompletedFlag(r.data)
			if (until(last)) return last
		}
	}
	return last
}

async function fetchMeetingDocumentSigners(
	meetingId: string,
	documentId: string,
): Promise<MeetingDocumentSignersPayload> {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
	return (await (orpcClient as any).session.listMeetingDocumentSigners({
		meetingId,
		documentId,
	})) as MeetingDocumentSignersPayload
}

export function useMeetingDocumentSignersQuery(
	meetingId: string | undefined,
	documentId: string | undefined,
	options?: {
		/** Poll every 1.5s while the current user is in the DocOnChain sign popup flow (and until sealed PDF resolves if they were last signer). */
		signFlowActive?: boolean
		staleTime?: number
	}
) {
	const query = useQuery({
		queryKey: meetingDocumentSignersQueryKey(meetingId ?? "", documentId ?? ""),
		enabled: Boolean(meetingId && documentId),
		placeholderData: keepPreviousData,
		refetchInterval: query => {
			if (options?.signFlowActive) return 1_000
			const d = query.state.data as MeetingDocumentSignersPayload | undefined
			const reconciled = d ? reconcileMeetingSignersCompletedFlag(d) : undefined
			// Other participants never run ENP mutations in this tab, so they do not get query invalidations.
			// Until `completed` is true, Nest skips DocOnChain vault work — cheap to poll so clients see plot/sign progress.
			if (reconciled && (reconciled.persistedSignerCount ?? 0) > 0 && !reconciled.completed) return 2_000
			// All signed but sealed PDF still resolving on DocOnChain — poll often so View/Download appear without refresh.
			if (reconciled?.completed && !reconciled.notarizedDocumentUrl?.trim()) return 2_000
			return false
		},
		refetchOnWindowFocus: query => {
			const d = query.state.data as MeetingDocumentSignersPayload | undefined
			// Avoid refocus storms that each trigger vault work on the backend.
			return !(d?.completed && d.notarizedDocumentUrl?.trim())
		},
		/** Short while signing; longer once done so refresh is not blocked on DocOnChain vault scans. */
		staleTime:
			options?.staleTime ??
			((query: { state: { data?: MeetingDocumentSignersPayload } }) => {
				const d = query.state.data ? reconcileMeetingSignersCompletedFlag(query.state.data) : undefined
				if (d?.completed && d.notarizedDocumentUrl?.trim()) return 60_000
				if (d?.completed) return 1_000
				if ((d?.persistedSignerCount ?? 0) > 0) return 1_000
				return 3_000
			}),
		queryFn: async () => {
			const docKey = `${meetingId ?? ""}::${documentId ?? ""}`
			// eslint-disable-next-line no-console -- operator diagnostics (filter: qlegal:meeting-vault)
			console.info("[qlegal:meeting-vault] fetching listMeetingDocumentSigners", {
				meetingId,
				documentId,
			})
			try {
				const data = await fetchMeetingDocumentSigners(meetingId!, documentId!)
				const reconciled = reconcileMeetingSignersCompletedFlag(data)
				const wasCompleted = prevSignersCompletedByMeetingDoc.get(docKey) ?? false
				if (reconciled.completed && !wasCompleted) {
					// eslint-disable-next-line no-console
					console.info(
						"[qlegal:meeting-vault] SIGNING_CHAIN_JUST_COMPLETED — all signers signed; PDF URL from fast DocOnChain project GET when available",
						{
							meetingId,
							documentId,
							notarizedDocumentUrlPresent: Boolean(reconciled.notarizedDocumentUrl?.trim()),
							signedCount: reconciled.signedCount,
							totalCount: reconciled.totalCount,
							hint:
								"If the PDF shows signatures but no notarial seal, check Nest `[DocOnChain notarized PDF resolved]` — `*_project_get` / paths containing `file-reference-` are often interim; prefer logs ending in `vault_item_download` or `vault_row_url_fields` for sealed output.",
						},
					)
				}
				prevSignersCompletedByMeetingDoc.set(docKey, reconciled.completed)
				logMeetingDocumentSignersVaultDiag({ meetingId, documentId, data: reconciled })
				return reconciled
			} catch (err) {
				// eslint-disable-next-line no-console -- intentional operator diagnostics
				console.warn("[qlegal:meeting-vault] listMeetingDocumentSigners failed", {
					meetingId,
					documentId,
					error: err instanceof Error ? err.message : String(err),
				})
				throw err
			}
		},
	})

	// When the chain first completes, DocOnChain often needs a few seconds before the vault URL is ready.
	const vaultBurstStartedRef = React.useRef(false)
	React.useEffect(() => {
		vaultBurstStartedRef.current = false
	}, [meetingId, documentId])
	const signersCompleted = query.data?.completed
	const signersNotarizedUrl = query.data?.notarizedDocumentUrl?.trim()
	const refetchSigners = query.refetch
	React.useEffect(() => {
		if (!signersCompleted || signersNotarizedUrl) {
			if (signersNotarizedUrl) vaultBurstStartedRef.current = false
			return
		}
		if (vaultBurstStartedRef.current) return
		vaultBurstStartedRef.current = true
		void refetchSigners()
		const timers = [400, 900, 1_600, 2_800, 4_500, 7_000, 10_000].map(ms =>
			setTimeout(() => {
				void refetchSigners()
			}, ms),
		)
		return () => {
			for (const id of timers) clearTimeout(id)
		}
	}, [signersCompleted, signersNotarizedUrl, refetchSigners])

	return query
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
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export function useUploadMeetingDocumentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			meetingId: string
			name: string
			file: string
			mimeType: string
			size: number
			description?: string
			notarizationType: "ACKNOWLEDGMENT" | "AFFIRMATION" | "JURAT" | "SIGNATURE_WITNESSING"
			fees: number
		}) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.uploadMeetingDocument(input) as Promise<{
				fileObjectId: string
				documentName?: string
				notarizationType?: "ACKNOWLEDGMENT" | "AFFIRMATION" | "JURAT" | "SIGNATURE_WITNESSING"
				fees?: number
				sizeBytes?: number
				quicksignProjectId: string | null
				docoChainProjectUuid: string | null
				docoChain: { projectCreated: boolean; pendingManual: boolean }
			}>,
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export function useImportVaultFolderToMeetingMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			meetingId: string
			folderId: string
			notarizationType: "ACKNOWLEDGMENT" | "AFFIRMATION" | "JURAT" | "SIGNATURE_WITNESSING"
			description?: string
			fees: number
			files: Array<{ name: string; path: string; file: string; mimeType: string; size: number }>
		}) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.importVaultFolderToMeeting(input) as Promise<{
				importedCount: number
				skipped: Array<{ name: string; path: string; reason: string }>
				documents: Array<{
					fileObjectId: string
					quicksignProjectId: string | null
					docoChainProjectUuid: string | null
					docoChain: { projectCreated: boolean; pendingManual: boolean }
				}>
				docoChain: { projectCreated: boolean; pendingManual: boolean }
			}>,
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export function useEnsureDocoChainTokenMutation() {
	return useMutation({
		mutationFn: async (input: { meetingId: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			((orpcClient as any).session.ensureDocoChainToken(input) as Promise<{ ready: boolean }>),
	})
}

export function useCreateMeetingDocumentProjectMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { meetingId: string; documentId: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.createDocoChainProject(input) as Promise<{
				fileObjectId: string
				documentName?: string
				notarizationType?: "ACKNOWLEDGMENT" | "AFFIRMATION" | "JURAT" | "SIGNATURE_WITNESSING"
				fees?: number
				sizeBytes?: number
				quicksignProjectId: string | null
				docoChainProjectUuid: string | null
				docoChain: { projectCreated: boolean; pendingManual: boolean }
			}>,
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

export function useGenerateMeetingDocumentSignLinkMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { meetingId: string; documentId: string; signerEmail: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			((orpcClient as any).session.generateDocoChainSignLink(input) as Promise<{ signLink: string }>),
		onSuccess: async (_data, input) => {
			await queryClient.invalidateQueries({
				queryKey: meetingDocumentSignersQueryKey(input.meetingId, input.documentId),
			})
		},
	})
}

export function useGenerateMeetingDocumentPlotLinkMutation() {
	return useMutation({
		mutationFn: async (input: { meetingId: string; documentId: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			((orpcClient as any).session.generateDocoChainPlotLink(input) as Promise<{ plotLink: string }>),
	})
}

export function useMarkDocumentPlottedMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { meetingId: string; documentId: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			((orpcClient as any).session.markMeetingDocumentPlotted(input) as Promise<{ ok: boolean }>),
		onSuccess: async () => {
			await queryClient.invalidateQueries()
		},
	})
}

/** Best-effort after DocOnChain sign window closes — sets meeting_signature_requests to signed for current user. */
export function useMarkSignedForCurrentUserMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { meetingId: string; documentId: string }) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			((orpcClient as any).session.markSignedForCurrentUser(input) as Promise<{ ok: boolean }>),
		onMutate: input => {
			devMeetingObs("meeting-doc-sign", "request", {
				meetingId: input.meetingId,
				documentId: input.documentId,
			})
		},
		onSuccess: async (_data, input) => {
			devMeetingObs("meeting-doc-sign", "success", {
				meetingId: input.meetingId,
				documentId: input.documentId,
			})
			await queryClient.invalidateQueries({
				queryKey: meetingDocumentSignersQueryKey(input.meetingId, input.documentId),
			})
		},
	})
}

export function useAddMeetingDocumentSignerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			meetingId: string
			documentId: string
			email: string
			firstName: string
			lastName: string
			sequence: number
		}) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
			(orpcClient as any).session.addDocoChainProjectSigner(input) as Promise<{ ok: boolean }>,
		onMutate: input => {
			devMeetingObs("meeting-signer", "request", {
				meetingId: input.meetingId,
				documentId: input.documentId,
				sequence: input.sequence,
				email: input.email,
			})
		},
		onSuccess: async (_data, input) => {
			devMeetingObs("meeting-signer", "success", {
				meetingId: input.meetingId,
				documentId: input.documentId,
				sequence: input.sequence,
				email: input.email,
			})
			await queryClient.invalidateQueries()
		},
		onError: (error, input) => {
			if (env.NODE_ENV !== "development") return
			// eslint-disable-next-line no-console -- local monitoring for meeting DocOnChain mutations
			console.warn("[meeting-signer] error", { input, error })
		},
	})
}

export type { AppointmentAttachment }
