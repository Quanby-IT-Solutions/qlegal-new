"use client"

import * as React from "react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { addYears, format, startOfMonth } from "date-fns"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { SelectAppearanceContext } from "@/core/components/ui/select"
import {
	dateKeyToDate,
	dateToDateKey,
	formatTime12Text,
	joinDateTimeLocal,
	joinTime12,
	normalizeTime12Text,
	parseTime12Text,
	splitDateTimeLocal,
	splitTime12,
	type Meridiem,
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
	/** Latest selectable day, `YYYY-MM-DD` (e.g. today for past-or-current facts). */
	maxDate?: string
	/** Remove the default calendar navigation window for schedules that may use any date. */
	allowAnyDateRange?: boolean
	disabled?: boolean
	/** Visible labels; pass `null` when the caller renders its own label (points at `id`). */
	dateLabel?: string | null
	timeLabel?: string | null
	/** Accessible name prefix used when visible labels are hidden. */
	ariaLabel?: string
	/** @deprecated Ignored — the time is typed freely as `hh:mm`. */
	timeStep?: number
	datePlaceholder?: string
	size?: "default" | "sm"
	className?: string
}

/** shadcn "Time Picker" pattern: calendar popover for the date + native time input beside it. */
export function DateTimePicker({
	id,
	date,
	time,
	onChange,
	minDate,
	minTime,
	maxDate,
	allowAnyDateRange = false,
	disabled = false,
	dateLabel = "Date",
	timeLabel = "Time",
	ariaLabel,
	datePlaceholder = "Select date",
	size = "default",
	className,
}: DateTimePickerProps) {
	const quoteLayout = React.useContext(SelectAppearanceContext)
	const [open, setOpen] = React.useState(false)
	const selected = React.useMemo(() => dateKeyToDate(date), [date])
	const minDay = React.useMemo(() => dateKeyToDate(minDate), [minDate])
	const maxDay = React.useMemo(() => dateKeyToDate(maxDate), [maxDate])
	const [today] = React.useState(() => new Date())
	const showLabels = dateLabel !== null || timeLabel !== null
	const dateTriggerId = showLabels ? `${id}-date` : id
	const timeInputId = `${id}-time`
	const compact = size === "sm"

	return (
		<div
			className={cn(
				"grid min-w-0 gap-3 sm:grid-cols-2",
				quoteLayout ? "grid-cols-[minmax(0,1fr)_auto] gap-2" : "grid-cols-1",
				compact && "gap-2",
				className
			)}
		>
			<div className="flex min-w-0 flex-col gap-1.5">
				{dateLabel !== null && showLabels ? (
					<Label htmlFor={dateTriggerId} className={cn("whitespace-nowrap", compact && "text-xs")}>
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
									"data-[empty=true]:text-muted-foreground w-full min-w-0 justify-start gap-2 px-2.5 text-left font-normal",
									compact ? "h-8 text-xs" : "h-9"
								)}
							/>
						}
					>
						<HugeiconsIcon icon={Calendar03Icon} strokeWidth={2} className="size-4 shrink-0" />
						<span className="truncate">
							{selected ? (
								<>
									<span className={quoteLayout ? "sm:hidden" : "hidden"}>
										{format(selected, "MMM d, yyyy")}
									</span>
									<span className={quoteLayout ? "hidden sm:inline" : ""}>
										{format(selected, compact ? "MMM d, yyyy" : "PPP")}
									</span>
								</>
							) : (
								datePlaceholder
							)}
						</span>
					</PopoverTrigger>
					<PopoverContent align="start" className="w-auto overflow-hidden p-0">
						<Calendar
							mode="single"
							captionLayout="dropdown"
							selected={selected}
							defaultMonth={selected ?? minDay ?? today}
							startMonth={
								allowAnyDateRange ? undefined : startOfMonth(minDay ?? addYears(today, -1))
							}
							endMonth={allowAnyDateRange ? undefined : (maxDay ?? addYears(today, 2))}
							disabled={
								minDay || maxDay
									? [
											...(minDay ? [{ before: minDay }] : []),
											...(maxDay ? [{ after: maxDay }] : []),
										]
									: undefined
							}
							onSelect={next => {
								onChange({ date: next ? dateToDateKey(next) : "", time })
								if (next) setOpen(false)
							}}
						/>
					</PopoverContent>
				</Popover>
			</div>
			<div className="flex min-w-0 flex-col gap-1.5">
				{timeLabel !== null && showLabels ? (
					<Label htmlFor={timeInputId} className={cn("whitespace-nowrap", compact && "text-xs")}>
						{timeLabel}
					</Label>
				) : null}
				<TimeField
					id={timeInputId}
					time={time}
					minTime={minTime && minDate && date === minDate ? minTime : undefined}
					disabled={disabled}
					ariaLabel={showLabels ? undefined : (ariaLabel ?? "Time")}
					compact={compact}
					onChange={next => onChange({ date, time: next })}
				/>
			</div>
		</div>
	)
}

