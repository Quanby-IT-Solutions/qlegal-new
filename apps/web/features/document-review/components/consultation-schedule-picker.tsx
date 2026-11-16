"use client"

import * as React from "react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { CONSULTATION_BOOKING_HOLD_MINUTES } from "@repo/contracts"

import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { DateTimePicker } from "@/core/components/ui/date-time-picker"
import { cn } from "@/core/lib/utils"
import { useEnpOpenSlotsQuery } from "@/features/appointments/api/appointments.hooks"
import { TakenSchedulesForDay } from "@/features/appointments/components/taken-schedules-for-day"

import {
	CONSULTATION_TIME_STEP_MINUTES,
	formatConsultationSchedule,
	isFutureSlot,
	isSameSlot,
	manilaTodayDateKey,
	splitManilaIso,
	toManilaIso,
} from "../lib/consultation-schedule"

interface ConsultationSchedulePickerProps {
	value: string | null
	onChange: (iso: string | null) => void
	durationMinutes: number
	/** When a specific lawyer is known, offer their open slots (falls back to free date/time). */
	enpId?: string | null
	id?: string
	/** Inline schedule conflict (e.g. another client just took the slot). */
	error?: string | null
}

/** Free date + time (30-minute steps, Manila). Emits a future ISO or null. */
export function ConsultationDateTimeFields({
	value,
	onChange,
	id,
	showTakenSchedules = false,
	excludeReviewId,
	durationMinutes,
}: Pick<ConsultationSchedulePickerProps, "value" | "onChange"> & {
	id: string
	durationMinutes?: number
	/** Send Quote: show taken/busy holds for the selected Manila day. */
	showTakenSchedules?: boolean
	excludeReviewId?: string | null
}) {
	const [draft, setDraft] = React.useState(() => splitManilaIso(value))
	const today = manilaTodayDateKey()

	React.useEffect(() => {
		if (!value) return
		setDraft(prev =>
			isSameSlot(toManilaIso(prev.date, prev.time), value) ? prev : splitManilaIso(value)
		)
	}, [value])

	function update(next: { date: string; time: string }) {
		setDraft(next)
		const iso = toManilaIso(next.date, next.time)
		onChange(iso && isFutureSlot(iso) ? iso : null)
	}

	const pastSelection = Boolean(draft.date && draft.time) && !value
	const holdMinutes = Math.max(
		CONSULTATION_BOOKING_HOLD_MINUTES,
		typeof durationMinutes === "number" && durationMinutes > 0 ? durationMinutes : 0
	)

	return (
		<div className="space-y-2">
			<DateTimePicker
				id={id}
				date={draft.date}
				time={draft.time}
				onChange={update}
				minDate={today}
				minTime={splitManilaIso(new Date().toISOString()).time}
				timeStep={CONSULTATION_TIME_STEP_MINUTES * 60}
				timeLabel="Time (PHT)"
			/>
			{pastSelection ? (
				<p className="text-destructive text-xs">Choose a time in the future.</p>
			) : null}
			{showTakenSchedules ? (
				<TakenSchedulesForDay
					scheduledAt={value}
					excludeReviewId={excludeReviewId}
					holdMinutes={holdMinutes}
				/>
			) : null}
		</div>
	)
}

function EnpOpenSlotOptions({
	enpId,
	value,
	onChange,
	id,
	hasError = false,
}: Pick<ConsultationSchedulePickerProps, "value" | "onChange"> & {
	enpId: string
	id: string
	hasError?: boolean
}) {
	const slotsQ = useEnpOpenSlotsQuery(enpId, { purpose: "consultation" })
	const slots = (slotsQ.data?.slots ?? []).filter(iso => isFutureSlot(iso))

	if (slotsQ.isPending) return <LoadingState message="Loading available times…" />
	if (slotsQ.isError) {
		return (
			<ErrorState message="Could not load available times." onRetry={() => void slotsQ.refetch()} />
		)
	}
	if (slots.length === 0) {
		return (
			<div className="space-y-2">
				<p className="text-muted-foreground text-xs leading-relaxed">
					This lawyer has no open slots in the next two weeks. Suggest a date and time instead.
				</p>
				<ConsultationDateTimeFields value={value} onChange={onChange} id={id} />
			</div>
		)
	}

	return (
		<div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
			{slots.slice(0, 48).map(iso => {
				const selected = isSameSlot(value, iso)
				return (
					<button
						key={iso}
						type="button"
						aria-pressed={selected}
						onClick={() => onChange(iso)}
						className={cn(
							"rounded-lg border px-3 py-2 text-left text-sm transition-colors",
							"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
							selected
								? hasError
									? "border-destructive bg-destructive/5 ring-destructive/30 ring-1"
									: "border-primary bg-primary/5 ring-primary/25 ring-1"
								: "hover:bg-muted/50"
						)}
					>
						{formatConsultationSchedule(iso)}
					</button>
				)
			})}
		</div>
	)
}

export function ConsultationSchedulePicker({
	value,
	onChange,
	durationMinutes,
	enpId = null,
	id = "consultation-schedule",
	error = null,
}: ConsultationSchedulePickerProps) {
	const hasError = Boolean(error?.trim())
	return (
		<section
			id={id}
			aria-invalid={hasError || undefined}
			className="space-y-3"
		>
			<div className="flex items-start gap-3">
				<div
					className={cn(
						"mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border",
						hasError
							? "border-destructive/30 bg-destructive/10 text-destructive"
							: "border-primary/20 bg-primary/10 text-primary"
					)}
				>
					<HugeiconsIcon icon={Calendar03Icon} strokeWidth={1.75} className="size-4" />
				</div>
				<div className="min-w-0">
					<h3
						className={cn(
							"text-sm font-semibold tracking-tight",
							hasError ? "text-destructive" : undefined
						)}
					>
						When should we meet?
					</h3>
					{hasError ? (
						<p className="text-destructive mt-0.5 text-xs leading-relaxed" role="alert">
							{error}
						</p>
					) : (
						<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
							Pick your preferred date and time (Philippine time). Booking holds 1 hour, so the
							time it ends cannot be booked. The lawyer confirms it with their quote.
						</p>
					)}
				</div>
			</div>
			{enpId ? (
				<EnpOpenSlotOptions
					enpId={enpId}
					value={value}
					onChange={onChange}
					id={`${id}-fields`}
					hasError={hasError}
				/>
			) : (
				<ConsultationDateTimeFields value={value} onChange={onChange} id={`${id}-fields`} />
			)}
			{value ? (
				<p
					className={cn(
						"rounded-lg border px-3 py-2 text-sm font-medium",
						hasError
							? "border-destructive/40 bg-destructive/5 text-destructive"
							: "border-primary/25 bg-primary/5"
					)}
				>
					{formatConsultationSchedule(value, durationMinutes)}
				</p>
			) : null}
		</section>
	)
}
