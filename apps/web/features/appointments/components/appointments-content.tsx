"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter, useSearchParams } from "next/navigation"
import { FilterHorizontalFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/core/components/ui/sheet"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { useIsMobile } from "@/core/hooks/use-mobile"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import { orpc } from "@/services/orpc/client"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	APPOINTMENTS_PAGE_SIZE,
	selectAppointmentList,
	useAppointmentsQuery,
	useAppointmentStatusMutation,
	useCancelAppointmentMutation,
	useNotaryDirectoryQuery,
	type Appointment,
} from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { EnpCommissionBlockedDialog } from "@/features/dashboard/components/enp-commission-blocked-dialog"
import {
	commissionBlocksSessionStart,
	isEnpCommissionBlocked,
	type EnpCommissionGateContext,
} from "@/features/dashboard/lib/enp-commission-gate"
import { ProfileKycRequiredDialog } from "@/features/kyc/components/profile-kyc-required-dialog"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import {
	buildSampleEndedAppointments,
	mergeSampleEndedAppointments,
} from "@/features/notary-directory/lib/sample-ended-sessions"
import { NotarialCredentialsRequiredDialog } from "@/features/profile/components/notarial-credentials-required-dialog"
import {
	isConsultationOnlyAccount,
	isConsultationOnlyPurpose,
} from "@/features/profile/lib/account-role-badge"
import { needsNotarialCredentialsForQuote } from "@/features/profile/lib/notarial-credentials-gate"
import { env } from "@/env"

import { toRowAppointment, type AppointmentRowModel } from "../lib/appointment-row-model"
import { appointmentsForSessionList } from "../lib/appointments-for-session-list"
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
import { MEETING_ENDED_BY_ENP_COPY } from "../lib/meeting-ended-by-enp-copy"
import { AppointmentRow } from "./appointment-row"
import { AppointmentsListPagination } from "./appointments-list-pagination"
import { ClientAppointmentCard } from "./client-appointment-card"
import { ClientAppointmentsCalendar } from "./client-appointments-calendar"
import { ClientAppointmentsLayoutToggle } from "./client-appointments-layout-toggle"
import { ConsultationRescheduleDialog } from "./consultation-reschedule-dialog"
import { DeclineDialog } from "./decline-dialog"
import { EnpSharedCalendar } from "./enp-shared-calendar"
import { RenRescheduleDialog } from "./ren-reschedule-dialog"
import { SendBookingQuoteDialog } from "./send-booking-quote-dialog"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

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

function parseCalendarDateParam(value: string | null): Date | undefined {
	if (!value) return undefined
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
	if (!match) return undefined
	const year = Number(match[1])
	const month = Number(match[2])
	const day = Number(match[3])
	const date = new Date(year, month - 1, day)
	if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
		return undefined
	}
	return date
}

export type { AppointmentRowModel }

function AppointmentStatusMobileFilter({
	activeTab,
	counts,
	onChange,
}: {
	activeTab: TabKey
	counts: Record<TabKey, number>
	onChange: (tab: TabKey) => void
}) {
	const [open, setOpen] = React.useState(false)
	const activeLabel = TAB_ORDER.find(t => t.key === activeTab)?.label ?? "All"

	function selectStatus(tab: TabKey) {
		onChange(tab)
		setOpen(false)
	}

	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger
				nativeButton
				render={<Button variant="outline" size="sm" className="gap-1.5 sm:hidden" />}
			>
				<HugeiconsIcon icon={FilterHorizontalFreeIcons} className="size-4" strokeWidth={2} />
				Filter: {activeLabel}
			</SheetTrigger>
			<SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto rounded-t-2xl">
				<SheetHeader>
					<SheetTitle>Filter appointments</SheetTitle>
				</SheetHeader>
				<div className="space-y-2 px-4 pb-4">
					{TAB_ORDER.map(status => {
						const checked = activeTab === status.key
						const id = `appointment-status-filter-${status.key}`

						return (
							<label
								key={status.key}
								htmlFor={id}
								className="border-border bg-card flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3"
							>
								<div className="flex min-w-0 items-center gap-3">
									<Checkbox
										id={id}
										checked={checked}
										onCheckedChange={() => selectStatus(status.key)}
										className="size-5"
									/>
									<span className="text-sm font-medium">{status.label}</span>
								</div>
								<Badge variant="secondary" className="shrink-0 text-[0.625rem]">
									{counts[status.key]}
								</Badge>
							</label>
						)
					})}
				</div>
			</SheetContent>
		</Sheet>
	)
}