function toTimeText(time: string): string {
	const { hour, minute } = splitTime12(time)
	return hour ? `${hour.padStart(2, "0")}:${minute}` : ""
}

interface TimeFieldProps {
	id: string
	/** `HH:mm`, or "" when unset. */
	time: string
	/** Earliest selectable `HH:mm`; disables AM when it falls in the afternoon. */
	minTime?: string
	disabled: boolean
	ariaLabel?: string
	compact: boolean
	onChange: (time: string) => void
}

/** Typed `hh:mm` field plus an AM/PM select that is always visible (defaults to AM). */
function TimeField({ id, time, minTime, disabled, ariaLabel, compact, onChange }: TimeFieldProps) {
	const quoteLayout = React.useContext(SelectAppearanceContext)
	const [text, setText] = React.useState(() => toTimeText(time))
	const [meridiem, setMeridiem] = React.useState<Meridiem>(() => splitTime12(time).meridiem)

	React.useEffect(() => {
		if (!time) return
		setText(prev => {
			const parsed = parseTime12Text(prev)
			const current = parsed ? joinTime12({ ...parsed, meridiem: splitTime12(time).meridiem }) : ""
			return current === time ? prev : toTimeText(time)
		})
		setMeridiem(splitTime12(time).meridiem)
	}, [time])

	/** Propagate only complete `hh:mm` (or "" after blur clear) — never wipe parent mid-keystroke. */
	function emitComplete(nextText: string, nextMeridiem: Meridiem) {
		const parsed = parseTime12Text(nextText)
		if (!parsed) return
		const next = joinTime12({ ...parsed, meridiem: nextMeridiem })
		if (next !== time) onChange(next)
	}

	const amDisabled = Boolean(minTime) && minTime! > "11:59"
	const label = (part: string) => (ariaLabel ? `${ariaLabel} ${part}` : undefined)

	return (
		<div className="flex min-w-0 items-center gap-1.5">
			<Input
				id={id}
				type="text"
				inputMode="numeric"
				autoComplete="off"
				placeholder="--:--"
				maxLength={5}
				value={text}
				disabled={disabled}
				aria-label={label("time")}
				onChange={e => {
					const next = formatTime12Text(e.target.value)
					setText(next)
					emitComplete(next, meridiem)
				}}
				onBlur={() => {
					const next = normalizeTime12Text(text)
					setText(next)
					if (!next) {
						if (time) onChange("")
						return
					}
					emitComplete(next, meridiem)
				}}
				className={cn(
					"bg-background min-w-0 tabular-nums",
					compact ? "h-8 w-16 text-xs" : quoteLayout ? "h-9 w-16 px-2 sm:w-20" : "h-9 w-20"
				)}
			/>
			<NativeSelect
				value={meridiem}
				disabled={disabled}
				aria-label={label("AM or PM") ?? "AM or PM"}
				onChange={e => {
					const next = e.target.value as Meridiem
					setMeridiem(next)
					emitComplete(text, next)
				}}
				className={cn(
					"[&_select]:bg-background min-w-0 shrink-0 [&_select]:pr-7",
					compact
						? "w-16 [&_select]:h-8 [&_select]:text-xs"
						: quoteLayout
							? "w-16 sm:w-[4.5rem] [&_select]:h-9"
							: "w-[4.5rem] [&_select]:h-9"
				)}
			>
				<NativeSelectOption value="AM" disabled={amDisabled}>
					AM
				</NativeSelectOption>
				<NativeSelectOption value="PM">PM</NativeSelectOption>
			</NativeSelect>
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
