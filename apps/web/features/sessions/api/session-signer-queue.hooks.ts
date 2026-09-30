import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { orpc, orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export type SessionSignerQueueStatus =
	| "waiting"
	| "next"
	| "connecting"
	| "in_notarization"
	| "completed"
	| "skipped"
	| "no_show"

export interface SessionSignerQueueEntry {
	id: string
	appointmentId: string
	signerUserId: string
	signerName: string
	queueNumber: number
	status: SessionSignerQueueStatus
	pendingDocumentFileObjectIds: string[]
	joinedWaitingAt: string | null
	calledAt: string | null
	notarizationStartedAt: string | null
	notarizationEndedAt: string | null
}

export interface SessionSignerQueueSnapshot {
	appointmentId: string
	sessionRoomId: string | null
	signerAdmissionMode: "shared_room" | "queued_1to1"
	entries: SessionSignerQueueEntry[]
	currentSignerUserId: string | null
	nextSignerUserId: string | null
}

type SessionApi = {
	session: {
		getSignerQueue: (input: {
			appointmentId: string
		}) => Promise<SessionSignerQueueSnapshot>
		joinSignerWaiting: (input: {
			appointmentId: string
		}) => Promise<SessionSignerQueueSnapshot>
		callNextSigner: (input: {
			appointmentId: string
			idempotencyKey?: string
		}) => Promise<SessionSignerQueueSnapshot>
		markSignerNoShow: (input: {
			appointmentId: string
			signerUserId: string
		}) => Promise<SessionSignerQueueSnapshot>
		skipSigner: (input: {
			appointmentId: string
			signerUserId: string
		}) => Promise<SessionSignerQueueSnapshot>
		confirmSignerConnected: (input: {
			appointmentId: string
		}) => Promise<SessionSignerQueueSnapshot>
	}
}

export function useSessionSignerQueueQuery(appointmentId: string | null, enabled = true) {
	return useQuery<SessionSignerQueueSnapshot>({
		...api.session.getSignerQueue.queryOptions({
			input: { appointmentId: appointmentId ?? "" },
			staleTime: 5 * 1000,
			enabled: Boolean(appointmentId) && enabled,
		}),
	})
}

function invalidateSignerQueue(
	queryClient: ReturnType<typeof useQueryClient>,
	appointmentId: string
) {
	void queryClient.invalidateQueries({
		queryKey: api.session.getSignerQueue.queryOptions({
			input: { appointmentId },
		}).queryKey,
	})
}

export function useJoinSignerWaitingMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { appointmentId: string }) =>
			(orpcClient as SessionApi).session.joinSignerWaiting(input),
		onSuccess: data => invalidateSignerQueue(queryClient, data.appointmentId),
	})
}

export function useCallNextSignerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { appointmentId: string; idempotencyKey?: string }) =>
			(orpcClient as SessionApi).session.callNextSigner(input),
		onSuccess: data => invalidateSignerQueue(queryClient, data.appointmentId),
	})
}

export function useMarkSignerNoShowMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { appointmentId: string; signerUserId: string }) =>
			(orpcClient as SessionApi).session.markSignerNoShow(input),
		onSuccess: data => invalidateSignerQueue(queryClient, data.appointmentId),
	})
}

export function useSkipSignerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { appointmentId: string; signerUserId: string }) =>
			(orpcClient as SessionApi).session.skipSigner(input),
		onSuccess: data => invalidateSignerQueue(queryClient, data.appointmentId),
	})
}

export function useConfirmSignerConnectedMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input: { appointmentId: string }) =>
			(orpcClient as SessionApi).session.confirmSignerConnected(input),
		onSuccess: data => invalidateSignerQueue(queryClient, data.appointmentId),
	})
}
