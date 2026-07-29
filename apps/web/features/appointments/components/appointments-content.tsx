"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	APPOINTMENTS_PAGE_SIZE,
	selectAppointmentList,
	useAppointmentsQuery,
	useAppointmentStatusMutation,
	useCancelAppointmentMutation,
	type Appointment,
} from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EnpCommissionBlockedDialog } from "@/features/dashboard/components/enp-commission-blocked-dialog"
import {
	isEnpCommissionBlocked,
	type EnpCommissionGateContext,
} from "@/features/dashboard/lib/enp-commission-gate"
import { useDocumentReviewRequestsQuery } from "@/features/document-review/api/document-review.hooks"
import { prepareReviewQuicksignSession } from "@/features/document-review/lib/launch-review-quicksign"
import { EnpIenSessionApprovedCard } from "@/features/guided-tours/components/enp-ien-session-approved-card"
import { isProfileKycVerified, profileKycGateMessage } from "@/features/kyc/lib/profile-kyc-gate"
import { profilePath } from "@/features/profile/lib/profile-routes"
import { env } from "@/env"

import { toRowAppointment, type AppointmentRowModel } from "../lib/appointment-row-model"
import {
	getClientAppointmentsListClassName,
	readClientAppointmentsLayout,
	writeClientAppointmentsLayout,
	type ClientAppointmentsLayout,
} from "../lib/client-appointments-layout"
import {
	readEnpAppointmentsLayout,
	writeEnpAppointmentsLayout,
	type EnpAppointmentsLayout,
} from "../lib/enp-appointments-layout"
import { MEETING_ENDED_BY_NOTARY_STORAGE_KEY } from "../lib/meeting-access"
import { AppointmentRow } from "./appointment-row"
import { AppointmentsListPagination } from "./appointments-list-pagination"
import { ClientAppointmentCard } from "./client-appointment-card"
import { ClientAppointmentsCalendar } from "./client-appointments-calendar"
import { ClientAppointmentsLayoutToggle } from "./client-appointments-layout-toggle"
import { ClientPendingCancellationFeeBanner } from "./client-pending-cancellation-fee-banner"
import { ClientSavedPaymentCreditBanner } from "./client-saved-payment-credit-banner"
import { DeclineDialog } from "./decline-dialog"
import { EnpAppointmentsCalendar } from "./enp-appointments-calendar"
import { SendBookingQuoteDialog } from "./send-booking-quote-dialog"

type TabKey = Appointment["status"] | "all"

const TAB_ORDER: { key: TabKey; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "pending", label: "Pending" },
	{ key: "quote_sent", label: "Quote sent" },
	{ key: "confirmed", label: "Confirmed" },
	{ key: "in_session", label: "In Session" },
	{ key: "ended", label: "Ended" },
	{ key: "declined", label: "Declined" },
	{ key: "cancelled", label: "Cancelled" },
]

export type { AppointmentRowModel }

