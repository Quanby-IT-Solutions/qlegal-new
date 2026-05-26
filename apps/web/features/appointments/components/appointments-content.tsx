"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useQueryClient } from "@tanstack/react-query"
import { format, parseISO } from "date-fns"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useAppointmentsQuery,
	useAppointmentStatusMutation,
	type Appointment,
} from "@/features/appointments/api/appointments.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isProfileKycVerified, profileKycGateMessage } from "@/features/kyc/lib/profile-kyc-gate"
import { env } from "@/env"

import { SESSION_MODE_LABELS, STATUS_LABELS, type AppointmentStatus } from "../lib/labels"
import { canAccessMeetingLobby, MEETING_ENDED_BY_NOTARY_STORAGE_KEY } from "../lib/meeting-access"
import { AppointmentRow } from "./appointment-row"
import { DeclineDialog } from "./decline-dialog"

type TabKey = Appointment["status"] | "all"

const TAB_ORDER: { key: TabKey; label: string }[] = [
	{ key: "all", label: "All" },
	{ key: "pending", label: "Pending" },
	{ key: "confirmed", label: "Confirmed" },
	{ key: "in_session", label: "In Session" },
	{ key: "ended", label: "Ended" },
	{ key: "declined", label: "Declined" },
	{ key: "cancelled", label: "Cancelled" },
]

const STATUS_VARIANT: Record<
	AppointmentStatus,
	"default" | "secondary" | "outline" | "destructive"
> = {
	pending: "outline",
	confirmed: "default",
	in_session: "secondary",
	ended: "outline",
	declined: "destructive",
	cancelled: "outline",
}

function scheduledParts(scheduledAt: string): { date: string; time: string } {
	try {
		const d = parseISO(scheduledAt)
		return { date: format(d, "yyyy-MM-dd"), time: format(d, "HH:mm") }
	} catch {
		return { date: "", time: "" }
	}
}

/** Map API appointment to row view model used by `AppointmentRow`. */
function toRowAppointment(a: Appointment) {
	const { date, time } = scheduledParts(a.scheduledAt)
	return {
		...a,
		notaryName: a.enpName,
		notaryId: a.enpId,
		scheduledDate: date,
		scheduledTime: time,
		purpose: a.description ?? a.title,
		mode: a.sessionMode === "in_person" ? ("in-person" as const) : a.sessionMode,
	}
}

export type AppointmentRowModel = ReturnType<typeof toRowAppointment>

