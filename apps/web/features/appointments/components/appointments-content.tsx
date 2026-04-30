"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"

import type { Appointment, AppointmentStatus } from "../lib/fixtures"
import { FIXTURE_APPOINTMENTS } from "../lib/fixtures"
import { AppointmentRow } from "./appointment-row"
import { DeclineDialog } from "./decline-dialog"

type TabKey = AppointmentStatus | "all"

const TAB_ORDER: { key: TabKey; label: string }[] = [
	{ key: "pending", label: "Pending" },
	{ key: "confirmed", label: "Confirmed" },
	{ key: "in_session", label: "In Session" },
	{ key: "ended", label: "Ended" },
	{ key: "all", label: "All" },
]

export function AppointmentsContent() {
	const [appointments, setAppointments] = React.useState<Appointment[]>(FIXTURE_APPOINTMENTS)
	const [activeTab, setActiveTab] = React.useState<TabKey>("pending")
	const [declineTarget, setDeclineTarget] = React.useState<string | null>(null)

	const counts = React.useMemo(() => {
		const c: Record<TabKey, number> = {
			pending: 0,
			confirmed: 0,
			in_session: 0,
			ended: 0,
			declined: 0,
			all: appointments.length,
		}
		for (const a of appointments) c[a.status]++
		return c
	}, [appointments])

	const filtered = React.useMemo(
		() => (activeTab === "all" ? appointments : appointments.filter((a) => a.status === activeTab)),
		[appointments, activeTab]
	)

	function handleConfirm(id: string) {
		setAppointments((prev) =>
			prev.map((a) => (a.id === id ? { ...a, status: "confirmed" as const, canStart: true } : a))
		)
	}

	function handleDeclineConfirm(reason: string) {
		if (!declineTarget) return
		setAppointments((prev) =>
			prev.map((a) =>
				a.id === declineTarget ? { ...a, status: "declined" as const, declineReason: reason } : a
			)
		)
		setDeclineTarget(null)
	}

	function handleStartSession(id: string) {
		setAppointments((prev) =>
			prev.map((a) =>
				a.id === id ? { ...a, status: "in_session" as const, canStart: false, canRejoin: true } : a
			)
		)
	}

	function handleRejoin(id: string) {
		window.location.href = `/sessions?join=${id}`
	}

	return (
		<>
			<Tabs
				value={activeTab}
				onValueChange={(v) => setActiveTab(v as TabKey)}
			>
				<TabsList>
					{TAB_ORDER.map((t) => (
						<TabsTrigger key={t.key} value={t.key}>
							{t.label}
							<Badge variant="secondary" className="ml-1.5 text-[10px]">
								{counts[t.key]}
							</Badge>
						</TabsTrigger>
					))}
				</TabsList>

				{TAB_ORDER.map((t) => (
					<TabsContent key={t.key} value={t.key} className="space-y-2 pt-2">
						{filtered.length === 0 ? (
							<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
								No {t.label.toLowerCase()} appointments.
							</div>
						) : (
							filtered.map((a) => (
								<AppointmentRow
									key={a.id}
									appointment={a}
									onConfirm={handleConfirm}
									onDecline={(id) => setDeclineTarget(id)}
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
				onOpenChange={(open) => {
					if (!open) setDeclineTarget(null)
				}}
				appointmentId={declineTarget ?? ""}
				onConfirm={handleDeclineConfirm}
			/>
		</>
	)
}
