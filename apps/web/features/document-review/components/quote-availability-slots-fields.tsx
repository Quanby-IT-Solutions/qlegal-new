"use client"

import * as React from "react"
import { format, startOfDay } from "date-fns"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { ScrollArea } from "@/core/components/ui/scroll-area"

/** Keep in sync with backend `QUOTE_PROPOSED_SLOT_COUNT`. */
export const QUOTE_AVAILABILITY_SLOT_COUNT = 5

export function emptyQuoteAvailabilitySlotValues(): string[] {
	return Array.from({ length: QUOTE_AVAILABILITY_SLOT_COUNT }, () => "")
}

export function isoFromDatetimeLocal(value: string): string {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) {
		throw new Error("Each offered time must be a valid date and time")
	}
	return date.toISOString()
}

export function parseRequiredQuoteAvailabilitySlots(values: string[]): string[] {
	const filled = values.map(value => value.trim()).filter(Boolean)
	if (filled.length !== QUOTE_AVAILABILITY_SLOT_COUNT) {
		throw new Error(`Offer exactly ${QUOTE_AVAILABILITY_SLOT_COUNT} available times`)
	}
	return filled.map(isoFromDatetimeLocal)
}

/** Every 30-minute start across the day — the platform operates 24 hours. */
const TIME_SLOTS = Array.from({ length: 48 }, (_, index) => {
	const hours = String(Math.floor(index / 2)).padStart(2, "0")
	return `${hours}:${index % 2 === 0 ? "00" : "30"}`
})

const DEFAULT_SCROLL_TIME = "08:00"

function toDatetimeLocalValue(date: Date, time: string): string {
	return `${format(date, "yyyy-MM-dd")}T${time}`
}

function formatSelectedSlot(value: string): string {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return value
	return format(date, "MMM d, h:mm a")
}

function isPastSlotTime(date: Date, time: string, now: Date): boolean {
	const slotDate = new Date(toDatetimeLocalValue(date, time))
	return slotDate.getTime() <= now.getTime()
}

