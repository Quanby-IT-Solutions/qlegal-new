import * as React from "react"
import {
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
	type UseQueryResult,
} from "@tanstack/react-query"

import type {
	AcceptBookingQuote,
	Appointment,
	AppointmentListResponse,
	BookingQuotePaymentStatus,
	ClientSelectableQuotePaymentChannel,
	ConfirmExternalQuotePayment,
	CreateAppointment,
	CreateBookingQuotePaymentResult,
	DecideAppointmentReassignmentInput,
	DeclineBookingQuote,
	DirectorySearchInput,
	ExternalQuotePaymentProofUrl,
	GetMyEnpAvailabilityResult,
	ListAppointmentsInput,
	ListEnpBusyHoldsInput,
	ListEnpBusyHoldsResult,
	ListEnpOpenSlotsInput,
	ListEnpOpenSlotsResult,
	ListMyEnpBusyHoldsInput,
	ListMyEnpBusyHoldsResult,
	ListPendingPrincipalIenQuicksignResponse,
	MeetingPaymentBrands,
	NotaryDirectoryEntry,
	RejectExternalQuotePayment,
	RescheduleConsultation,
	RescheduleIenSignerSlots,
	RescheduleRenSignerSlots,
	SendBookingQuote,
	SetQuotePaymentDeadline,
	SetQuotePaymentDeadlineResult,
	SubmitExternalQuotePayment,
	UpdateMyEnpAvailability,
} from "@repo/contracts"

import { useTlpePaymentReturnRefetch } from "@/core/hooks/use-tlpe-payment-return"
import { TLPE_UNPAID_LIST_POLL_MS, unpaidTlpePaymentPollMs } from "@/core/lib/tlpe-payment-poll"
import {
	readLastTlpeCheckoutAppointmentId,
	resolveTlpeTransactionIdForAppointment,
} from "@/core/lib/tlpe-transaction-id"
import { orpc, orpcClient } from "@/services/orpc/client"
import { subscribeQlegalEvent, useQlegalSocketConnected } from "@/services/ws/ws-client"
import {
	prepareIenCancellation,
	refreshQueriesAfterIenCancel,
	rollbackIenCancellation,
	settleIenCancellation,
} from "@/features/quicksign/lib/refresh-after-ien-cancel"
import {
	appointmentDetailRefetchInterval,
	appointmentListNeedsStartWindowPoll,
	appointmentStartWindowRefetchInterval,
} from "@/features/appointments/lib/appointment-start-window-poll"
import { useRefetchOnSocketReconnect } from "@/features/realtime/hooks/use-refetch-on-socket-reconnect"
import { shouldApplyRealtimeEvent } from "@/features/realtime/lib/realtime-event-guard"

/** OpenAPI client typing is looser than the contract router; keep calls runtime-safe. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export const APPOINTMENTS_PAGE_SIZE = 10

/** Max page size allowed by `PaginationInputSchema` (`limit` max 100). */
export const APPOINTMENTS_LIST_MAX_PAGE_SIZE = 100

export function useAppointmentsQuery(input: Partial<ListAppointmentsInput> = {}) {
	const page = input.page ?? 1
	const limit = input.limit ?? APPOINTMENTS_PAGE_SIZE
	const status = input.status
	const excludeInPersonQuicksign = input.excludeInPersonQuicksign
	const includeDocumentReviewQuoteStaging = input.includeDocumentReviewQuoteStaging
	const asPrincipal = input.asPrincipal
	const order = input.order
	const socketConnected = useQlegalSocketConnected()

	return useQuery({
		...api.appointment.list.queryOptions({
			input: {
				page,
				limit,
				...(status ? { status } : {}),
				...(excludeInPersonQuicksign ? { excludeInPersonQuicksign } : {}),
				...(includeDocumentReviewQuoteStaging ? { includeDocumentReviewQuoteStaging } : {}),
				...(asPrincipal ? { asPrincipal } : {}),
				...(order ? { order } : {}),
			},
			// Short stale window + poll: when the notary confirms or starts the session, the client list must refresh quickly or "Join meeting" stays hidden.
			staleTime: 5 * 1000,
			refetchOnWindowFocus: true,
		}),
		refetchInterval: query => {
			if (status === "quote_sent") return TLPE_UNPAID_LIST_POLL_MS
			const items = selectAppointmentList(query.state.data)?.items
			return appointmentStartWindowRefetchInterval(
				appointmentListNeedsStartWindowPoll(items),
				socketConnected
			)
		},
		refetchIntervalInBackground: false,
	})
}