export function AppointmentsContent() {
	const router = useRouter()
	const queryClient = useQueryClient()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isClientView = profile?.role !== "enp"
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const updateStatus = useAppointmentStatusMutation()
	const cancelAppointment = useCancelAppointmentMutation()

	const [layout, setLayout] = React.useState<ClientAppointmentsLayout>("calendar")
	const [enpLayout, setEnpLayout] = React.useState<EnpAppointmentsLayout>("calendar")
	const [layoutReady, setLayoutReady] = React.useState(false)
	React.useEffect(() => {
		setLayout(readClientAppointmentsLayout())
		setEnpLayout(readEnpAppointmentsLayout())
		setLayoutReady(true)
	}, [])

	const [activeTab, setActiveTab] = React.useState<TabKey>("all")
	const [page, setPage] = React.useState(1)
	const [cancelTarget, setCancelTarget] = React.useState<string | null>(null)
	const [quoteTarget, setQuoteTarget] = React.useState<Appointment | null>(null)
	const [kycGateOpen, setKycGateOpen] = React.useState(false)
	const [commissionGateOpen, setCommissionGateOpen] = React.useState(false)
	const [commissionGateContext, setCommissionGateContext] =
		React.useState<EnpCommissionGateContext>("generic")
	const commissionBlocked = isEnpCommissionBlocked(profile)

	const listStatus = activeTab === "all" ? undefined : activeTab
	const isClientCalendarLayout = isClientView && layout === "calendar"
	const isEnpCalendarLayout = !isClientView && enpLayout === "calendar"
	const isCalendarLayout = isClientCalendarLayout || isEnpCalendarLayout
	const listQuery = useAppointmentsQuery({
		page: isCalendarLayout ? 1 : page,
		limit: isCalendarLayout ? 100 : APPOINTMENTS_PAGE_SIZE,
		status: isClientView ? undefined : listStatus,
	})
	const reviewsQuery = useDocumentReviewRequestsQuery()
	const listResponse = selectAppointmentList(listQuery.data)
	const appointments: Appointment[] = listResponse?.items ?? []
	const meta = listResponse?.meta
	const savedPaymentCredit = listResponse?.savedPaymentCredit
	const pendingCancellationFee = listResponse?.pendingCancellationFee

	function handleLayoutChange(next: ClientAppointmentsLayout) {
		setLayout(next)
		writeClientAppointmentsLayout(next)
	}

	function handleEnpLayoutChange(next: EnpAppointmentsLayout) {
		setEnpLayout(next)
		writeEnpAppointmentsLayout(next)
	}

	React.useEffect(() => {
		setPage(1)
	}, [activeTab, isClientView])

	React.useEffect(() => {
		try {
			if (sessionStorage.getItem(MEETING_ENDED_BY_NOTARY_STORAGE_KEY) === "1") {
				sessionStorage.removeItem(MEETING_ENDED_BY_NOTARY_STORAGE_KEY)
				toast.info("The notary ended this meeting.")
			}
		} catch {
			/* ignore */
		}
	}, [])

	React.useEffect(() => {
		const offPending = subscribeQlegalEvent("appointments:pending", () => {
			void queryClient.invalidateQueries()
		})
		const offUpdated = subscribeQlegalEvent("appointments:updated", () => {
			void queryClient.invalidateQueries()
		})
		const offPayment = subscribeQlegalEvent("appointments:payment-updated", () => {
			void queryClient.invalidateQueries()
		})
		return () => {
			offPending()
			offUpdated()
			offPayment()
		}
	}, [queryClient])

	const sc = listResponse?.statusCounts
	const counts: Record<TabKey, number> = sc
		? {
				pending: sc.pending,
				quote_sent: sc.quote_sent,
				confirmed: sc.confirmed,
				in_session: sc.in_session,
				ended: sc.ended,
				declined: sc.declined,
				cancelled: sc.cancelled,
				all: sc.all,
			}
		: {
				pending: 0,
				quote_sent: 0,
				confirmed: 0,
				in_session: 0,
				ended: 0,
				declined: 0,
				cancelled: 0,
				all: 0,
			}

	function openCommissionGate(context: EnpCommissionGateContext) {
		setCommissionGateContext(context)
		setCommissionGateOpen(true)
	}

	function handleConfirm(id: string) {
		if (!isClientView && commissionBlocked) {
			openCommissionGate("confirm")
			return
		}
		if (!isClientView && !kycVerified) {
			setKycGateOpen(true)
			return
		}
		updateStatus.mutate(
			{ id, status: "confirmed" },
			{
				onSuccess: () => setActiveTab("confirmed"),
			}
		)
	}

	function handleSendQuote(appointment: AppointmentRowModel) {
		if (commissionBlocked) {
			openCommissionGate("confirm")
			return
		}
		if (!kycVerified) {
			setKycGateOpen(true)
			return
		}
		setQuoteTarget(appointment)
	}

	function handleCancelRequest(id: string) {
		if (!isClientView && !kycVerified) {
			setKycGateOpen(true)
			return
		}
		if (commissionBlocked) {
			openCommissionGate("confirm")
			return
		}
		setCancelTarget(id)
	}

	function handleJoinLobby(id: string) {
		if (commissionBlocked) {
			openCommissionGate("join")
			return
		}
		router.push(`/appointments/${id}/lobby` as Route)
	}

	async function handleOpenIenSession(appointmentId: string) {
		if (commissionBlocked) {
			openCommissionGate("join")
			return
		}
		const review = (reviewsQuery.data ?? []).find(
			r =>
				(r.quoteAppointmentId === appointmentId || r.approvedAppointmentId === appointmentId) &&
				r.status === "approved" &&
				r.approvedPath === "quicksign" &&
				Boolean(r.activeQuicksignProjectId) &&
				r.notarizationComplete !== true
		)
		if (!review) {
			toast.error("QuickSign is not ready for this session yet.")
			return
		}
		try {
			await prepareReviewQuicksignSession(review)
			router.push("/quicksign" as Route)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not open QuickSign")
		}
	}

	function handleCancelConfirm(payload: { reason: string; reasonCode: string }) {
		if (!cancelTarget) return
		const cancelledId = cancelTarget
		cancelAppointment.mutate(
			{ id: cancelledId, reason: payload.reason, reasonCode: payload.reasonCode },
			{
				onSuccess: () => {
					toast.success("Appointment cancelled")
					// Stay on the current tab so other open appointments do not disappear
					// from the calendar (jumping to "cancelled" made it look like siblings vanished).
					setCancelTarget(null)
				},
				onError: err => {
					toast.error(getOrpcMutationErrorMessage(err, "Could not cancel appointment"))
				},
			}
		)
	}

	if (isClientView) {
		return (
			<div className="w-full space-y-4">
				{listQuery.isError && (
					<p className="text-destructive text-sm">
						Could not load appointments. Is the API running at {env.NEXT_PUBLIC_API_BASE_URL}?
					</p>
				)}
				<ClientSavedPaymentCreditBanner credit={savedPaymentCredit} />
				<ClientPendingCancellationFeeBanner fee={pendingCancellationFee} />
				{listQuery.isLoading || !layoutReady ? (
					<ClientAppointmentsSkeleton layout={layout === "calendar" ? "list" : layout} />
				) : appointments.length === 0 ? (
					<div className="space-y-4">
						<div className="flex justify-end">
							<ClientAppointmentsLayoutToggle
								layout={layout}
								onChange={handleLayoutChange}
								showCalendar
							/>
						</div>
						<div className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">
							No appointments yet.
						</div>
					</div>
				) : layout === "calendar" ? (
					<ClientAppointmentsCalendar
						appointments={appointments}
						kycVerified={kycVerified}
						layout={layout}
						onLayoutChange={handleLayoutChange}
					/>
				) : (
					<>
						<div className="flex justify-end">
							<ClientAppointmentsLayoutToggle
								layout={layout}
								onChange={handleLayoutChange}
								showCalendar
							/>
						</div>
						<div className={getClientAppointmentsListClassName(layout)}>
							{appointments.map(a => (
								<div
									key={a.id}
									className={cn(
										"bg-card overflow-hidden rounded-xl border shadow-xs",
										layout === "grid" && "h-full"
									)}
								>
									<ClientAppointmentCard
										appointment={a}
										kycVerified={kycVerified}
										layout={layout}
									/>
								</div>
							))}
						</div>
						<AppointmentsListPagination
							page={page}
							limit={meta?.limit ?? APPOINTMENTS_PAGE_SIZE}
							total={meta?.total ?? 0}
							totalPages={meta?.totalPages ?? 0}
							onPageChange={setPage}
							disabled={listQuery.isFetching}
						/>
					</>
				)}
			</div>
		)
	}

	return (
		<>
			{listQuery.isError && (
				<p className="text-destructive mb-2 text-sm">
					Could not load appointments. Is the API running at {env.NEXT_PUBLIC_API_BASE_URL}?
				</p>
			)}
			{!isClientView ? <EnpIenSessionApprovedCard cta="open-session" /> : null}
			<Tabs
				value={activeTab}
				onValueChange={v => {
					setActiveTab(v as TabKey)
					setPage(1)
				}}
				className="w-full"
			>
				<div className="flex flex-wrap items-center justify-between gap-3">
					<TabsList className="h-auto min-w-0 flex-1 flex-wrap justify-start gap-1">
						{TAB_ORDER.map(t => (
							<TabsTrigger key={t.key} value={t.key} className="shrink-0">
								{t.label}
								<Badge variant="secondary" className="ml-1.5 text-[10px]">
									{counts[t.key]}
								</Badge>
							</TabsTrigger>
						))}
					</TabsList>
					{layoutReady ? (
						<ClientAppointmentsLayoutToggle
							layout={enpLayout}
							onChange={next => {
								if (next === "list" || next === "calendar") handleEnpLayoutChange(next)
							}}
							showCalendar
							showGrid={false}
						/>
					) : null}
				</div>

				<TabsContent value={activeTab} className="w-full space-y-2.5 pt-3">
					{listQuery.isLoading || !layoutReady ? (
						<EnpAppointmentsSkeleton />
					) : appointments.length === 0 ? (
						<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
							No {TAB_ORDER.find(t => t.key === activeTab)?.label.toLowerCase() ?? activeTab}{" "}
							appointments.
						</div>
					) : enpLayout === "calendar" ? (
						<EnpAppointmentsCalendar
							appointments={appointments}
							layout={enpLayout}
							onLayoutChange={handleEnpLayoutChange}
							onConfirm={handleConfirm}
							onSendQuote={handleSendQuote}
							onCancel={handleCancelRequest}
							onJoinLobby={handleJoinLobby}
							onOpenIenSession={id => void handleOpenIenSession(id)}
							kycVerified={kycVerified}
							commissionBlocked={commissionBlocked}
						/>
					) : (
						<>
							{appointments.map(a => (
								<AppointmentRow
									key={a.id}
									appointment={toRowAppointment(a)}
									onConfirm={handleConfirm}
									onSendQuote={handleSendQuote}
									onCancel={handleCancelRequest}
									onJoinLobby={handleJoinLobby}
									onOpenIenSession={id => void handleOpenIenSession(id)}
									kycVerified={kycVerified}
									commissionBlocked={commissionBlocked}
								/>
							))}
							<AppointmentsListPagination
								page={page}
								limit={meta?.limit ?? APPOINTMENTS_PAGE_SIZE}
								total={meta?.total ?? 0}
								totalPages={meta?.totalPages ?? 0}
								onPageChange={setPage}
								disabled={listQuery.isFetching}
							/>
						</>
					)}
				</TabsContent>
			</Tabs>

			<DeclineDialog
				open={cancelTarget !== null}
				onOpenChange={open => {
					if (!open) setCancelTarget(null)
				}}
				appointmentTitle={(() => {
					const target = appointments.find(a => a.id === cancelTarget)
					if (!target) return undefined
					return `${target.clientName} · ${target.title}`
				})()}
				onConfirm={handleCancelConfirm}
				cancelMode
			/>

			<SendBookingQuoteDialog
				appointment={quoteTarget}
				open={quoteTarget !== null}
				onOpenChange={open => {
					if (!open) setQuoteTarget(null)
				}}
				onSent={() => setActiveTab("quote_sent")}
			/>

			<Dialog open={kycGateOpen} onOpenChange={setKycGateOpen}>
				<DialogContent className="sm:max-w-md">
					<DialogHeader>
						<DialogTitle>Identity verification required</DialogTitle>
						<DialogDescription>
							{profile ? profileKycGateMessage(profile.role, "respond") : ""}
						</DialogDescription>
					</DialogHeader>
					<Link
						href={
							profile
								? profilePath(profile.role, { hashKyc: true })
								: ("/profile#profile-kyc-verification" as Route)
						}
						onClick={() => setKycGateOpen(false)}
						className={cn(buttonVariants({ variant: "default" }), "self-start")}
					>
						Go to Profile verification
					</Link>
				</DialogContent>
			</Dialog>

			{profile ? (
				<EnpCommissionBlockedDialog
					open={commissionGateOpen}
					onOpenChange={setCommissionGateOpen}
					profile={profile}
					context={commissionGateContext}
				/>
			) : null}
		</>
	)
}

