import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	CtcPaymentStatus,
	MeetingPaymentBrands,
	CreateCtcPaymentResult,
	EnbAccessRequest,
	EnbEntryLookupResult,
	LookupEnbEntryForAccess,
	SubmitVirtualEnbAccessRequest,
	GrantedEnbScopedEntry,
	ViewGrantedEnbResult,
} from "@repo/contracts"

import { orpc, orpcClient } from "@/services/orpc/client"
import { useRouter, useSearchParams } from "next/navigation"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

const PAYMENT_LIVE_SYNC_MS = 1_000
const PAYMENT_CONFIRMING_SYNC_MS = 500
const PAYMENT_RETURN_BURST_DELAYS_MS = [0, 300, 600, 1_000, 1_500, 2_500, 4_000, 6_000, 9_000, 12_000] as const

function sleep(ms: number) {
	return new Promise<void>(resolve => {
		window.setTimeout(resolve, ms)
	})
}

function isQueryCancelledError(error: unknown): boolean {
	return (
		error instanceof Error &&
		(error.name === "CancelledError" || /cancelled/i.test(error.message))
	)
}

async function fetchQuerySafe<T>(
	queryClient: ReturnType<typeof useQueryClient>,
	options: Parameters<ReturnType<typeof useQueryClient>["fetchQuery"]>[0]
): Promise<T | undefined> {
	try {
		return (await queryClient.fetchQuery(options)) as T
	} catch (error) {
		if (isQueryCancelledError(error)) return undefined
		throw error
	}
}

async function refreshEnbAccessListWithPaymentSync(
	queryClient: ReturnType<typeof useQueryClient>
): Promise<EnbAccessRequest[] | undefined> {
	return fetchQuerySafe<EnbAccessRequest[]>(queryClient, {
		...api.enbAccess.listMyRequests.queryOptions(),
		staleTime: 0,
	})
}

async function syncEnbAccessPaymentUntilPaid(
	queryClient: ReturnType<typeof useQueryClient>,
	requestId: string,
	isCancelled?: () => boolean
): Promise<boolean> {
	for (const delay of PAYMENT_RETURN_BURST_DELAYS_MS) {
		if (isCancelled?.()) return false
		if (delay > 0) await sleep(delay)
		if (isCancelled?.()) return false
		const rows = await refreshEnbAccessListWithPaymentSync(queryClient)
		if (rows?.find(row => row.id === requestId)?.ctcPaymentStatus === "succeeded") {
			return true
		}
	}
	return false
}

export function useEnbAccessMyRequestsQuery(enabled = true, confirmingPayment = false) {
	return useQuery<EnbAccessRequest[]>({
		...api.enbAccess.listMyRequests.queryOptions({
			staleTime: 0,
			refetchOnWindowFocus: true,
			refetchOnMount: "always",
		}),
		enabled,
		refetchIntervalInBackground: true,
		refetchInterval: query => {
			const rows = query.state.data as EnbAccessRequest[] | undefined
			const hasUnpaidOnline = rows?.some(
				row =>
					row.requesterPaymentMethod === "online" &&
					row.outcome === "pending" &&
					row.ctcPaymentStatus !== "succeeded"
			)
			if (!hasUnpaidOnline && !confirmingPayment) return false
			return confirmingPayment ? PAYMENT_CONFIRMING_SYNC_MS : PAYMENT_LIVE_SYNC_MS
		},
	})
}

function unpaidPaymentPollMs(data: CtcPaymentStatus | undefined): number | false {
	if (!data || data.paid) return false
	const hasActiveCheckout = Boolean(data.checkoutUrl?.trim() || data.qrCode?.trim())
	return hasActiveCheckout ? 800 : PAYMENT_LIVE_SYNC_MS
}

export function useLookupEnbEntryMutation() {
	return useMutation({
		mutationFn: async (input: LookupEnbEntryForAccess) => {
			const result = await (orpcClient as any).enbAccess.lookupEntry(input)
			return result as EnbEntryLookupResult
		},
	})
}

export function useSubmitVirtualEnbAccessMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SubmitVirtualEnbAccessRequest) => {
			const result = await (orpcClient as any).enbAccess.submitVirtualRequest(input)
			return result as EnbAccessRequest
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
			await queryClient.invalidateQueries({
				queryKey: api.registry.listEnbAccessRequests.key(),
			})
		},
	})
}