/**
 * Calendar needs every appointment in scope, not a truncated first page.
 * Walks pages at the API max page size until `totalPages` is exhausted.
 */
export function useAllAppointmentsQuery(
	input: Omit<Partial<ListAppointmentsInput>, "page" | "limit"> = {}
) {
	const status = input.status
	const excludeInPersonQuicksign = input.excludeInPersonQuicksign
	const includeDocumentReviewQuoteStaging = input.includeDocumentReviewQuoteStaging
	const asPrincipal = input.asPrincipal
	const order = input.order
	const socketConnected = useQlegalSocketConnected()

	const query = useInfiniteQuery({
		...api.appointment.list.infiniteOptions({
			input: (page: number) => ({
				page,
				limit: APPOINTMENTS_LIST_MAX_PAGE_SIZE,
				...(status ? { status } : {}),
				...(excludeInPersonQuicksign ? { excludeInPersonQuicksign } : {}),
				...(includeDocumentReviewQuoteStaging ? { includeDocumentReviewQuoteStaging } : {}),
				...(asPrincipal ? { asPrincipal } : {}),
				...(order ? { order } : {}),
			}),
			initialPageParam: 1,
			getNextPageParam: (lastPage: AppointmentListResponse) => {
				const page = lastPage.meta?.page ?? 1
				const totalPages = lastPage.meta?.totalPages ?? 0
				return page < totalPages ? page + 1 : undefined
			},
			staleTime: 5 * 1000,
			refetchOnWindowFocus: true,
		}),
		refetchInterval: (q: { state: { data?: { pages?: AppointmentListResponse[] } } }) => {
			if (status === "quote_sent") return TLPE_UNPAID_LIST_POLL_MS
			const items = q.state.data?.pages?.flatMap(page => page.items) ?? []
			return appointmentStartWindowRefetchInterval(
				appointmentListNeedsStartWindowPoll(items),
				socketConnected
			)
		},
		refetchIntervalInBackground: false,
	})

	React.useEffect(() => {
		if (query.hasNextPage && !query.isFetchingNextPage) {
			void query.fetchNextPage()
		}
	}, [query.hasNextPage, query.isFetchingNextPage, query.fetchNextPage])

	const items = React.useMemo(() => {
		const pages = (query.data?.pages ?? []) as AppointmentListResponse[]
		return pages.flatMap(page => page.items)
	}, [query.data?.pages])

	return {
		...query,
		items,
		/** True until the first page resolves, or while remaining pages are still loading. */
		isLoadingAll: query.isLoading || Boolean(query.hasNextPage) || query.isFetchingNextPage,
	}
}

export function selectAppointmentList(data: unknown): AppointmentListResponse | undefined {
	if (!data || typeof data !== "object" || !("items" in data)) return undefined
	return data as AppointmentListResponse
}

export function useAppointmentQuery(appointmentId: string | undefined) {
	const queryClient = useQueryClient()
	const socketConnected = useQlegalSocketConnected()

	React.useEffect(() => {
		if (!appointmentId) return
		const invalidateAppointmentAndLinkedReview = () => {
			void queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
			})
			void queryClient.invalidateQueries({
				queryKey: api.documentReviewRequest.key(),
			})
		}
		const offAppointment = subscribeQlegalEvent("appointments:updated", payload => {
			if (payload.appointmentId !== appointmentId) return
			// SE-5: duplicate and out-of-order deliveries are dropped by eventId/version.
			if (!shouldApplyRealtimeEvent(`appointment:${appointmentId}`, payload)) return
			invalidateAppointmentAndLinkedReview()
		})
		// IEN quote finalize may emit document-review:updated to the ENP without
		// appointments:updated. Refresh both so eDST + Open IEN appear without a reload.
		const offReview = subscribeQlegalEvent("document-review:updated", payload => {
			if (payload.appointmentId !== appointmentId) return
			if (!shouldApplyRealtimeEvent(`appointment-review:${appointmentId}`, payload)) return
			invalidateAppointmentAndLinkedReview()
		})
		return () => {
			offAppointment()
			offReview()
		}
	}, [appointmentId, queryClient])

	// SE-5: events emitted while the socket was down are gone; converge on reconnect.
	useRefetchOnSocketReconnect(() => {
		if (!appointmentId) return
		void queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
		void queryClient.invalidateQueries({
			queryKey: api.documentReviewRequest.key(),
		})
	})

	return useQuery<Appointment>({
		...api.appointment.get.queryOptions({
			input: { id: appointmentId ?? "__none__" },
		}),
		enabled: Boolean(appointmentId),
		staleTime: 15 * 1000,
		refetchOnWindowFocus: true,
		// Socket events are the primary refresh path. Poll while disconnected so a
		// client does not remain stale after an ENP starts a REN offline, while
		// confirmed + !canStart (start window is time-based and does not emit),
		// and while quote_sent — IEN finalize historically notified only the
		// client/secretary with appointments:updated.
		refetchInterval: query =>
			appointmentDetailRefetchInterval(
				query.state.data as Appointment | undefined,
				socketConnected
			),
		refetchIntervalInBackground: false,
	})
}