export function QuoteAvailabilitySlotsFields({
	values,
	onChange,
	disabled = false,
}: {
	values: string[]
	onChange: (values: string[]) => void
	disabled?: boolean
}) {
	const today = React.useMemo(() => startOfDay(new Date()), [])
	const now = new Date()
	const [date, setDate] = React.useState<Date>(today)
	const [activeSlotIndex, setActiveSlotIndex] = React.useState<number | null>(null)
	const slotValues = React.useMemo(
		() =>
			Array.from(
				{ length: QUOTE_AVAILABILITY_SLOT_COUNT },
				(_, index) => values[index]?.trim() ?? ""
			),
		[values]
	)
	const selectedSlots = slotValues.filter(Boolean)
	const activeSlotValue = activeSlotIndex === null ? "" : (slotValues[activeSlotIndex] ?? "")
	const timeListRef = React.useRef<HTMLDivElement>(null)

	React.useEffect(() => {
		if (activeSlotIndex === null) return
		const frame = requestAnimationFrame(() => {
			const list = timeListRef.current
			if (!list) return
			const selected = list.querySelector<HTMLElement>("[data-selected='true']")
			const firstOpen = list.querySelector<HTMLElement>("button[data-time]:not(:disabled)")
			const firstOpenTime = firstOpen?.dataset.time ?? DEFAULT_SCROLL_TIME
			const scrollTime = firstOpenTime > DEFAULT_SCROLL_TIME ? firstOpenTime : DEFAULT_SCROLL_TIME
			const target = selected ?? list.querySelector<HTMLElement>(`[data-time='${scrollTime}']`)
			const viewport = list.closest<HTMLElement>("[data-slot='scroll-area-viewport']")
			if (!target || !viewport) return
			viewport.scrollTop +=
				target.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 8
		})
		return () => cancelAnimationFrame(frame)
	}, [activeSlotIndex, date])

	React.useEffect(() => {
		if (activeSlotIndex === null) return
		const activeDate = activeSlotValue ? new Date(activeSlotValue) : today
		setDate(Number.isNaN(activeDate.getTime()) ? today : startOfDay(activeDate))
	}, [activeSlotIndex, activeSlotValue, today])

	function emitSlot(index: number, value: string) {
		const next = [...slotValues]
		next[index] = value
		onChange(next)
	}

	function selectSlotTime(time: string) {
		if (activeSlotIndex === null) return
		const value = toDatetimeLocalValue(date, time)
		emitSlot(activeSlotIndex, value)
		setActiveSlotIndex(null)
	}

	return (
		<section className="space-y-3">
			<div className="space-y-1">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<h3 className="text-sm font-medium">ENP availability</h3>
					<span className="text-muted-foreground text-xs">
						{selectedSlots.length} of {QUOTE_AVAILABILITY_SLOT_COUNT} selected
					</span>
				</div>
				<p className="text-muted-foreground text-xs leading-relaxed">
					Offer {QUOTE_AVAILABILITY_SLOT_COUNT} times the notary may be available. The client picks
					one when they accept the quote.
				</p>
			</div>
			<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
				{slotValues.map((slot, index) => (
					<Button
						key={index}
						type="button"
						variant="outline"
						className={
							slot
								? "border-primary/30 bg-primary/10 text-foreground hover:bg-primary/15 h-14 w-full flex-col items-start gap-0.5 px-3 text-left"
								: "h-14 w-full flex-col items-start gap-0.5 px-3 text-left"
						}
						disabled={disabled}
						onClick={() => setActiveSlotIndex(index)}
						aria-label={slot ? formatSelectedSlot(slot) : `Slot ${index + 1}`}
					>
						<span className="text-muted-foreground text-[0.6875rem] font-normal">
							Slot {index + 1}
						</span>
						<span className="w-full truncate text-xs font-medium">
							{slot ? formatSelectedSlot(slot) : `Slot ${index + 1}`}
						</span>
					</Button>
				))}
			</div>
			<Dialog
				open={activeSlotIndex !== null}
				onOpenChange={open => {
					if (!open) setActiveSlotIndex(null)
				}}
				disablePointerDismissal
			>
				<DialogContent className="w-full max-w-[calc(100%-1.5rem)] p-0 sm:max-w-2xl">
					<DialogHeader className="border-b px-4 pt-4 pb-3">
						<DialogTitle>
							Select slot {activeSlotIndex === null ? "" : activeSlotIndex + 1}
						</DialogTitle>
						<DialogDescription>
							Choose one date and time. This replaces only the selected slot.
						</DialogDescription>
					</DialogHeader>
					<div className="flex max-sm:flex-col">
						<Calendar
							className="p-2 sm:pe-5"
							disabled={[{ before: today }]}
							mode="single"
							onSelect={newDate => {
								if (newDate) setDate(newDate)
							}}
							selected={date}
						/>
						<div className="relative w-full max-sm:h-48 sm:w-44">
							<div className="absolute inset-0 py-4 max-sm:border-t">
								<ScrollArea className="h-full sm:border-s">
									<div className="space-y-3">
										<div className="flex h-5 shrink-0 items-center px-5">
											<p className="text-sm font-medium">{format(date, "EEEE, d")}</p>
										</div>
										<div ref={timeListRef} className="grid gap-1.5 px-5 max-sm:grid-cols-2">
											{TIME_SLOTS.map(time => {
												const value = toDatetimeLocalValue(date, time)
												const selected = activeSlotValue === value
												const pastTime = isPastSlotTime(date, time, now)
												const takenByOtherSlot = slotValues.some(
													(slot, index) => index !== activeSlotIndex && slot === value
												)
												return (
													<Button
														key={time}
														type="button"
														data-time={time}
														data-selected={selected}
														className="w-full"
														disabled={disabled || pastTime || takenByOtherSlot}
														onClick={() => selectSlotTime(time)}
														size="sm"
														variant={selected ? "default" : "outline"}
													>
														{time}
													</Button>
												)
											})}
										</div>
									</div>
								</ScrollArea>
							</div>
						</div>
					</div>
					{activeSlotIndex !== null && activeSlotValue ? (
						<DialogFooter>
							<Button
								type="button"
								variant="outline"
								onClick={() => {
									emitSlot(activeSlotIndex, "")
									setActiveSlotIndex(null)
								}}
								disabled={disabled}
							>
								Clear slot
							</Button>
						</DialogFooter>
					) : null}
				</DialogContent>
			</Dialog>
		</section>
	)
}
