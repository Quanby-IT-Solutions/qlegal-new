import {
	CancelledError,
	useMutation,
	useQuery,
	useQueryClient,
	type QueryFunctionContext,
} from "@tanstack/react-query"

import type { CreateQuicksignProject, EnpDocumentType, SigningMode } from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

import {
	isIenProjectFetchBlocked,
	prepareIenCancellation,
	refreshQueriesAfterIenCancel,
	rollbackIenCancellation,
	settleIenCancellation,
} from "../lib/refresh-after-ien-cancel"

type QuicksignAddSignerInput = {
	id: string
	firstName: string
	lastName: string
	email: string
	order?: number
}

type QuicksignFinalizeInput = {
	id: string
	clientUserId?: string
	scheduledAt?: string
	durationMinutes?: number
	title?: string
	notarizationType?:
		| "acknowledgment"
		| "jurat"
		| "oath_affirmation"
		| "copy_certification"
		| "signature_witnessing"
		| "inspection_request"
		| "reproduction_request"
	sessionMode?: "remote" | "in_person" | "hybrid"
	notes?: string
	prepareOnly?: boolean
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export function useQuicksignProjectsQuery(options?: { enabled?: boolean }) {
	return useQuery({
		...api.quicksign.list.queryOptions({}),
		staleTime: 30 * 1000,
		enabled: options?.enabled ?? true,
	})
}

export function useInPersonQuicksignSessionsQuery(options?: { enabled?: boolean }) {
	return useQuery({
		...api.quicksign.listInPersonSessions.queryOptions({}),
		staleTime: 30 * 1000,
		enabled: options?.enabled ?? true,
	})
}

export function useCancelInPersonQuicksignSessionMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string; reason: string; reasonCode: string }) =>
			(orpcClient as any).quicksign.cancelInPersonSession(input) as Promise<{
				id: string
				status: "cancelled"
			}>,
		onMutate: input => prepareIenCancellation(queryClient, { projectId: input.id }),
		onError: (_error, _variables, context) => rollbackIenCancellation(queryClient, context),
		onSuccess: async (_data, variables, context) => {
			settleIenCancellation(context, true)
			await refreshQueriesAfterIenCancel(queryClient, { projectId: variables.id })
		},
	})
}

export function useQuicksignProjectQuery(
	projectId: string | null,
	options?: { enabled?: boolean }
) {
	const queryClient = useQueryClient()
	const detailOptions = api.quicksign.get.queryOptions({ input: { id: projectId ?? "" } })
	return useQuery({
		...detailOptions,
		// Read the barrier at fetch time, not only at React render time. An observer can
		// still hold its previous options when mutation/list notifications arrive.
		enabled: () =>
			Boolean(projectId) && !isIenProjectFetchBlocked(projectId) && (options?.enabled ?? true),
		queryFn: (context: QueryFunctionContext) => {
			// Explicit refetch() bypasses enabled, so guard the transport as well. Preserve
			// the original context/signal so cancelQueries aborts an already-running GET.
			if (isIenProjectFetchBlocked(projectId)) {
				// Throwing alone does not reset fetchStatus (and could retry). Use the
				// actual cancellation path to revert the observer to its idle snapshot.
				void queryClient.cancelQueries({ queryKey: context.queryKey, exact: true })
				throw new CancelledError({ revert: true })
			}
			return detailOptions.queryFn(context)
		},
		staleTime: 15 * 1000,
		refetchInterval: query => {
			if (!projectId || isIenProjectFetchBlocked(projectId)) return false
			// A cancelled project answers 409; polling it again only spams the console.
			if (isConflictError(query.state.error)) return false
			if (typeof document !== "undefined" && document.visibilityState === "hidden") return false
			const data = query.state.data as
				| { signingComplete?: boolean; notarizedPdfReady?: boolean }
				| undefined
			if (data?.signingComplete && data.notarizedPdfReady) return false
			// Waiting for sealed PDF — slow poll; backend archives in background.
			if (data?.signingComplete && !data.notarizedPdfReady) return 30_000
			return 15_000
		},
		refetchIntervalInBackground: false,
		retry: (failureCount, error) =>
			!(error instanceof CancelledError) &&
			!isIenProjectFetchBlocked(projectId) &&
			!isConflictError(error) &&
			failureCount < 3,
	})
}

export function useCreateQuicksignProjectMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateQuicksignProject) =>
			(orpcClient as any).quicksign.create(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.listInPersonSessions.key(),
			})
		},
	})
}