export function useIssueJoinTokenMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (appointmentId: string) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap vs contract router
			(orpcClient as any).session.issueJoinToken({ appointmentId }),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.session.key() })
		},
	})
}

export function useNotaryDirectoryQuery(input: DirectorySearchInput) {
	return useQuery<NotaryDirectoryEntry[]>({
		...api.appointment.searchDirectory.queryOptions({
			input,
		}),
		staleTime: 30 * 1000,
	})
}

export function useEnpOpenSlotsQuery(
	enpId: string | null | undefined,
	opts?: {
		enabled?: boolean
		/** When true (e.g. booking dialog open), poll so ENP schedule edits appear without a full page refresh. */
		live?: boolean
		/** Consultation bookings read the consultation week; notarization is the default. */
		purpose?: "notarization" | "consultation"
		/**
		 * Notarization lane filter. IEN ignores REN holds; REN/hybrid ignore IEN holds.
		 * Omit to use the API default (remote).
		 */
		sessionMode?: ListEnpOpenSlotsInput["sessionMode"]
	}
) {
	const id = enpId?.trim() || ""
	const live = opts?.live ?? false
	const purpose = opts?.purpose ?? "notarization"
	const sessionMode = opts?.sessionMode
	return useQuery<ListEnpOpenSlotsResult>({
		queryKey: ["appointments", "enp-open-slots", id, purpose, sessionMode ?? null],
		enabled: Boolean(id) && (opts?.enabled ?? true),
		staleTime: live ? 0 : 15 * 1000,
		gcTime: 60 * 1000,
		refetchOnMount: "always",
		refetchOnWindowFocus: true,
		refetchOnReconnect: true,
		refetchInterval: live ? 5_000 : false,
		refetchIntervalInBackground: false,
		retry: 1,
		queryFn: async () => {
			const input: ListEnpOpenSlotsInput = {
				enpId: id,
				purpose,
				...(sessionMode ? { sessionMode } : {}),
			}
			return (orpcClient as any).appointment.listEnpOpenSlots(
				input
			) as Promise<ListEnpOpenSlotsResult>
		},
	})
}

export function useMyEnpAvailabilityQuery(input: {
	fromDate: string
	toDate: string
	enabled?: boolean
}) {
	return useQuery({
		queryKey: ["appointments", "my-enp-availability", input.fromDate, input.toDate],
		enabled: Boolean(input.fromDate && input.toDate) && (input.enabled ?? true),
		staleTime: 30_000,
		queryFn: async () =>
			(orpcClient as any).appointment.getMyEnpAvailability({
				fromDate: input.fromDate,
				toDate: input.toDate,
			}) as Promise<GetMyEnpAvailabilityResult>,
	})
}

/** Signed-in ENP: busy/hold windows for one Manila day (Send Quote taken-schedules panel). */
export function useMyEnpBusyHoldsQuery(input: {
	date: string | null | undefined
	sessionMode?: ListMyEnpBusyHoldsInput["sessionMode"]
	excludeReviewId?: string | null
	enabled?: boolean
	/** When true (dialog open), poll so concurrent bookings appear without a refresh. */
	live?: boolean
}) {
	const date = input.date?.trim() || ""
	const sessionMode = input.sessionMode
	const excludeReviewId = input.excludeReviewId?.trim() || undefined
	const live = input.live ?? false
	return useQuery<ListMyEnpBusyHoldsResult>({
		queryKey: [
			"appointments",
			"my-enp-busy-holds",
			date,
			sessionMode ?? null,
			excludeReviewId ?? null,
		],
		enabled: Boolean(date) && (input.enabled ?? true),
		staleTime: live ? 0 : 15_000,
		gcTime: 60_000,
		refetchOnMount: "always",
		refetchOnWindowFocus: true,
		refetchInterval: live ? 5_000 : false,
		refetchIntervalInBackground: false,
		retry: 1,
		queryFn: async () => {
			const payload: ListMyEnpBusyHoldsInput = {
				date,
				...(sessionMode ? { sessionMode } : {}),
				...(excludeReviewId ? { excludeReviewId } : {}),
			}
			return (orpcClient as any).appointment.listMyEnpBusyHolds(
				payload
			) as Promise<ListMyEnpBusyHoldsResult>
		},
	})
}