function ClientAppointmentsSkeleton({ layout }: { layout: ClientAppointmentsLayout }) {
	return (
		<div className="space-y-4" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading appointments…</span>
			<div className={getClientAppointmentsListClassName(layout)}>
				{Array.from({ length: layout === "grid" ? 6 : 4 }, (_, index) => (
					<div
						key={index}
						className={cn(
							"bg-card overflow-hidden rounded-xl border shadow-xs",
							layout === "grid" && "h-full"
						)}
					>
						{layout === "grid" ? (
							<ClientAppointmentGridSkeleton />
						) : (
							<ClientAppointmentListSkeleton />
						)}
					</div>
				))}
			</div>
			<AppointmentsPaginationSkeleton />
		</div>
	)
}

function ClientAppointmentListSkeleton() {
	return (
		<div className="px-5 py-5 sm:px-6 sm:py-6">
			<div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
				<div className="min-w-0 flex-1 space-y-3">
					<div className="flex flex-wrap items-center gap-2 lg:hidden">
						<Skeleton className="h-7 w-24 rounded-md" />
						<Skeleton className="h-8 w-28 rounded-md" />
					</div>
					<Skeleton className="h-4 w-48 max-w-full" />
					<Skeleton className="h-4 w-72 max-w-full" />
					<Skeleton className="h-4 w-40 max-w-full" />
					<Skeleton className="h-4 w-full max-w-3xl" />
				</div>
				<div className="flex w-full flex-col gap-3 lg:w-64 lg:shrink-0">
					<div className="hidden flex-wrap items-center justify-end gap-2.5 lg:flex">
						<Skeleton className="h-7 w-24 rounded-md" />
						<Skeleton className="h-8 w-28 rounded-md" />
					</div>
					<Skeleton className="h-8 w-full rounded-md" />
				</div>
			</div>
		</div>
	)
}

