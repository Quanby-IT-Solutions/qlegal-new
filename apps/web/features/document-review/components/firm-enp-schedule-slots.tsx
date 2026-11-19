"use client"

import * as React from "react"

import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { cn } from "@/core/lib/utils"
import { useEnpOpenSlotsQuery } from "@/features/appointments/api/appointments.hooks"

function formatSlotLabel(iso: string, timeZone: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return new Intl.DateTimeFormat("en-PH", {
		timeZone,
		weekday: "short",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	}).format(d)
}

export function FirmEnpScheduleSlots({
	enpId,
	selectedSlotIso,
	onSelectSlot,
	sessionMode,
}: {
	enpId: string
	selectedSlotIso: string | null
	onSelectSlot: (iso: string) => void
	/** Notarization lane so IEN open slots are not hidden by REN holds. */
	sessionMode?: "remote" | "in_person" | "hybrid" | null
}) {
	const slotsQ = useEnpOpenSlotsQuery(enpId, {
		enabled: Boolean(enpId),
		purpose: "notarization",
		sessionMode: sessionMode ?? undefined,
	})
	const timeZone = slotsQ.data?.timeZone ?? "Asia/Manila"
	const slots = slotsQ.data?.slots ?? []

	return (
		<div className="space-y-2">
			<p className="text-sm font-medium">Schedule a time</p>
			<p className="text-muted-foreground text-xs leading-relaxed">
				This notary is offline. Choose an available time to schedule before submitting.
			</p>

			{slotsQ.isPending ? (
				<LoadingState message="Loading available times…" />
			) : slotsQ.isError ? (
				<ErrorState
					message="Could not load available times."
					onRetry={() => void slotsQ.refetch()}
				/>
			) : slots.length === 0 ? (
				<p className="text-muted-foreground rounded-lg border border-dashed p-4 text-sm">
					No open slots in the next two weeks. Try another notary or check back later.
				</p>
			) : (
				<div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
					{slots.slice(0, 48).map(iso => {
						const selected = selectedSlotIso === iso
						return (
							<button
								key={iso}
								type="button"
								aria-pressed={selected}
								onClick={() => onSelectSlot(iso)}
								className={cn(
									"rounded-lg border px-3 py-2 text-left text-sm transition-colors",
									"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
									selected
										? "border-emerald-600 bg-emerald-50 dark:border-emerald-500 dark:bg-emerald-950/40"
										: "hover:bg-muted/50"
								)}
							>
								{formatSlotLabel(iso, timeZone)}
							</button>
						)
					})}
				</div>
			)}
		</div>
	)
}