/**
 * Client busy/hold windows for one Manila day.
 * With inviteToken: QR/personal invite. Without: signed-in directory / Book Notarization lock.
 */
export function useEnpBusyHoldsQuery(input: {
	enpId: string | null | undefined
	inviteToken?: string | null | undefined
	date: string | null | undefined
	sessionMode?: ListEnpBusyHoldsInput["sessionMode"]
	enabled?: boolean
	/** When true (dialog open), poll so concurrent bookings appear without a refresh. */
	live?: boolean
}) {
	const enpId = input.enpId?.trim() || ""
	const inviteToken = input.inviteToken?.trim() || ""
	const date = input.date?.trim() || ""
	const sessionMode = input.sessionMode
	const live = input.live ?? false
	return useQuery<ListEnpBusyHoldsResult>({
		queryKey: [
			"appointments",
			"enp-busy-holds",
			enpId,
			inviteToken || null,
			date,
			sessionMode ?? null,
		],
		enabled: Boolean(enpId && date) && (input.enabled ?? true),
		staleTime: live ? 0 : 15_000,
		gcTime: 60_000,
		refetchOnMount: "always",
		refetchOnWindowFocus: true,
		refetchInterval: live ? 5_000 : false,
		refetchIntervalInBackground: false,
		retry: 1,
		queryFn: async () => {
			const payload: ListEnpBusyHoldsInput = {
				enpId,
				date,
				...(inviteToken ? { inviteToken } : {}),
				...(sessionMode ? { sessionMode } : {}),
			}
			return (orpcClient as any).appointment.listEnpBusyHolds(
				payload
			) as Promise<ListEnpBusyHoldsResult>
		},
	})
}

export function useUpdateMyEnpAvailabilityMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: UpdateMyEnpAvailability) =>
			(orpcClient as any).appointment.updateMyEnpAvailability(
				input
			) as Promise<GetMyEnpAvailabilityResult>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: ["appointments", "my-enp-availability"],
			})
			await queryClient.invalidateQueries({
				queryKey: ["appointments", "enp-open-slots"],
			})
		},
	})
}

export function useAppointmentStatusMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			id: string
			status: Appointment["status"]
			declineReason?: string
		}) => (orpcClient as any).appointment.updateStatus(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function useCreateAppointmentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: CreateAppointment) => (orpcClient as any).appointment.create(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function useSendBookingQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SendBookingQuote) =>
			(orpcClient as any).appointment.sendBookingQuote(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function useAcceptBookingQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: AcceptBookingQuote) =>
			(orpcClient as any).appointment.acceptBookingQuote(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function useSelectBookingQuotePaymentChannelMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			id: string
			paymentChannel: ClientSelectableQuotePaymentChannel
		}) => (orpcClient as any).appointment.selectBookingQuotePaymentChannel(input),
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
				queryClient.invalidateQueries({ queryKey: ["orpc", "documentReviewRequest"] }),
				queryClient.invalidateQueries({ queryKey: ["orpc", "documentReview"] }),
			])
		},
	})
}

function bookingQuotePaymentStatusInput(
	appointmentId: string,
	opts?: { paymentOptionCode?: string; tlpeTransactionId?: string; syncFromRemote?: boolean }
) {
	return {
		id: appointmentId,
		...(opts?.paymentOptionCode ? { paymentOptionCode: opts.paymentOptionCode } : {}),
		...(opts?.tlpeTransactionId ? { tlpeTransactionId: opts.tlpeTransactionId } : {}),
		...(opts?.syncFromRemote ? { syncFromRemote: true } : {}),
	}
}

export type BookingQuotePaymentReturnSynced = {
	appointmentId: string
	status: BookingQuotePaymentStatus
}

/** Write payment status into every cached booking-quote payment query for this appointment. */
export function patchBookingQuotePaymentStatusCache(
	queryClient: ReturnType<typeof useQueryClient>,
	appointmentId: string,
	data: BookingQuotePaymentStatus
) {
	queryClient.setQueriesData(
		{
			predicate: query => {
				const key = JSON.stringify(query.queryKey)
				return (
					key.includes("getBookingQuotePaymentStatus") && key.includes(`"id":"${appointmentId}"`)
				)
			},
		},
		data
	)
}

