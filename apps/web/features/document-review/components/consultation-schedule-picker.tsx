"use client"

import * as React from "react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { ErrorState, LoadingState } from "@/core/components/shared-states"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { cn } from "@/core/lib/utils"
import { useEnpOpenSlotsQuery } from "@/features/appointments/api/appointments.hooks"

import {
	CONSULTATION_TIME_STEP_MINUTES,
	formatConsultationSchedule,
	isFutureSlot,
	isSameSlot,
	manilaTodayDateKey,
	splitManilaIso,
	toManilaIso,
} from "../lib/consultation-schedule"

const TIME_OPTIONS = Array.from({ length: (24 * 60) / CONSULTATION_TIME_STEP_MINUTES }, (_, i) => {
	const minutes = i * CONSULTATION_TIME_STEP_MINUTES
	const value = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
	const hour12 = Math.floor(minutes / 60) % 12 || 12
	const label = `${hour12}:${String(minutes % 60).padStart(2, "0")} ${minutes < 720 ? "AM" : "PM"}`
	return { value, label }
})

interface ConsultationSchedulePickerProps {
	value: string | null
	onChange: (iso: string | null) => void
	durationMinutes: number
	/** When a specific lawyer is known, offer their open slots (falls back to free date/time). */
	enpId?: string | null
	id?: string
}

/** Free date + time (30-minute steps, Manila). Emits a future ISO or null. */
export function ConsultationDateTimeFields({
	value,
	onChange,
	id,
}: Pick<ConsultationSchedulePickerProps, "value" | "onChange"> & { id: string }) {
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

	const timeOptions =
		draft.date === today
			? TIME_OPTIONS.filter(option => isFutureSlot(toManilaIso(draft.date, option.value)))
			: TIME_OPTIONS
	const pastSelection = Boolean(draft.date && draft.time) && !value

	return (
		<div className="space-y-2">
			<div className="grid gap-2 sm:grid-cols-2">
				<div className="space-y-1.5">
					<Label htmlFor={`${id}-date`}>Date</Label>
					<Input
						id={`${id}-date`}
						type="date"
						min={today}
						value={draft.date}
						onChange={e => update({ ...draft, date: e.target.value })}
					/>
				</div>
				<div className="space-y-1.5">
					<Label htmlFor={`${id}-time`}>Time</Label>
					<Select
						value={draft.time || null}
						onValueChange={next => update({ ...draft, time: typeof next === "string" ? next : "" })}
					>
						<SelectTrigger id={`${id}-time`} className="w-full">
							<SelectValue>
								{(selected: string | null) =>
									selected
										? (TIME_OPTIONS.find(option => option.value === selected)?.label ?? selected)
										: "Select time"
								}
							</SelectValue>
						</SelectTrigger>
						<SelectContent>
							{timeOptions.map(option => (
								<SelectItem key={option.value} value={option.value}>
									{option.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>
			</div>
			{pastSelection ? (
				<p className="text-destructive text-xs">Choose a time in the future.</p>
			) : null}
		</div>
	)
}

function EnpOpenSlotOptions({
	enpId,
	value,
	onChange,
	id,
}: Pick<ConsultationSchedulePickerProps, "value" | "onChange"> & { enpId: string; id: string }) {
	const slotsQ = useEnpOpenSlotsQuery(enpId)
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
							selected ? "border-primary bg-primary/5 ring-primary/25 ring-1" : "hover:bg-muted/50"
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
}: ConsultationSchedulePickerProps) {
	return (
		<section className="space-y-3">
			<div className="flex items-start gap-3">
				<div className="border-primary/20 bg-primary/10 text-primary mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border">
					<HugeiconsIcon icon={Calendar03Icon} strokeWidth={1.75} className="size-4" />
				</div>
				<div className="min-w-0">
					<h3 className="text-sm font-semibold tracking-tight">When should we meet?</h3>
					<p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">
						Pick your preferred date and time (Philippine time). The lawyer confirms it with their
						quote.
					</p>
				</div>
			</div>
			{enpId ? (
				<EnpOpenSlotOptions enpId={enpId} value={value} onChange={onChange} id={id} />
			) : (
				<ConsultationDateTimeFields value={value} onChange={onChange} id={id} />
			)}
			{value ? (
				<p className="border-primary/25 bg-primary/5 rounded-lg border px-3 py-2 text-sm font-medium">
					{formatConsultationSchedule(value, durationMinutes)}
				</p>
			) : null}
		</section>
	)
}