export function AppointmentsContent() {
	const queryClient = useQueryClient()
	const listQuery = useAppointmentsQuery()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isClientView = profile?.role === "client"
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const appointments: Appointment[] = React.useMemo(
		() => (listQuery.data as Appointment[] | undefined) ?? [],
		[listQuery.data]
	)
	const updateStatus = useAppointmentStatusMutation()

	const [activeTab, setActiveTab] = React.useState<TabKey>("all")
	const [declineTarget, setDeclineTarget] = React.useState<string | null>(null)
	const [kycGateOpen, setKycGateOpen] = React.useState(false)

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
		return () => {
			offPending()
			offUpdated()
		}
	}, [queryClient])

	const counts = React.useMemo(() => {
		const c: Record<TabKey, number> = {
			pending: 0,
			confirmed: 0,
			in_session: 0,
			ended: 0,
			declined: 0,
			cancelled: 0,
			all: appointments.length,
		}
		for (const a of appointments) c[a.status]++
		return c
	}, [appointments])

	const filtered = React.useMemo(
		() => (activeTab === "all" ? appointments : appointments.filter(a => a.status === activeTab)),
		[appointments, activeTab]
	)

	function handleConfirm(id: string) {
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

	function handleDeclineRequest(id: string) {
		if (!isClientView && !kycVerified) {
			setKycGateOpen(true)
			return
		}
		setDeclineTarget(id)
	}

	function handleDeclineConfirm(reason: string) {
		if (!declineTarget) return
		updateStatus.mutate({ id: declineTarget, status: "declined", declineReason: reason })
		setDeclineTarget(null)
	}

	if (isClientView) {
		return (
			<div className="mx-auto w-full max-w-3xl space-y-3">
				{listQuery.isError && (
					<p className="text-destructive mb-2 text-sm">
						Could not load appointments. Is the API running at {env.NEXT_PUBLIC_API_BASE_URL}?
					</p>
				)}
				{listQuery.isLoading ? (
					<div className="text-muted-foreground text-sm">Loading...</div>
				) : appointments.length === 0 ? (
					<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
						No appointments yet.
					</div>
				) : (
					appointments.map(a => {
						const meetingStarted = a.status === "in_session" && a.canRejoin
						const meetingConfirmed = a.status === "confirmed"
						const showJoinSlot = (meetingStarted || meetingConfirmed) && kycVerified
						const showKycHint = canAccessMeetingLobby(a) && !kycVerified
						return (
							<Card key={a.id}>
								<CardContent className="space-y-3 py-4">
									<div className="flex items-center justify-between gap-3">
										<div>
											<p className="text-sm font-semibold">{a.enpName}</p>
											<p className="text-muted-foreground text-xs">
												{a.title} ·{" "}
												{a.sessionMode === "in_person"
													? SESSION_MODE_LABELS.in_person
													: SESSION_MODE_LABELS[a.sessionMode]}
											</p>
										</div>
										<div className="flex shrink-0 items-center gap-2">
											<Badge variant={STATUS_VARIANT[a.status]}>{STATUS_LABELS[a.status]}</Badge>
											{showJoinSlot &&
												(meetingStarted ? (
													<Link
														href={`/appointments/${a.id}/lobby` as Route}
														className={cn(
															buttonVariants({ size: "sm", variant: "default" }),
															"inline-flex"
														)}
													>
														Join meeting
													</Link>
												) : (
													<button
														type="button"
														disabled
														aria-disabled="true"
														title="The notary hasn't started this meeting yet"
														className={cn(
															buttonVariants({ size: "sm", variant: "default" }),
															"inline-flex cursor-not-allowed opacity-50"
														)}
													>
														Join meeting
													</button>
												))}
											{showKycHint && (
												<span
													className="text-muted-foreground text-xs"
													title="Complete identity verification on your Profile first."
												>
													Verify identity on Profile to join
												</span>
											)}
										</div>
									</div>
									<p className="text-muted-foreground text-xs">
										{format(parseISO(a.scheduledAt), "MMM d, yyyy · h:mm a")}
									</p>
									{a.status === "pending" ? (
										<p className="text-muted-foreground text-xs leading-snug">
											Join appears after your notary confirms this booking (not when the calendar
											time alone passes).
										</p>
									) : meetingConfirmed && kycVerified ? (
										<p className="text-muted-foreground text-xs leading-snug">
											Join will be enabled once the notary starts this meeting.
										</p>
									) : null}
								</CardContent>
							</Card>
						)
					})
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
			<Tabs value={activeTab} onValueChange={v => setActiveTab(v as TabKey)} className="w-full">
				<TabsList className="h-auto w-full max-w-full flex-wrap justify-start gap-1">
					{TAB_ORDER.map(t => (
						<TabsTrigger key={t.key} value={t.key} className="shrink-0">
							{t.label}
							<Badge variant="secondary" className="ml-1.5 text-[10px]">
								{counts[t.key]}
							</Badge>
						</TabsTrigger>
					))}
				</TabsList>

				<TabsContent value={activeTab} className="mx-auto w-full max-w-3xl space-y-3 pt-4">
					{listQuery.isLoading ? (
						<div className="text-muted-foreground text-sm">Loading…</div>
					) : filtered.length === 0 ? (
						<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
							No {TAB_ORDER.find(t => t.key === activeTab)?.label.toLowerCase() ?? activeTab}{" "}
							appointments.
						</div>
					) : (
						filtered.map(a => (
							<AppointmentRow
								key={a.id}
								appointment={toRowAppointment(a)}
								onConfirm={handleConfirm}
								onDecline={handleDeclineRequest}
								kycVerified={kycVerified}
							/>
						))
					)}
				</TabsContent>
			</Tabs>

			<DeclineDialog
				open={declineTarget !== null}
				onOpenChange={open => {
					if (!open) setDeclineTarget(null)
				}}
				appointmentId={declineTarget ?? ""}
				onConfirm={handleDeclineConfirm}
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
						href={"/profile#profile-kyc-verification" as Route}
						onClick={() => setKycGateOpen(false)}
						className={cn(buttonVariants({ variant: "default" }), "self-start")}
					>
						Go to Profile verification
					</Link>
				</DialogContent>
			</Dialog>
		</>
	)
}