export function useBookingQuotePaymentStatusQuery(
	appointmentId: string | undefined,
	options?: {
		enabled?: boolean
		paymentOptionCode?: string
		/** Set false when realtime events are enough (e.g. ENP-side cards in long lists). */
		pollWhileUnpaid?: boolean
	}
): UseQueryResult<BookingQuotePaymentStatus> {
	const pollWhileUnpaid = options?.pollWhileUnpaid !== false
	const paymentOptionCode = options?.paymentOptionCode?.trim() || undefined
	const paymentOptionCodeRef = React.useRef(paymentOptionCode)
	React.useEffect(() => {
		paymentOptionCodeRef.current = paymentOptionCode
	}, [paymentOptionCode])

	/**
	 * Keep the query key stable on appointmentId only. Including paymentOptionCode caused
	 * brand-picker updates to cancel in-flight TLPE /sync before capture completed.
	 */
	const stableInput = { id: appointmentId ?? "__skip__" }

	const query = useQuery({
		...api.appointment.getBookingQuotePaymentStatus.queryOptions({ input: stableInput }),
		// eslint-disable-next-line @tanstack/query/exhaustive-deps -- stable key; paymentOptionCode read from ref in queryFn
		queryKey: api.appointment.getBookingQuotePaymentStatus.key({ input: stableInput }),
		queryFn: async () => {
			const id = appointmentId ?? "__skip__"
			const tlpeTransactionId = appointmentId
				? resolveTlpeTransactionIdForAppointment(appointmentId)
				: undefined
			const search = typeof window !== "undefined" ? window.location.search : ""
			const params = new URLSearchParams(search)
			const returningFromAltPayNet =
				params.get("payment") === "return" ||
				Boolean(params.get("transaction_id")?.trim() || params.get("transactionId")?.trim())
			/**
			 * Pass gateway id as a hint always; force /sync+/report only on AltPayNet return.
			 * Tab-focus refetch / return burst handlers set syncFromRemote explicitly.
			 */
			const input = bookingQuotePaymentStatusInput(id, {
				paymentOptionCode: paymentOptionCodeRef.current,
				...(tlpeTransactionId ? { tlpeTransactionId } : {}),
				...(returningFromAltPayNet ? { syncFromRemote: true } : {}),
			})
			return (orpcClient as any).appointment.getBookingQuotePaymentStatus(
				input
			) as Promise<BookingQuotePaymentStatus>
		},
		enabled: Boolean(appointmentId) && options?.enabled !== false,
		placeholderData: previous => previous,
		staleTime: 0,
		refetchOnWindowFocus: true,
		// Let the in-flight TLPE /sync finish — fast polls were cancelling it before DB capture.
		cancelRefetch: false,
		refetchInterval: query => {
			if (!pollWhileUnpaid || query.state.fetchStatus === "fetching") return false
			return unpaidTlpePaymentPollMs(query.state.data as BookingQuotePaymentStatus | undefined)
		},
	})
	const { refetch } = query

	React.useEffect(() => {
		if (!appointmentId || options?.enabled === false) return
		return subscribeQlegalEvent("appointments:payment-updated", event => {
			if (event.appointmentId === appointmentId) void refetch()
		})
	}, [appointmentId, options?.enabled, refetch])

	return query as UseQueryResult<BookingQuotePaymentStatus>
}