export function AppointmentsContent({
	asPrincipal = false,
}: {
	/** Show the viewer's principal-side appointments, even when the viewer is an ENP. */
	asPrincipal?: boolean
} = {}) {
	const router = useRouter()
	const searchParams = useSearchParams()
	const queryClient = useQueryClient()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isClientView = asPrincipal || profile?.role !== "enp"
	const consultationsOnly = isConsultationOnlyAccount(profile)
	const commissionBlocked = isEnpCommissionBlocked(profile) && !consultationsOnly
	const isMobile = useIsMobile()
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
	const [rescheduleTarget, setRescheduleTarget] = React.useState<Appointment | null>(null)
	const [kycGateOpen, setKycGateOpen] = React.useState(false)
	const [commissionGateOpen, setCommissionGateOpen] = React.useState(false)
	const [credentialsGateOpen, setCredentialsGateOpen] = React.useState(false)
	const [enpEndedDialogOpen, setEnpEndedDialogOpen] = React.useState(false)
	const [commissionGateContext, setCommissionGateContext] =
		React.useState<EnpCommissionGateContext>("generic")
	const requestedCalendarDate = React.useMemo(
		() => parseCalendarDateParam(searchParams.get("date")),
		[searchParams]
	)

	const clientRenderLayout: ClientAppointmentsLayout =
		isMobile && layout === "grid" ? "list" : layout
	const enpRenderLayout: EnpAppointmentsLayout = enpLayout
	const listStatus = activeTab === "all" ? undefined : activeTab
	const isClientCalendarLayout = isClientView && clientRenderLayout === "calendar"
	const isEnpCalendarLayout = !isClientView && enpRenderLayout === "calendar"
	const isCalendarLayout = isClientCalendarLayout || isEnpCalendarLayout
	const listQuery = useAppointmentsQuery({
		page: isCalendarLayout ? 1 : page,
		limit: isCalendarLayout ? 100 : APPOINTMENTS_PAGE_SIZE,
		status: isClientView ? undefined : listStatus,
		excludeInPersonQuicksign: !isClientView,
		asPrincipal: asPrincipal && profile?.role === "enp",
		// Clients expect recent bookings first; the API's default oldest-first order hid new
		// sessions behind long histories of cancelled/completed rows.
		...(isClientView ? { order: "newest" as const } : {}),
	})
	const directoryQuery = useNotaryDirectoryQuery({})
	const listResponse = selectAppointmentList(listQuery.data)
	const sampleEndedAppointments = React.useMemo(() => {
		if (!isClientView) return []
		const notaries = (directoryQuery.data ?? []).slice(0, 3).map(entry => ({
			id: entry.id,
			displayName: `Atty. ${entry.firstName} ${entry.lastName}`.trim(),
		}))
		return buildSampleEndedAppointments(notaries)
	}, [isClientView, directoryQuery.data])
	const appointments: Appointment[] = React.useMemo(() => {
		const real = appointmentsForSessionList(listResponse?.items ?? [])
		const scoped =
			consultationsOnly && !isClientView
				? real.filter(a => isConsultationOnlyPurpose(a.appointmentPurpose))
				: real
		if (!isClientView) return scoped
		return mergeSampleEndedAppointments(scoped, sampleEndedAppointments)
	}, [isClientView, consultationsOnly, listResponse?.items, sampleEndedAppointments])
	const meta = listResponse?.meta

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
				setEnpEndedDialogOpen(true)
			}
		} catch {
			/* ignore */
		}
	}, [])

	React.useEffect(() => {
		const offPending = subscribeQlegalEvent("appointments:pending", () => {
			void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
		})
		const offUpdated = subscribeQlegalEvent("appointments:updated", payload => {
			void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
			if (payload.appointmentId) {
				void queryClient.invalidateQueries({
					queryKey: api.appointment.get.key({ input: { id: payload.appointmentId } }),
				})
			}
		})
		const offPayment = subscribeQlegalEvent("appointments:payment-updated", payload => {
			void queryClient.invalidateQueries({ queryKey: api.appointment.list.key() })
			if (payload.appointmentId) {
				void queryClient.invalidateQueries({
					queryKey: api.appointment.get.key({ input: { id: payload.appointmentId } }),
				})
			}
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
		if (needsNotarialCredentialsForQuote(profile, appointment.appointmentPurpose)) {
			setCredentialsGateOpen(true)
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
		const appointment = appointments.find(a => a.id === id)
		if (
			commissionBlocksSessionStart(commissionBlocked, appointment?.appointmentPurpose)
		) {
			openCommissionGate("join")
			return
		}
		router.push(`/appointments/${id}/lobby` as Route)
	}

	function handleReschedule(appointment: AppointmentRowModel) {
		setRescheduleTarget(appointment)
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
				<Dialog open={enpEndedDialogOpen} onOpenChange={setEnpEndedDialogOpen}>
					<DialogContent className="sm:max-w-md">
						<DialogHeader>
							<DialogTitle>{MEETING_ENDED_BY_ENP_COPY.title}</DialogTitle>
							<DialogDescription>
								{MEETING_ENDED_BY_ENP_COPY.client.description}
							</DialogDescription>
						</DialogHeader>
						<DialogFooter>
							<Button type="button" onClick={() => setEnpEndedDialogOpen(false)}>
								{MEETING_ENDED_BY_ENP_COPY.confirmLabel}
							</Button>
						</DialogFooter>
					</DialogContent>
				</Dialog>
				{listQuery.isLoading || !layoutReady ? (
					<ClientAppointmentsSkeleton
						layout={clientRenderLayout === "calendar" ? "list" : clientRenderLayout}
					/>
				) : appointments.length === 0 ? (
					<div className="space-y-4">
						<div className="hidden justify-end sm:flex">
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
				) : clientRenderLayout === "calendar" ? (
					<ClientAppointmentsCalendar
						appointments={appointments}
						initialSelectedDate={requestedCalendarDate}
						kycVerified={kycVerified}
						layout={clientRenderLayout}
						onLayoutChange={handleLayoutChange}
					/>
				) : (
					<>
						<div className="hidden justify-end sm:flex">
							<ClientAppointmentsLayoutToggle
								layout={layout}
								onChange={handleLayoutChange}
								showCalendar
							/>
						</div>
						<div className={getClientAppointmentsListClassName(clientRenderLayout)}>
							{appointments.map(a => (
								<div
									key={a.id}
									className={cn(
										"bg-card overflow-hidden rounded-xl border shadow-xs",
										clientRenderLayout === "grid" && "h-full"
									)}
								>
									<ClientAppointmentCard
										appointment={a}
										kycVerified={kycVerified}
										layout={clientRenderLayout}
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
			<Tabs
				value={activeTab}
				onValueChange={v => {
					setActiveTab(v as TabKey)
					setPage(1)
				}}
				className="w-full"
			>
				<div className="flex flex-wrap items-center justify-between gap-3">
					{enpRenderLayout === "calendar" ? (
						<p className="text-muted-foreground min-w-0 flex-1 text-sm">
							Sessions you conduct and documents you uploaded, on one calendar.
						</p>
					) : (
						<>
							<TabsList className="hidden h-auto min-w-0 flex-1 flex-wrap justify-start gap-1 sm:flex">
								{TAB_ORDER.map(t => (
									<TabsTrigger key={t.key} value={t.key} className="shrink-0">
										{t.label}
										<Badge variant="secondary" className="ml-1.5 text-[0.625rem]">
											{counts[t.key]}
										</Badge>
									</TabsTrigger>
								))}
							</TabsList>
							<AppointmentStatusMobileFilter
								activeTab={activeTab}
								counts={counts}
								onChange={tab => {
									setActiveTab(tab)
									setPage(1)
								}}
							/>
						</>
					)}
					{layoutReady ? (
						<div className="hidden sm:block">
							<ClientAppointmentsLayoutToggle
								layout={enpLayout}
								onChange={next => {
									if (next === "list" || next === "calendar") handleEnpLayoutChange(next)
								}}
								showCalendar
								showGrid={false}
							/>
						</div>
					) : null}
				</div>

				<TabsContent value={activeTab} className="w-full space-y-2.5 pt-3">
					{!layoutReady ? (
						<EnpAppointmentsSkeleton />
					) : enpRenderLayout === "calendar" ? (
						<EnpSharedCalendar initialSelectedDate={requestedCalendarDate} />
					) : listQuery.isLoading ? (
						<EnpAppointmentsSkeleton />
					) : appointments.length === 0 ? (
						<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
							No {TAB_ORDER.find(t => t.key === activeTab)?.label.toLowerCase() ?? activeTab}{" "}
							appointments.
						</div>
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
									onReschedule={handleReschedule}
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
				onReschedule={() => {
					const target = appointments.find(a => a.id === cancelTarget)
					setCancelTarget(null)
					if (target) setRescheduleTarget(target)
				}}
			/>

			<SendBookingQuoteDialog
				appointment={quoteTarget}
				open={quoteTarget !== null}
				onOpenChange={open => {
					if (!open) setQuoteTarget(null)
				}}
				onSent={() => setActiveTab("quote_sent")}
			/>

			<RenRescheduleDialog
				open={
					rescheduleTarget !== null &&
					(rescheduleTarget.appointmentPurpose ?? "notarization") !== "consultation"
				}
				onOpenChange={open => {
					if (!open) setRescheduleTarget(null)
				}}
				appointment={
					rescheduleTarget &&
					(rescheduleTarget.appointmentPurpose ?? "notarization") !== "consultation"
						? rescheduleTarget
						: null
				}
			/>

			<ConsultationRescheduleDialog
				open={
					rescheduleTarget !== null &&
					(rescheduleTarget.appointmentPurpose ?? "notarization") === "consultation"
				}
				onOpenChange={open => {
					if (!open) setRescheduleTarget(null)
				}}
				appointment={
					rescheduleTarget &&
					(rescheduleTarget.appointmentPurpose ?? "notarization") === "consultation"
						? rescheduleTarget
						: null
				}
			/>

			{profile ? (
				<ProfileKycRequiredDialog
					open={kycGateOpen}
					onOpenChange={setKycGateOpen}
					profile={profile}
					context="respond"
				/>
			) : null}

			{profile ? (
				<EnpCommissionBlockedDialog
					open={commissionGateOpen}
					onOpenChange={setCommissionGateOpen}
					profile={profile}
					context={commissionGateContext}
				/>
			) : null}

			{profile ? (
				<NotarialCredentialsRequiredDialog
					open={credentialsGateOpen}
					onOpenChange={setCredentialsGateOpen}
					profile={profile}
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
