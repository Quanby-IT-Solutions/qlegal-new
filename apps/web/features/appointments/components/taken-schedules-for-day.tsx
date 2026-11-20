"use client"

import type { AppointmentSessionMode } from "@repo/contracts"

import { manilaTodayKey } from "@/core/lib/manila-date-bounds"
import { cn } from "@/core/lib/utils"
import {
	useEnpBusyHoldsQuery,
	useMyEnpBusyHoldsQuery,
} from "@/features/appointments/api/appointments.hooks"
import {
	formatBusyHoldRange,
	manilaDateKeyFromIso,
	scheduledAtOverlapsBusyHolds,
	TAKEN_SCHEDULE_OVERLAP_HOLD_MINUTES,
} from "@/features/appointments/lib/taken-schedules"

export function TakenSchedulesForDay({
	scheduledAt,
	sessionMode,
	excludeReviewId,
	enpId = null,
	inviteToken = null,
	enabled = true,
	live = true,
	holdMinutes = TAKEN_SCHEDULE_OVERLAP_HOLD_MINUTES,
	className,
}: {
	/** ISO used to derive the Manila day and soft-overlap warning. */
	scheduledAt: string | null | undefined
	sessionMode?: AppointmentSessionMode | null
	excludeReviewId?: string | null
	/**
	 * Client mode: when set, fetch that ENP's holds (invite token optional for
	 * directory / Book Notarization lock; required path still works for QR).
	 */
	enpId?: string | null
	inviteToken?: string | null
	enabled?: boolean
	live?: boolean
	holdMinutes?: number
	className?: string
}) {
	const date = manilaDateKeyFromIso(scheduledAt) || manilaTodayKey()
	const clientMode = Boolean(enpId?.trim())
	const myBusyQ = useMyEnpBusyHoldsQuery({
		date,
		sessionMode: sessionMode ?? undefined,
		excludeReviewId,
		enabled: enabled && Boolean(date) && !clientMode,
		live,
	})
	const inviteBusyQ = useEnpBusyHoldsQuery({
		enpId,
		inviteToken,
		date,
		sessionMode: sessionMode ?? undefined,
		enabled: enabled && Boolean(date) && clientMode,
		live,
	})
	const busyQ = clientMode ? inviteBusyQ : myBusyQ

	if (!enabled || !date) return null

	const holds = busyQ.data?.holds ?? []
	const timeZone = busyQ.data?.timeZone ?? "Asia/Manila"
	const overlaps = scheduledAtOverlapsBusyHolds(scheduledAt, holds, holdMinutes)

	return (
		<div
			className={cn(
				"bg-muted/40 space-y-2 rounded-lg border border-dashed px-3 py-2.5",
				overlaps && "border-destructive/40 bg-destructive/5",
				className
			)}
			data-testid="taken-schedules-for-day"
		>
			<div className="flex items-center justify-between gap-2">
				<p className="text-sm font-medium">Taken on this day</p>
				{holds.length > 0 ? (
					<span className="text-muted-foreground text-xs">
						{holds.length} {holds.length === 1 ? "hold" : "holds"}
					</span>
				) : null}
			</div>

			{busyQ.isPending ? (
				<p className="text-muted-foreground text-xs">Loading scheduled appointments…</p>
			) : busyQ.isError ? (
				<p className="text-destructive text-xs" role="alert">
					Could not load scheduled appointments.{" "}
					<button
						type="button"
						className="underline underline-offset-2"
						onClick={() => void busyQ.refetch()}
					>
						Retry
					</button>
				</p>
			) : holds.length === 0 ? (
				<p className="text-muted-foreground text-xs">No appointment scheduled on this day.</p>
			) : (
				<ul className="flex flex-wrap gap-1.5">
					{holds.map(hold => (
						<li
							key={`${hold.start}-${hold.end}`}
							className="bg-background text-muted-foreground rounded-md border px-2 py-1 text-xs"
						>
							{formatBusyHoldRange(hold, timeZone)}
						</li>
					))}
				</ul>
			)}

			{overlaps ? (
				<p className="text-destructive text-xs leading-relaxed" role="alert">
					This time overlaps a scheduled appointment. Pick a different time on this day.
				</p>
			) : holds.length > 0 ? (
				<p className="text-muted-foreground text-xs leading-relaxed">
					This schedule is already Blocked, you can no longer schedule and appoint during this time of the day.
				</p>
			) : null}
		</div>
	)
}