/** After AltPayNet redirects back with ?payment=return&appointmentId=… */
export function useBookingQuotePaymentReturnFromAltPayNet(
	onSynced?: (synced: BookingQuotePaymentReturnSynced) => void,
	returnPath = "/transactions"
) {
	const queryClient = useQueryClient()
	const onSyncedRef = React.useRef(onSynced)

	React.useEffect(() => {
		onSyncedRef.current = onSynced
	}, [onSynced])

	const refetch = React.useCallback(async () => {
		const params = new URLSearchParams(window.location.search)
		const appointmentId = params.get("appointmentId")?.trim() || readLastTlpeCheckoutAppointmentId()
		if (!appointmentId) return
		const tlpeTransactionId = resolveTlpeTransactionIdForAppointment(appointmentId)

		/** Burst until paid — TLPE /sync can lag several seconds behind the success page. */
		let data: BookingQuotePaymentStatus | null = null
		const deadline = Date.now() + 45_000
		let attempt = 0
		let lastForceAt = 0
		while (Date.now() < deadline) {
			const forceSync = attempt === 0 || Date.now() - lastForceAt >= 5_000
			if (forceSync) lastForceAt = Date.now()
			const input = bookingQuotePaymentStatusInput(appointmentId, {
				...(tlpeTransactionId ? { tlpeTransactionId } : {}),
				...(forceSync ? { syncFromRemote: true } : {}),
			})
			data = (await queryClient.fetchQuery({
				...api.appointment.getBookingQuotePaymentStatus.queryOptions({ input }),
				queryFn: async () =>
					(orpcClient as any).appointment.getBookingQuotePaymentStatus(
						input
					) as Promise<BookingQuotePaymentStatus>,
				staleTime: 0,
			})) as BookingQuotePaymentStatus

			const cleared = data.paid
				? {
						...data,
						outstandingCancellationFeePhp: undefined,
						outstandingCancellationFeeCount: undefined,
						amountDuePhp: 0,
					}
				: data
			patchBookingQuotePaymentStatusCache(queryClient, appointmentId, cleared)
			if (data.paid) {
				await queryClient.invalidateQueries({
					queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
				})
				await queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
				await queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.list.key() })
				onSyncedRef.current?.({ appointmentId, status: cleared })
				return
			}
			attempt += 1
			await new Promise(r => setTimeout(r, 2_500))
		}

		if (data) {
			patchBookingQuotePaymentStatusCache(queryClient, appointmentId, data)
			onSyncedRef.current?.({ appointmentId, status: data })
		}
		await queryClient.invalidateQueries({
			queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
		})
		await queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
	}, [queryClient])

	useTlpePaymentReturnRefetch(refetch, returnPath)
}

export function useBookingQuotePaymentBrandsQuery(
	appointmentId: string | undefined,
	options?: { enabled?: boolean }
) {
	return useQuery<MeetingPaymentBrands>({
		...api.appointment.getBookingQuotePaymentBrands.queryOptions({
			input: { id: appointmentId ?? "__skip__" },
		}),
		enabled: Boolean(appointmentId) && options?.enabled !== false,
		staleTime: 60 * 1000,
		retry: 1,
	})
}

export function useCreateBookingQuotePaymentMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input?: { paymentOptionCode?: string }) =>
			(orpcClient as any).appointment.createBookingQuotePayment({
				id: appointmentId,
				...(input?.paymentOptionCode ? { paymentOptionCode: input.paymentOptionCode } : {}),
			}) as Promise<CreateBookingQuotePaymentResult>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.getBookingQuotePaymentStatus.key({
					input: { id: appointmentId },
				}),
			})
		},
	})
}

async function refreshExternalQuotePaymentQueries(
	queryClient: ReturnType<typeof useQueryClient>
) {
	await Promise.all([
		queryClient.invalidateQueries({
			predicate: q => JSON.stringify(q.queryKey).includes("getBookingQuotePaymentStatus"),
		}),
		queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
		queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() }),
	])
}

function useExternalQuotePaymentMutation<TInput extends { id: string }>(
	call: (input: TInput) => Promise<BookingQuotePaymentStatus>
) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: call,
		onSuccess: async (data, variables) => {
			patchBookingQuotePaymentStatusCache(queryClient, variables.id, data)
			await refreshExternalQuotePaymentQueries(queryClient)
		},
		// RON-187: refetch so a stranded Paid / Ready card clears after a failed confirm.
		onError: async () => {
			await refreshExternalQuotePaymentQueries(queryClient)
		},
	})
}

export function useSubmitExternalQuotePaymentMutation() {
	return useExternalQuotePaymentMutation((input: SubmitExternalQuotePayment) =>
		(orpcClient as any).appointment.submitExternalQuotePayment(input)
	)
}

export function useConfirmExternalQuotePaymentMutation() {
	return useExternalQuotePaymentMutation((input: ConfirmExternalQuotePayment) =>
		(orpcClient as any).appointment.confirmExternalQuotePayment(input)
	)
}

export function useRejectExternalQuotePaymentMutation() {
	return useExternalQuotePaymentMutation((input: RejectExternalQuotePayment) =>
		(orpcClient as any).appointment.rejectExternalQuotePayment(input)
	)
}

export function useSetQuotePaymentDeadlineMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: SetQuotePaymentDeadline) =>
			(orpcClient as any).appointment.setQuotePaymentDeadline(
				input
			) as Promise<SetQuotePaymentDeadlineResult>,
		onSuccess: async () => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
				queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() }),
			])
		},
	})
}

