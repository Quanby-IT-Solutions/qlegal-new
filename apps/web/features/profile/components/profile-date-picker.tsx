"use client"

import * as React from "react"
import { ArrowDownIcon, Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import {
	eachMonthOfInterval,
	eachYearOfInterval,
	endOfYear,
	format,
	isAfter,
	isBefore,
	isValid,
	parse,
	startOfYear,
} from "date-fns"
import type { CaptionLabelProps, MonthGridProps } from "react-day-picker"

import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "@/core/components/ui/collapsible"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { ScrollArea } from "@/core/components/ui/scroll-area"
import { cn } from "@/core/lib/utils"

function parseProfileDate(value: string): Date | undefined {
	if (!value) return undefined
	const parsed = parse(value, "yyyy-MM-dd", new Date())
	return isValid(parsed) ? parsed : undefined
}

function formatProfileDate(date: Date | undefined): string {
	return date ? format(date, "yyyy-MM-dd") : ""
}

export function ProfileDatePicker({
	id,
	value,
	onChange,
	placeholder = "Select date",
	disabled,
	min,
	max,
	"aria-invalid": ariaInvalid,
	"aria-describedby": ariaDescribedBy,
}: {
	"id": string
	"value": string
	"onChange": (value: string) => void
	"placeholder"?: string
	"disabled"?: boolean
	/** Inclusive YYYY-MM-DD bound. Days before this are disabled. */
	"min"?: string
	/** Inclusive YYYY-MM-DD bound. Days after this are disabled. */
	"max"?: string
	"aria-invalid"?: boolean
	"aria-describedby"?: string
}) {
	const selected = React.useMemo(() => parseProfileDate(value), [value])
	const [open, setOpen] = React.useState(false)
	const [month, setMonth] = React.useState(() => selected ?? new Date())
	const [isYearView, setIsYearView] = React.useState(false)
	const startDate = React.useMemo(() => parseProfileDate(min ?? "") ?? new Date(1900, 0), [min])
	const endDate = React.useMemo(() => parseProfileDate(max ?? "") ?? new Date(2040, 11), [max])
	const years = React.useMemo(
		() =>
			eachYearOfInterval({
				start: startOfYear(startDate),
				end: endOfYear(endDate),
			}),
		[endDate, startDate]
	)

	// Depend on `value` (stable string), not a Date — parse() returns a new object each call.
	React.useEffect(() => {
		const next = parseProfileDate(value)
		if (!next) return
		setMonth(prev => (prev.getTime() === next.getTime() ? prev : next))
	}, [value])

	return (
		<Popover open={open} onOpenChange={setOpen}>
			<PopoverTrigger
				render={
					<Button
						id={id}
						type="button"
						variant="outline"
						disabled={disabled}
						aria-invalid={ariaInvalid}
						aria-describedby={ariaDescribedBy}
						className={cn(
							"w-full justify-start gap-2 px-3 text-left font-normal tabular-nums",
							!selected && "text-muted-foreground"
						)}
					/>
				}
			>
				<HugeiconsIcon icon={Calendar03Icon} strokeWidth={2} className="size-4" />
				<span>{selected ? format(selected, "MMM d, yyyy") : placeholder}</span>
			</PopoverTrigger>
			<PopoverContent align="start" className="w-auto p-0">
				<Calendar
					mode="single"
					selected={selected}
					onSelect={date => {
						onChange(formatProfileDate(date))
						if (date) {
							setMonth(date)
							setOpen(false)
						}
					}}
					month={month}
					onMonthChange={setMonth}
					defaultMonth={selected ?? month}
					startMonth={startDate}
					endMonth={endDate}
					disabled={[{ before: startDate }, { after: endDate }]}
					className="overflow-hidden rounded-md border p-2"
					classNames={{
						month_caption: "ml-2.5 mr-20 justify-start",
						nav: "absolute right-0 flex w-fit items-center",
					}}
					components={{
						CaptionLabel: (props: CaptionLabelProps) => (
							<ProfileDateCaptionLabel
								isYearView={isYearView}
								setIsYearView={setIsYearView}
								{...props}
							/>
						),
						MonthGrid: (props: MonthGridProps) => (
							<ProfileDateMonthGrid
								className={props.className}
								isYearView={isYearView}
								startDate={startDate}
								endDate={endDate}
								years={years}
								currentYear={month.getFullYear()}
								currentMonth={month.getMonth()}
								onMonthSelect={selectedMonth => {
									setMonth(selectedMonth)
									setIsYearView(false)
								}}
							>
								{props.children}
							</ProfileDateMonthGrid>
						),
					}}
				/>
			</PopoverContent>
		</Popover>
	)
}

function ProfileDateMonthGrid({
	className,
	children,
	isYearView,
	startDate,
	endDate,
	years,
	currentYear,
	currentMonth,
	onMonthSelect,
}: {
	className?: string
	children: React.ReactNode
	isYearView: boolean
	startDate: Date
	endDate: Date
	years: Date[]
	currentYear: number
	currentMonth: number
	onMonthSelect: (date: Date) => void
}) {
	const currentYearRef = React.useRef<HTMLDivElement>(null)
	const scrollAreaRef = React.useRef<HTMLDivElement>(null)

	React.useEffect(() => {
		if (!isYearView || !currentYearRef.current || !scrollAreaRef.current) return
		const viewport = scrollAreaRef.current.querySelector("[data-slot='scroll-area-viewport']")
		if (viewport instanceof HTMLElement) {
			viewport.scrollTop = currentYearRef.current.offsetTop
		}
	}, [isYearView])

	return (
		<div className="relative">
			<table className={className}>{children}</table>
			{isYearView ? (
				<div className="bg-background absolute inset-0 z-20 -mx-2 -mb-2">
					<div ref={scrollAreaRef} className="h-full">
						<ScrollArea className="h-full">
							{years.map(year => {
								const months = eachMonthOfInterval({
									start: startOfYear(year),
									end: endOfYear(year),
								})
								const isCurrentYear = year.getFullYear() === currentYear
								return (
									<div key={year.getFullYear()} ref={isCurrentYear ? currentYearRef : undefined}>
										<ProfileDateCollapsibleYear
											title={year.getFullYear().toString()}
											open={isCurrentYear}
										>
											<div className="grid grid-cols-3 gap-2">
												{months.map(month => {
													const disabled = isBefore(month, startDate) || isAfter(month, endDate)
													const selected =
														month.getMonth() === currentMonth && year.getFullYear() === currentYear
													return (
														<Button
															key={month.getTime()}
															type="button"
															variant={selected ? "default" : "outline"}
															size="sm"
															className="h-7"
															disabled={disabled}
															onClick={() => onMonthSelect(month)}
														>
															{format(month, "MMM")}
														</Button>
													)
												})}
											</div>
										</ProfileDateCollapsibleYear>
									</div>
								)
							})}
						</ScrollArea>
					</div>
				</div>
			) : null}
		</div>
	)
}

function ProfileDateCaptionLabel({
	children,
	isYearView,
	setIsYearView,
}: {
	isYearView: boolean
	setIsYearView: React.Dispatch<React.SetStateAction<boolean>>
} & React.HTMLAttributes<HTMLSpanElement>) {
	return (
		<Button
			className="data-open:text-muted-foreground/80 -ms-2 flex items-center gap-2 text-sm font-medium hover:bg-transparent"
			variant="ghost"
			size="sm"
			type="button"
			onClick={() => setIsYearView(prev => !prev)}
			data-state={isYearView ? "open" : "closed"}
		>
			{children}
			<HugeiconsIcon
				icon={ArrowDownIcon}
				strokeWidth={2}
				className="text-muted-foreground/80 size-4 shrink-0 transition-transform duration-200 in-data-open:rotate-180"
				aria-hidden="true"
			/>
		</Button>
	)
}

function ProfileDateCollapsibleYear({
	title,
	children,
	open,
}: {
	title: string
	children: React.ReactNode
	open?: boolean
}) {
	return (
		<Collapsible className="border-t px-2 py-1.5" defaultOpen={open}>
			<CollapsibleTrigger
				render={
					<Button
						type="button"
						className="flex w-full justify-start gap-2 text-sm font-medium hover:bg-transparent"
						variant="ghost"
						size="sm"
					/>
				}
			>
				<HugeiconsIcon
					icon={ArrowDownIcon}
					strokeWidth={2}
					className="text-muted-foreground/80 size-4 shrink-0 transition-transform duration-200 in-data-open:rotate-180"
					aria-hidden="true"
				/>
				{title}
			</CollapsibleTrigger>
			<CollapsibleContent className="h-(--collapsible-panel-height) overflow-hidden px-3 py-1 text-sm transition-all data-ending-style:h-0 data-starting-style:h-0">
				{children}
			</CollapsibleContent>
		</Collapsible>
	)
}
