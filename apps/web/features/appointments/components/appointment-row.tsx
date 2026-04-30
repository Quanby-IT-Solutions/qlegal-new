"use client"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"

import type { Appointment, AppointmentStatus } from "../lib/fixtures"
import { MODE_LABELS, NOTARIZATION_TYPE_LABELS } from "../lib/fixtures"

interface AppointmentRowProps {
	appointment: Appointment
	onConfirm: (id: string) => void
	onDecline: (id: string) => void
	onStartSession: (id: string) => void
	onRejoin: (id: string) => void
}

const STATUS_VARIANT: Record<AppointmentStatus, "default" | "secondary" | "outline" | "destructive"> = {
	pending: "outline",
	confirmed: "default",
	in_session: "secondary",
	ended: "outline",
	declined: "destructive",
}

const STATUS_LABEL: Record<AppointmentStatus, string> = {
	pending: "Pending",
	confirmed: "Confirmed",
	in_session: "In Session",
	ended: "Ended",
	declined: "Declined",
}

export function AppointmentRow({
	appointment: a,
	onConfirm,
	onDecline,
	onStartSession,
	onRejoin,
}: AppointmentRowProps) {
	return (
		<Card size="sm">
			<CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="min-w-0 flex-1 space-y-1">
					<div className="flex flex-wrap items-center gap-2">
						<span className="truncate text-sm font-medium">{a.notaryName}</span>
						<Badge variant={STATUS_VARIANT[a.status]} className="text-[10px]">
							{STATUS_LABEL[a.status]}
						</Badge>
					</div>
					<p className="text-muted-foreground text-xs">
						{NOTARIZATION_TYPE_LABELS[a.notarizationType]} · {MODE_LABELS[a.mode]} ·{" "}
						{a.scheduledDate} at {a.scheduledTime}
					</p>
					<p className="text-muted-foreground line-clamp-1 text-xs">{a.purpose}</p>
					{a.status === "declined" && a.declineReason && (
						<p className="text-destructive text-xs italic">Reason: {a.declineReason}</p>
					)}
				</div>
				<div className="flex shrink-0 gap-2">
					{a.status === "pending" && (
						<>
							<Button size="sm" onClick={() => onConfirm(a.id)}>
								Confirm
							</Button>
							<Button size="sm" variant="destructive" onClick={() => onDecline(a.id)}>
								Decline
							</Button>
						</>
					)}
					{a.status === "confirmed" && a.canStart && (
						<Button size="sm" onClick={() => onStartSession(a.id)}>
							Start Session
						</Button>
					)}
					{a.canRejoin && (
						<Button size="sm" variant="secondary" onClick={() => onRejoin(a.id)}>
							Re-join
						</Button>
					)}
				</div>
			</CardContent>
		</Card>
	)
}
