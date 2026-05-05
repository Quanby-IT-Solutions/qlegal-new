"use client"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"

import {
	NOTARIZATION_TYPE_LABELS,
	SESSION_MODE_LABELS,
	STATUS_LABELS,
	type AppointmentStatus,
} from "../lib/labels"
import type { AppointmentRowModel } from "./appointments-content"

type RowMode = AppointmentRowModel["mode"]

interface AppointmentRowProps {
	appointment: AppointmentRowModel
	onConfirm: (id: string) => void
	onDecline: (id: string) => void
	onStartSession: (id: string) => void
	onRejoin: (id: string) => void
}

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

const MODE_LABELS_ROW: Record<RowMode, string> = {
	"remote": SESSION_MODE_LABELS.remote,
	"in-person": SESSION_MODE_LABELS.in_person,
	"hybrid": SESSION_MODE_LABELS.hybrid,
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
							{STATUS_LABELS[a.status]}
						</Badge>
					</div>
					<p className="text-muted-foreground text-xs">
						{NOTARIZATION_TYPE_LABELS[a.notarizationType]} · {MODE_LABELS_ROW[a.mode]} ·{" "}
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
