"use client"

import * as React from "react"
import { useQueryClient } from "@tanstack/react-query"
import { format, parseISO } from "date-fns"

import { Badge } from "@/core/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { subscribeQlegalEvent } from "@/services/ws/ws-client"
import {
	useAppointmentsQuery,
	useAppointmentStatusMutation,
	type Appointment,
} from "@/features/appointments/api/appointments.hooks"

import { AppointmentRow } from "./appointment-row"
import { DeclineDialog } from "./decline-dialog"

type TabKey = Appointment["status"] | "all"

const TAB_ORDER: { key: TabKey; label: string }[] = [
	{ key: "pending", label: "Pending" },
	{ key: "confirmed", label: "Confirmed" },
	{ key: "in_session", label: "In Session" },
	{ key: "ended", label: "Ended" },
	{ key: "declined", label: "Declined" },
	{ key: "cancelled", label: "Cancelled" },
	{ key: "all", label: "All" },
]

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
	const appointments: Appointment[] = (listQuery.data as Appointment[] | undefined) ?? []
	const updateStatus = useAppointmentStatusMutation()

	const [activeTab, setActiveTab] = React.useState<TabKey>("pending")
	const [declineTarget, setDeclineTarget] = React.useState<string | null>(null)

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
		updateStatus.mutate({ id, status: "confirmed" })
	}

	function handleDeclineConfirm(reason: string) {
		if (!declineTarget) return
		updateStatus.mutate({ id: declineTarget, status: "declined", declineReason: reason })
		setDeclineTarget(null)
	}

	function handleStartSession(id: string) {
		updateStatus.mutate({ id, status: "in_session" })
	}

	function handleRejoin(id: string) {
		window.location.href = `/sessions?join=${id}`
	}

	return (
		<>
			{listQuery.isError && (
				<p className="text-destructive mb-2 text-sm">
					Could not load appointments. Is the API running at{" "}
					{process.env.NEXT_PUBLIC_API_BASE_URL ?? ""}?
				</p>
			)}
			<Tabs value={activeTab} onValueChange={v => setActiveTab(v as TabKey)}>
				<TabsList>
					{TAB_ORDER.map(t => (
						<TabsTrigger key={t.key} value={t.key}>
							{t.label}
							<Badge variant="secondary" className="ml-1.5 text-[10px]">
								{counts[t.key]}
							</Badge>
						</TabsTrigger>
					))}
				</TabsList>

				{TAB_ORDER.map(t => (
					<TabsContent key={t.key} value={t.key} className="space-y-2 pt-2">
						{listQuery.isLoading ? (
							<div className="text-muted-foreground text-sm">Loading…</div>
						) : filtered.length === 0 ? (
							<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
								No {t.label.toLowerCase()} appointments.
							</div>
						) : (
							filtered.map(a => (
								<AppointmentRow
									key={a.id}
									appointment={toRowAppointment(a)}
									onConfirm={handleConfirm}
									onDecline={setDeclineTarget}
									onStartSession={handleStartSession}
									onRejoin={handleRejoin}
								/>
							))
						)}
					</TabsContent>
				))}
			</Tabs>

			<DeclineDialog
				open={declineTarget !== null}
				onOpenChange={open => {
					if (!open) setDeclineTarget(null)
				}}
				appointmentId={declineTarget ?? ""}
				onConfirm={handleDeclineConfirm}
			/>
		</>
	)
}
