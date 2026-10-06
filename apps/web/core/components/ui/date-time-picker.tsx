"use client"

import * as React from "react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { addYears, format, startOfMonth } from "date-fns"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import {
	dateKeyToDate,
	dateToDateKey,
	joinDateTimeLocal,
	splitDateTimeLocal,
} from "@/core/lib/date-time-parts"
import { cn } from "@/core/lib/utils"

export interface DateTimeParts {
	date: string
	time: string
}

interface DateTimePickerProps {
	id: string
	/** `YYYY-MM-DD` */
	date: string
	/** `HH:mm` */
	time: string
	onChange: (next: DateTimeParts) => void
	/** Earliest selectable day, `YYYY-MM-DD`. */
	minDate?: string
	/** Earliest time (`HH:mm`) — applied only when the selected day equals `minDate`. */
	minTime?: string
	disabled?: boolean
	/** Visible labels; pass `null` when the caller renders its own label (points at `id`). */
	dateLabel?: string | null
	timeLabel?: string | null
	/** Accessible name prefix used when visible labels are hidden. */
	ariaLabel?: string
	/** `<input type="time">` step in seconds (e.g. 1800 for 30-minute steps). */
	timeStep?: number
	datePlaceholder?: string
	size?: "default" | "sm"
	className?: string
}

const TIME_INPUT_CLASS =
	"bg-background appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"

/** shadcn "Time Picker" pattern: calendar popover for the date + native time input beside it. */
export function DateTimePicker({
	id,
	date,
	time,
	onChange,
	minDate,
	minTime,
	disabled = false,
	dateLabel = "Date",
	timeLabel = "Time",
	ariaLabel,
	timeStep,
	datePlaceholder = "Select date",
	size = "default",
	className,
}: DateTimePickerProps) {
	const [open, setOpen] = React.useState(false)
	const selected = React.useMemo(() => dateKeyToDate(date), [date])
	const minDay = React.useMemo(() => dateKeyToDate(minDate), [minDate])
	const [today] = React.useState(() => new Date())
	const showLabels = dateLabel !== null || timeLabel !== null
	const dateTriggerId = showLabels ? `${id}-date` : id
	const timeInputId = `${id}-time`
	const compact = size === "sm"

	return (
		<div className={cn("flex min-w-0 flex-wrap gap-3", compact && "gap-2", className)}>
			<div className="flex min-w-0 flex-1 flex-col gap-1.5">
				{dateLabel !== null && showLabels ? (
					<Label htmlFor={dateTriggerId} className={cn(compact && "text-xs")}>
						{dateLabel}
					</Label>
				) : null}
				<Popover open={open} onOpenChange={setOpen}>
					<PopoverTrigger
						render={
							<Button
								id={dateTriggerId}
								type="button"
								variant="outline"
								disabled={disabled}
								data-empty={!selected}
								aria-label={showLabels ? undefined : ariaLabel ? `${ariaLabel} date` : undefined}
								className={cn(
									"data-[empty=true]:text-muted-foreground w-full min-w-36 justify-start gap-2 px-2.5 text-left font-normal",
									compact ? "h-8 text-xs" : "h-9"
								)}
							/>
						}
					>
						<HugeiconsIcon icon={Calendar03Icon} strokeWidth={2} className="size-4 shrink-0" />
						<span className="truncate">
							{selected ? format(selected, compact ? "MMM d, yyyy" : "PPP") : datePlaceholder}
						</span>
					</PopoverTrigger>
					<PopoverContent align="start" className="w-auto overflow-hidden p-0">
						<Calendar
							mode="single"
							captionLayout="dropdown"
							selected={selected}
							defaultMonth={selected ?? minDay ?? today}
							startMonth={startOfMonth(minDay ?? addYears(today, -1))}
							endMonth={addYears(today, 2)}
							disabled={minDay ? { before: minDay } : undefined}
							onSelect={next => {
								onChange({ date: next ? dateToDateKey(next) : "", time })
								if (next) setOpen(false)
							}}
						/>
					</PopoverContent>
				</Popover>
			</div>
			<div className={cn("flex w-32 shrink-0 flex-col gap-1.5", compact && "w-28")}>
				{timeLabel !== null && showLabels ? (
					<Label htmlFor={timeInputId} className={cn(compact && "text-xs")}>
						{timeLabel}
					</Label>
				) : null}
				<Input
					id={timeInputId}
					type="time"
					step={timeStep}
					min={minTime && minDate && date === minDate ? minTime : undefined}
					value={time}
					disabled={disabled}
					aria-label={showLabels ? undefined : `${ariaLabel ?? "Time"} time`}
					onChange={e => onChange({ date, time: e.target.value })}
					className={cn(TIME_INPUT_CLASS, compact ? "h-8 text-xs" : "h-9")}
				/>
			</div>
		</div>
	)
}

interface DateTimeLocalPickerProps extends Omit<
	DateTimePickerProps,
	"date" | "time" | "onChange" | "minDate" | "minTime"
> {
	/** `YYYY-MM-DDTHH:mm` (same contract as `<input type="datetime-local">`). */
	value: string
	onChange: (value: string) => void
	/** `YYYY-MM-DDTHH:mm` lower bound. */
	min?: string
}

/** Drop-in for `<input type="datetime-local">` built on {@link DateTimePicker}. */
export function DateTimeLocalPicker({ value, onChange, min, ...rest }: DateTimeLocalPickerProps) {
	const [draft, setDraft] = React.useState<DateTimeParts>(() => splitDateTimeLocal(value))
	const minParts = React.useMemo(() => splitDateTimeLocal(min), [min])

	React.useEffect(() => {
		if (!value) return
		setDraft(prev =>
			joinDateTimeLocal(prev.date, prev.time) === value ? prev : splitDateTimeLocal(value)
		)
	}, [value])

	return (
		<DateTimePicker
			{...rest}
			date={draft.date}
			time={draft.time}
			minDate={minParts.date || undefined}
			minTime={minParts.time || undefined}
			onChange={next => {
				setDraft(next)
				const joined = joinDateTimeLocal(next.date, next.time)
				if (joined) onChange(joined)
			}}
		/>
	)
}
