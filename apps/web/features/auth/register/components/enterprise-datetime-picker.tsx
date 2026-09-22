"use client"

import * as React from "react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format, isValid, parse, startOfDay } from "date-fns"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Input } from "@/core/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"

const DATETIME_VALUE_FORMAT = "yyyy-MM-dd'T'HH:mm"
const DATETIME_DISPLAY_FORMAT = "MMM d, yyyy 'at' h:mm a"

function parseDateTimeValue(value: string): Date | undefined {
	if (!value.trim()) return undefined
	const parsed = parse(value, DATETIME_VALUE_FORMAT, new Date())
	if (isValid(parsed)) return parsed
	const fallback = new Date(value)
	return isValid(fallback) ? fallback : undefined
}

function combineDateAndTime(date: Date, time: string): string {
	const [hours = "09", minutes = "00"] = time.split(":")
	const next = new Date(date)
	next.setHours(Number(hours) || 0, Number(minutes) || 0, 0, 0)
	return format(next, DATETIME_VALUE_FORMAT)
}

export function EnterpriseDateTimePicker({
	id,
	value,
	onChange,
	placeholder = "Select date & time",
	disabled,
	className,
}: {
	id: string
	value: string
	onChange: (value: string) => void
	placeholder?: string
	disabled?: boolean
	className?: string
}) {
	const selected = React.useMemo(() => parseDateTimeValue(value), [value])
	const [open, setOpen] = React.useState(false)
	const [month, setMonth] = React.useState(() => selected ?? new Date())
	const [time, setTime] = React.useState(() => (selected ? format(selected, "HH:mm") : "09:00"))

	React.useEffect(() => {
		if (!selected) return
		setMonth(selected)
		setTime(format(selected, "HH:mm"))
	}, [selected])

	const today = React.useMemo(() => startOfDay(new Date()), [])

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				render={
					<Button
						id={id}
						type="button"
						variant="outline"
						disabled={disabled}
						className={cn(
							"bg-muted/40 border-border/80 h-10 w-full justify-start gap-2 px-3 text-left font-normal shadow-none dark:border-white/15 dark:bg-[#0a1a3d]",
							!selected && "text-muted-foreground",
							className
						)}
					/>
				}
			>
				<HugeiconsIcon icon={Calendar03Icon} strokeWidth={2} className="size-4 shrink-0" />
				<span className="truncate">
					{selected ? format(selected, DATETIME_DISPLAY_FORMAT) : placeholder}
				</span>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-auto p-0">
				<div className="flex flex-col gap-3 p-2">
					<Calendar
						mode="single"
						selected={selected}
						month={month}
						onMonthChange={setMonth}
						disabled={{ before: today }}
						onSelect={date => {
							if (!date) {
								onChange("")
								return
							}
							onChange(combineDateAndTime(date, time))
							setMonth(date)
						}}
						className="rounded-md border p-2"
					/>
					<div className="flex items-center gap-2 px-1 pb-1">
						<label htmlFor={`${id}-time`} className="text-muted-foreground text-xs font-medium">
							Time (PHT)
						</label>
						<Input
							id={`${id}-time`}
							type="time"
							value={time}
							disabled={disabled}
							className="h-9 w-auto"
							onChange={e => {
								const nextTime = e.target.value || "09:00"
								setTime(nextTime)
								if (selected) {
									onChange(combineDateAndTime(selected, nextTime))
								}
							}}
						/>
					</div>
					<div className="flex justify-end gap-2 px-1 pb-1">
						<Button
							type="button"
							variant="ghost"
							size="sm"
							disabled={!value}
							onClick={() => {
								onChange("")
								setTime("09:00")
							}}
						>
							Clear
						</Button>
						<Button type="button" size="sm" onClick={() => setOpen(false)} disabled={!selected}>
							Done
						</Button>
					</div>
				</div>
			</PopoverContent>
		</Popover>
	)
}