export function useEnbAccessPaymentStatusQuery(requestId: string | undefined) {
	return useQuery({
		...api.enbAccess.getPaymentStatus.queryOptions({
			input: { requestId: requestId ?? "__skip__" },
		}),
		enabled: Boolean(requestId),
		staleTime: 0,
		refetchOnWindowFocus: true,
		refetchIntervalInBackground: true,
		refetchInterval: query => unpaidPaymentPollMs(query.state.data as CtcPaymentStatus | undefined),
	})
}

/** After AltPayNet redirects back to /enb-access?payment=return&requestId=… */
export function useEnbAccessPaymentReturnFromAltPayNet(
	onSynced?: (requestId: string, paid: boolean) => void
) {
	const queryClient = useQueryClient()
	const router = useRouter()
	const searchParams = useSearchParams()
	const returnRequestId = searchParams.get("requestId")?.trim() ?? ""
	const isPaymentReturn = searchParams.get("payment") === "return" && Boolean(returnRequestId)
	const [confirmingRequestId, setConfirmingRequestId] = React.useState<string | null>(null)
	const onSyncedRef = React.useRef(onSynced)
	onSyncedRef.current = onSynced
	const handledReturnRef = React.useRef<string | null>(null)

	React.useEffect(() => {
		if (!isPaymentReturn) {
			handledReturnRef.current = null
			return
		}
		if (handledReturnRef.current === returnRequestId) return

		handledReturnRef.current = returnRequestId
		setConfirmingRequestId(prev => (prev === returnRequestId ? prev : returnRequestId))

		let cancelled = false
		void (async () => {
			try {
				const paid = await syncEnbAccessPaymentUntilPaid(
					queryClient,
					returnRequestId,
					() => cancelled
				)
				if (cancelled) return
				onSyncedRef.current?.(returnRequestId, paid)
				router.replace("/enb-access", { scroll: false })
			} catch (error) {
				if (!isQueryCancelledError(error)) throw error
			}
		})()

		return () => {
			cancelled = true
		}
	}, [isPaymentReturn, queryClient, returnRequestId, router])

	const clearConfirmingRequestId = React.useCallback(() => {
		setConfirmingRequestId(null)
	}, [])

	return { confirmingRequestId, clearConfirmingRequestId }
}

export function useEnbAccessPaymentBrandsQuery(requestId: string | undefined) {
	return useQuery<MeetingPaymentBrands>({
		...api.enbAccess.listPaymentBrands.queryOptions({
			input: { requestId: requestId ?? "__skip__" },
		}),
		enabled: Boolean(requestId),
		staleTime: 60 * 1000,
	})
}

export function useCreateEnbAccessPaymentMutation(requestId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (input?: { paymentOptionCode?: string }) =>
			(orpcClient as any).enbAccess.createPayment({
				requestId,
				paymentOptionCode: input?.paymentOptionCode,
			}) as Promise<CreateCtcPaymentResult>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.enbAccess.getPaymentStatus.key({ input: { requestId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
		},
	})
}

export function useSimulateEnbAccessPaymentMutation(requestId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: () => (orpcClient as any).enbAccess.simulatePayment({ requestId }) as Promise<CtcPaymentStatus>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.enbAccess.getPaymentStatus.key({ input: { requestId } }),
			})
			await queryClient.invalidateQueries({ queryKey: api.enbAccess.listMyRequests.key() })
		},
	})
}

export function useViewGrantedEnbEntryMutation() {
	return useMutation({
		mutationFn: async (requestId: string) => {
			const result = await (orpcClient as any).enbAccess.viewGrantedEntry({ requestId })
			return result as GrantedEnbScopedEntry
		},
	})
}

export function useViewGrantedEnbQuery(requestId: string | null, page: number, pageSize = 10) {
	return useQuery<ViewGrantedEnbResult>({
		...api.enbAccess.viewGrantedEnb.queryOptions({
			input: {
				requestId: requestId ?? "",
				limit: pageSize,
				offset: (page - 1) * pageSize,
			},
			enabled: Boolean(requestId),
			staleTime: 30 * 1000,
		}),
	})
}