function ClientAppointmentGridSkeleton() {
	return (
		<div className="flex h-full flex-col px-5 py-5 sm:px-6 sm:py-6">
			<div className="flex flex-1 flex-col gap-4">
				<Skeleton className="h-7 w-24 rounded-md" />
				<div className="min-w-0 flex-1 space-y-3">
					<Skeleton className="h-4 w-40 max-w-full" />
					<Skeleton className="h-4 w-full" />
					<Skeleton className="h-4 w-36" />
					<Skeleton className="h-4 w-full" />
					<Skeleton className="h-4 w-4/5" />
				</div>
				<div className="flex flex-wrap items-center gap-2.5">
					<Skeleton className="h-8 w-28 rounded-md" />
					<Skeleton className="h-8 w-24 rounded-md" />
				</div>
			</div>
		</div>
	)
}

function EnpAppointmentsSkeleton() {
	return (
		<div className="space-y-2.5" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading appointments…</span>
			{Array.from({ length: 5 }, (_, index) => (
				<Card key={index} size="sm" className="w-full">
					<CardContent className="flex flex-col gap-2.5">
						<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
							<div className="min-w-0 flex-1 space-y-2">
								<div className="flex flex-wrap items-center gap-2">
									<Skeleton className="h-4 w-36 max-w-full" />
									<Skeleton className="h-5 w-20 rounded-full" />
								</div>
								<Skeleton className="h-3 w-80 max-w-full" />
								<Skeleton className="h-3 w-64 max-w-full" />
							</div>
							<div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
								<Skeleton className="h-8 w-24 rounded-md" />
								<Skeleton className="h-8 w-20 rounded-md" />
							</div>
						</div>
						<Skeleton className="h-8 w-full rounded-md" />
					</CardContent>
				</Card>
			))}
			<AppointmentsPaginationSkeleton />
		</div>
	)
}

function AppointmentsPaginationSkeleton() {
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3">
			<Skeleton className="h-4 w-40" />
			<div className="flex items-center gap-2">
				<Skeleton className="h-8 w-20 rounded-md" />
				<Skeleton className="h-8 w-20 rounded-md" />
			</div>
		</div>
	)
}