export function useMyEnpDocumentTypesQuery() {
	const me = useAuthProfileMeQuery()
	const enpId = me.data?.id ?? null

	return useQuery<EnpDocumentType[]>({
		...api.enpDocumentType.listForEnp.queryOptions({
			input: { enpId: enpId ?? "__none__" },
		}),
		enabled: Boolean(enpId),
		staleTime: 0,
		refetchOnMount: "always",
	})
}

export function useRetryQuicksignDcProjectMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) => (orpcClient as any).quicksign.retryDcProject({ id }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.listInPersonSessions.key(),
			})
		},
	})
}

export function useApplyPresignedQuicksignSealMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) =>
			(orpcClient as any).quicksign.applyPresignedSeal({ id }) as Promise<{
				project: unknown
				viewerUrl: string
			}>,
		onSuccess: async (_data, id) => {
			await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.get.key({ input: { id } }),
			})
		},
	})
}

export function useInitiateQuicksignSigningMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) => (orpcClient as any).quicksign.initiateSigningProject({ id }),
		onSuccess: async (_data, id) => {
			await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.get.key({ input: { id } }),
			})
		},
	})
}

export function useAddQuicksignSignerMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: QuicksignAddSignerInput) =>
			(orpcClient as any).quicksign.addSigner(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.listInPersonSessions.key(),
			})
		},
	})
}

export function useSetQuicksignSigningModeMutation(projectId: string | null) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (signingMode: SigningMode) =>
			(orpcClient as any).quicksign.setSigningMode({
				id: projectId ?? "",
				signingMode,
			}),
		onSuccess: async () => {
			if (!projectId) return
			await Promise.all([
				queryClient.invalidateQueries({
					queryKey: api.quicksign.get.key({ input: { id: projectId } }),
				}),
				queryClient.invalidateQueries({
					queryKey: api.quicksign.listIenAttestations.key({ input: { id: projectId } }),
				}),
				queryClient.invalidateQueries({ queryKey: api.quicksign.key() }),
			])
		},
	})
}

export function useSetQuicksignQuoteSignersMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			id: string
			additionalPrincipals: { firstName: string; lastName: string; email: string }[]
			additionalEnps: { firstName: string; lastName: string; email: string }[]
			witnesses: { firstName: string; lastName: string; email: string }[]
			presignedViewers?: { firstName: string; lastName: string; email: string }[]
		}) =>
			(orpcClient as any).quicksign.setQuoteSigners({
				id: input.id,
				additionalPrincipals: input.additionalPrincipals.map(({ firstName, lastName, email }) => ({
					firstName,
					lastName,
					email,
				})),
				additionalEnps: input.additionalEnps.map(({ firstName, lastName, email }) => ({
					firstName,
					lastName,
					email,
				})),
				witnesses: input.witnesses.map(({ firstName, lastName, email }) => ({
					firstName,
					lastName,
					email,
				})),
				...(input.presignedViewers !== undefined
					? {
							presignedViewers: input.presignedViewers.map(({ firstName, lastName, email }) => ({
								firstName,
								lastName,
								email,
							})),
						}
					: {}),
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.listInPersonSessions.key(),
			})
		},
	})
}

/** @deprecated Use `useSetQuicksignQuoteSignersMutation`. */
export function useSetQuicksignWitnessesMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			id: string
			witnesses: { firstName: string; lastName: string; email: string }[]
		}) =>
			(orpcClient as any).quicksign.setQuoteSigners({
				id: input.id,
				witnesses: input.witnesses.map(({ firstName, lastName, email }) => ({
					firstName,
					lastName,
					email,
				})),
				additionalPrincipals: [],
				additionalEnps: [],
			}),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.listInPersonSessions.key(),
			})
		},
	})
}

export function useFinalizeQuicksignMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: QuicksignFinalizeInput) =>
			(orpcClient as any).quicksign.finalize(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.quicksign.key() })
			await queryClient.invalidateQueries({
				queryKey: api.appointment.listPendingPrincipalIenQuicksign.key(),
			})
			await queryClient.invalidateQueries({
				queryKey: api.quicksign.listInPersonSessions.key(),
			})
		},
	})
}

function isConflictError(error: unknown): boolean {
	const e = error as { code?: unknown; status?: unknown } | null | undefined
	return e?.code === "CONFLICT" || e?.status === 409
}