export function useExternalQuotePaymentProofUrlMutation() {
	return useMutation({
		mutationFn: async (appointmentId: string) =>
			(orpcClient as any).appointment.getExternalQuotePaymentProofUrl({
				id: appointmentId,
			}) as Promise<ExternalQuotePaymentProofUrl>,
	})
}

export function useCancelAppointmentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string; reason: string; reasonCode?: string }) =>
			(orpcClient as any).appointment.cancelAppointment(input),
		onMutate: input => prepareIenCancellation(queryClient, { appointmentId: input.id }),
		onError: (_error, _variables, context) => rollbackIenCancellation(queryClient, context),
		onSuccess: async (_data, variables, context) => {
			settleIenCancellation(context, true)
			await Promise.all([
				// IEN QuickSign sessions share this cancel path: keep cancelled project
				// detail disabled, refresh Resume list and close the approved review card.
				refreshQueriesAfterIenCancel(queryClient, { appointmentId: variables.id }),
				queryClient.invalidateQueries({
					queryKey: api.appointment.listPendingPrincipalIenQuicksign.key(),
				}),
			])
		},
	})
}

export function useRescheduleIenSignerSlotsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: RescheduleIenSignerSlots) =>
			(orpcClient as any).appointment.rescheduleIenSignerSlots(input) as Promise<Appointment>,
		onSuccess: async (_data, variables) => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
				queryClient.invalidateQueries({
					queryKey: api.appointment.get.queryKey({ input: { id: variables.id } }),
				}),
				queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() }),
				queryClient.invalidateQueries({
					queryKey: api.appointment.listPendingPrincipalIenQuicksign.key(),
				}),
			])
		},
	})
}

export function useRescheduleRenSignerSlotsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: RescheduleRenSignerSlots) =>
			(orpcClient as any).appointment.rescheduleRenSignerSlots(input) as Promise<Appointment>,
		onSuccess: async (data, variables) => {
			const childIds = data.childAppointmentIds ?? []
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
				queryClient.invalidateQueries({
					queryKey: api.appointment.get.queryKey({ input: { id: variables.id } }),
				}),
				...childIds.map(id =>
					queryClient.invalidateQueries({
						queryKey: api.appointment.get.queryKey({ input: { id } }),
					})
				),
				queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() }),
				queryClient.invalidateQueries({
					predicate: q => JSON.stringify(q.queryKey).includes("token"),
				}),
			])
		},
	})
}

export function useClientRescheduleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string; scheduledAt: string }) =>
			(orpcClient as any).appointment.clientReschedule(input) as Promise<{
				applied: boolean
				paymentRequired: boolean
				amountPhp: number
				paymentIntentId: string | null
				checkoutUrl: string | null
				message: string
			}>,
		onSuccess: async (_data, variables) => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
				queryClient.invalidateQueries({
					queryKey: api.appointment.get.queryKey({ input: { id: variables.id } }),
				}),
			])
		},
	})
}

export function useRescheduleConsultationMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: RescheduleConsultation) =>
			(orpcClient as any).appointment.rescheduleConsultation(input) as Promise<Appointment>,
		onSuccess: async (_data, variables) => {
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: api.appointment.key() }),
				queryClient.invalidateQueries({
					queryKey: api.appointment.get.queryKey({ input: { id: variables.id } }),
				}),
				queryClient.invalidateQueries({ queryKey: api.documentReviewRequest.key() }),
			])
		},
	})
}

export function useApplyClientNoShowMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string }) =>
			(orpcClient as any).appointment.applyClientNoShow(input) as Promise<Appointment>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function usePublishIenToNotarialBookMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string }) =>
			(orpcClient as any).appointment.publishIenToNotarialBook(input) as Promise<{
				ended: boolean
				reason: string | null
			}>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
			await queryClient.invalidateQueries({ queryKey: api.registry.key() })
		},
	})
}

export function useApplyEnpNoShowMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: { id: string }) =>
			(orpcClient as any).appointment.applyEnpNoShow(input) as Promise<Appointment>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function useAcceptEnpReassignmentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: DecideAppointmentReassignmentInput) =>
			(orpcClient as any).appointment.acceptEnpReassignment(input) as Promise<Appointment>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function useDenyEnpReassignmentMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: DecideAppointmentReassignmentInput) =>
			(orpcClient as any).appointment.denyEnpReassignment(input) as Promise<Appointment>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function useClientCancelPreviewQuery(appointmentId: string, enabled: boolean) {
	return useQuery({
		queryKey: ["appointment", "cancel-preview", appointmentId],
		enabled: enabled && Boolean(appointmentId),
		queryFn: async () =>
			(orpcClient as any).appointment.getClientCancelPreview({ id: appointmentId }),
	})
}

export function useDeclineBookingQuoteMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: DeclineBookingQuote) =>
			(orpcClient as any).appointment.declineBookingQuote(input),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: api.appointment.key() })
		},
	})
}

export function useVisaSrcIdentityLookupMutation(appointmentId: string) {
	return useMutation({
		mutationFn: async (email: string) =>
			(orpcClient as any).appointment.visaSrcIdentityLookup({
				id: appointmentId,
				email,
			}) as Promise<{ consumerPresent: boolean; idLookupSessionId?: string | null }>,
	})
}

export function useVisaSrcInitiateValidationMutation(appointmentId: string) {
	return useMutation({
		mutationFn: async (input: { email: string; idLookupSessionId?: string }) =>
			(orpcClient as any).appointment.visaSrcInitiateValidation({
				id: appointmentId,
				...input,
			}) as Promise<{
				idValidationSessionId: string | null
				maskedValidationChannel?: string | null
			}>,
	})
}

export function useVisaSrcCompleteValidationMutation(appointmentId: string) {
	return useMutation({
		mutationFn: async (input: { idValidationSessionId: string; otp: string }) =>
			(orpcClient as any).appointment.visaSrcCompleteValidation({
				id: appointmentId,
				...input,
			}) as Promise<{ idToken: string | null }>,
	})
}

export function useVisaSrcEnrollCardMutation(appointmentId: string) {
	return useMutation({
		mutationFn: async (input: {
			intentId: string
			srcCorrelationId: string
			email: string
			card: {
				primaryAccountNumber: string
				panExpirationMonth: string
				panExpirationYear: string
				cardSecurityCode: string
				cardholderFullName: string
			}
			acceptedTerms: true
		}) =>
			(orpcClient as any).appointment.visaSrcEnrollCard({
				id: appointmentId,
				...input,
			}) as Promise<{
				srcDigitalCardId: string
				panLastFour?: string
				presentationName?: string
				pendingEvents?: string[]
			}>,
	})
}

export function useVisaSrcCheckoutMutation(appointmentId: string) {
	return useMutation({
		mutationFn: async (input: {
			intentId: string
			srcCorrelationId: string
			srcDigitalCardId?: string
			assuranceData?: Record<string, unknown>
		}) =>
			(orpcClient as any).appointment.visaSrcCheckout({
				id: appointmentId,
				...input,
			}) as Promise<{
				status: "ready" | "step_up_required"
				stepUpAuth?: { uri: string; uriType?: string } | null
				checkoutPayload?: Record<string, unknown>
			}>,
	})
}

export function useVisaSrcPrepareProfileMutation(appointmentId: string) {
	return useMutation({
		mutationFn: async (input: { srcCorrelationId: string; idToken?: string }) =>
			(orpcClient as any).appointment.visaSrcPrepareProfile({
				id: appointmentId,
				...input,
			}) as Promise<{
				srcCorrelationId: string
				maskedCards: Array<{
					srcDigitalCardId: string
					panLastFour?: string
					presentationName?: string
				}>
			}>,
	})
}

export function useCompleteVisaSrcPaymentMutation(appointmentId: string) {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: {
			intentId: string
			srcCorrelationId: string
			checkoutPayload?: Record<string, unknown>
			srcDigitalCardId?: string
			maskedPanLastFour?: string
			assuranceData?: Record<string, unknown>
		}) =>
			(orpcClient as any).appointment.completeVisaSrcPayment({
				id: appointmentId,
				...input,
			}) as Promise<{ approved: boolean; paymentIntentId: string; status: string }>,
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: api.appointment.getBookingQuotePaymentStatus.key({
					input: { id: appointmentId },
				}),
			})
			await queryClient.invalidateQueries({
				queryKey: api.appointment.get.key({ input: { id: appointmentId } }),
			})
		},
	})
}

export function usePendingPrincipalIenQuicksignQuery(options?: { enabled?: boolean }) {
	return useQuery<ListPendingPrincipalIenQuicksignResponse>({
		...api.appointment.listPendingPrincipalIenQuicksign.queryOptions({}),
		staleTime: 0,
		refetchOnMount: "always",
		refetchInterval: 15 * 1000,
		refetchIntervalInBackground: false,
		refetchOnWindowFocus: true,
		enabled: options?.enabled ?? true,
	})
}

export type { Appointment, AppointmentListResponse }
export type { NotaryDirectoryEntry }
