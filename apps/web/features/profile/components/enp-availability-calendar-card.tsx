"use client"

import * as React from "react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { EnpWeeklyAvailability, GetMyEnpAvailabilityResult, UpdateMyEnpAvailability } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Switch } from "@/core/components/ui/switch"
import { toDateKeyInZone } from "@/core/lib/to-date-key-in-zone"
import { cn } from "@/core/lib/utils"
import {
	useMyEnpAvailabilityQuery,
	useUpdateMyEnpAvailabilityMutation,
} from "@/features/appointments/api/appointments.hooks"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import {
	ALL_DAY_TIMES,
	defaultBusinessHourTimes,
	formatTimeAmPm,
	minutesToTimeLabel,
	SLOT_STEP_MINUTES,
} from "@/features/profile/lib/enp-sample-schedule"

type WeekdayKey = keyof EnpWeeklyAvailability
type AvailabilityPurpose = "notarization" | "consultation"

const PURPOSE_TABS: { id: AvailabilityPurpose; label: string }[] = [
	{ id: "notarization", label: "Notarization" },
	{ id: "consultation", label: "Consultation" },
]

const DEFAULT_TIME_ZONE = "Asia/Manila"

/** Monday-first display order; keys follow JS `getDay()` (0 = Sunday). */
const WEEKDAYS: { key: WeekdayKey; label: string; short: string }[] = [
	{ key: "1", label: "Monday", short: "Mon" },
	{ key: "2", label: "Tuesday", short: "Tue" },
	{ key: "3", label: "Wednesday", short: "Wed" },
	{ key: "4", label: "Thursday", short: "Thu" },
	{ key: "5", label: "Friday", short: "Fri" },
	{ key: "6", label: "Saturday", short: "Sat" },
	{ key: "0", label: "Sunday", short: "Sun" },
]

const BUSINESS_HOURS = defaultBusinessHourTimes()

/** Six-hour views so a 24-hour day stays scannable (12 slots each). */
const DAY_PERIODS = [
	{ label: "Overnight", range: "12 AM – 6 AM" },
	{ label: "Morning", range: "6 AM – 12 PM" },
	{ label: "Afternoon", range: "12 PM – 6 PM" },
	{ label: "Evening", range: "6 PM – 12 AM" },
].map((period, index) => ({ ...period, times: ALL_DAY_TIMES.slice(index * 12, index * 12 + 12) }))

function emptyWeek(): EnpWeeklyAvailability {
	return { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] }
}

function sortTimes(times: Iterable<string>): string[] {
	return [...new Set(times)].toSorted()
}

function timeToMinutes(time: string): number {
	const [hours, minutes] = time.split(":").map(Number)
	return (hours ?? 0) * 60 + (minutes ?? 0)
}

function formatRangeEnd(endMinutes: number): string {
	return formatTimeAmPm(minutesToTimeLabel(endMinutes % (24 * 60)))
}

/** "9:00 AM – 5:00 PM, 8:00 PM – 10:00 PM" from a day's open start times. */
function summarizeDayHours(times: readonly string[]): string {
	if (times.length === 0) return "Closed"
	if (times.length === ALL_DAY_TIMES.length) return "Open 24 hours"
	const ranges: Array<[number, number]> = []
	for (const time of times) {
		const start = timeToMinutes(time)
		const last = ranges.at(-1)
		if (last && last[1] === start) last[1] = start + SLOT_STEP_MINUTES
		else ranges.push([start, start + SLOT_STEP_MINUTES])
	}
	const labels = ranges.map(
		([start, end]) => `${formatTimeAmPm(minutesToTimeLabel(start))} – ${formatRangeEnd(end)}`
	)
	return labels.length > 2
		? `${labels.slice(0, 2).join(", ")} +${labels.length - 2} more`
		: labels.join(", ")
}

function busiestPeriodIndex(week: EnpWeeklyAvailability): number {
	const counts = DAY_PERIODS.map(period => {
		const periodTimes = new Set(period.times)
		return Object.values(week).reduce(
			(sum, times) => sum + times.filter(time => periodTimes.has(time)).length,
			0
		)
	})
	const max = Math.max(...counts)
	return max > 0 ? counts.indexOf(max) : 1
}

export function EnpAvailabilityCalendarCard({
	className,
	title = "Schedule & Availability",
	description,
	purposes = ["notarization", "consultation"],
	source,
}: {
	className?: string
	title?: string
	description?: string
	/** Lawyers only set consultation hours. ENPs switch between both. */
	purposes?: AvailabilityPurpose[]
	/** When set, edit another person's schedule instead of the signed-in ENP. */
	source?: {
		data: GetMyEnpAvailabilityResult | undefined
		isPending: boolean
		isSaving: boolean
		save: (input: UpdateMyEnpAvailability) => Promise<unknown>
	}
}) {
	const [todayKey] = React.useState(() => toDateKeyInZone(new Date(), DEFAULT_TIME_ZONE))
	const selfQuery = useMyEnpAvailabilityQuery({
		fromDate: todayKey,
		toDate: todayKey,
		enabled: !source,
	})
	const selfSave = useUpdateMyEnpAvailabilityMutation()
	const availability = source?.data ?? selfQuery.data
	const isPending = source ? source.isPending : selfQuery.isPending
	const isSaving = source ? source.isSaving : selfSave.isPending

	const availablePurposes = PURPOSE_TABS.filter(tab => purposes.includes(tab.id))
	const [purpose, setPurpose] = React.useState<AvailabilityPurpose>(
		availablePurposes[0]?.id ?? "notarization"
	)
	const activePurpose = availablePurposes.some(tab => tab.id === purpose)
		? purpose
		: (availablePurposes[0]?.id ?? "notarization")
	const [drafts, setDrafts] = React.useState<
		Partial<Record<AvailabilityPurpose, EnpWeeklyAvailability>>
	>({})
	const saved =
		(activePurpose === "consultation" ? availability?.consultationWeekly : availability?.weekly) ??
		null
	const consultationConfigured = availability?.consultationWeeklyConfigured === true
	const draft = drafts[activePurpose] ?? null
	const week = draft ?? saved ?? emptyWeek()
	const dirty = draft !== null
	const usingConsultationFallback =
		activePurpose === "consultation" && !consultationConfigured && !dirty
	const timeZoneLabel = (availability?.timeZone ?? DEFAULT_TIME_ZONE).replaceAll("_", " ")
	const weeklyOpenCount = WEEKDAYS.reduce((sum, day) => sum + week[day.key].length, 0)
	const [selectedPeriod, setSelectedPeriod] = React.useState<number | null>(null)
	const periodIndex = selectedPeriod ?? (saved ? busiestPeriodIndex(saved) : 1)
	const period = DAY_PERIODS[periodIndex]!
	const periodOpenCounts = DAY_PERIODS.map(p => {
		const periodTimes = new Set(p.times)
		return WEEKDAYS.reduce(
			(sum, day) => sum + week[day.key].filter(time => periodTimes.has(time)).length,
			0
		)
	})

	function updateDay(key: WeekdayKey, next: (times: string[]) => string[]) {
		setDrafts(current => {
			const base = current[activePurpose] ?? saved ?? emptyWeek()
			return { ...current, [activePurpose]: { ...base, [key]: sortTimes(next(base[key])) } }
		})
	}

	function toggleTime(key: WeekdayKey, time: string) {
		updateDay(key, times =>
			times.includes(time) ? times.filter(value => value !== time) : [...times, time]
		)
	}

	function setDayOpen(key: WeekdayKey, open: boolean) {
		updateDay(key, () => (open ? BUSINESS_HOURS : []))
	}

	function toggleAllDay(key: WeekdayKey) {
		updateDay(key, times =>
			times.length === ALL_DAY_TIMES.length ? BUSINESS_HOURS : [...ALL_DAY_TIMES]
		)
	}

	async function handleSave() {
		if (!draft) return
		const payload =
			activePurpose === "consultation" ? { consultationWeekly: draft } : { weekly: draft }
		try {
			if (source) await source.save(payload)
			else await selfSave.mutateAsync(payload)
			toast.success(
				activePurpose === "consultation"
					? "Consultation schedule saved — clients see it when booking a consultation"
					: "Notarization schedule saved — clients see it when booking a notarization"
			)
			setDrafts(current => {
				const next = { ...current }
				delete next[activePurpose]
				return next
			})
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save schedule")
		}
	}

	const scheduleIntro =
		activePurpose === "consultation"
			? "Consultation hours repeat every week. Clients see them when booking a consultation."
			: "Notarization hours repeat every week. Clients see them when booking a notarization."

	return (
		<Card id={tourAnchors.profileScheduleAvailability} className={cn("scroll-mt-24", className)}>
			<CardHeader>
				<CardTitle className="flex items-center gap-2">
					<HugeiconsIcon
						icon={Calendar03Icon}
						strokeWidth={1.75}
						className="text-primary size-4.5"
						aria-hidden
					/>
					{title}
				</CardTitle>
				<CardAction className="flex items-center gap-2">
					{dirty ? (
						<>
							<Button
								variant="ghost"
								size="xs"
								type="button"
								disabled={isSaving}
								onClick={() =>
									setDrafts(current => {
										const next = { ...current }
										delete next[activePurpose]
										return next
									})
								}
							>
								Discard
							</Button>
							<Button
								size="xs"
								type="button"
								disabled={isSaving}
								onClick={() => void handleSave()}
							>
								{isSaving ? "Saving…" : "Save schedule"}
							</Button>
						</>
					) : null}
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-3">
				{availablePurposes.length > 1 ? (
					<div
						role="tablist"
						aria-label="Schedule type"
						className="bg-muted/60 grid grid-cols-2 gap-1 rounded-xl p-1"
					>
						{availablePurposes.map(tab => {
							const active = tab.id === activePurpose
							return (
								<button
									key={tab.id}
									type="button"
									role="tab"
									aria-selected={active}
									onClick={() => setPurpose(tab.id)}
									className={cn(
										"focus-visible:ring-ring rounded-lg px-3 py-2 text-sm font-semibold transition-colors outline-none focus-visible:ring-2",
										active
											? "bg-background text-foreground shadow-sm"
											: "text-muted-foreground hover:text-foreground"
									)}
								>
									{tab.label}
								</button>
							)
						})}
					</div>
				) : null}
				<p className="text-muted-foreground text-xs">
					{description ?? scheduleIntro} Turn a day on, pick a part of the day below, then tap times
					to open or block them. 30-minute slots · {timeZoneLabel}
				</p>
				{usingConsultationFallback ? (
					<p className="text-muted-foreground text-xs">
						{source
							? "These match notarization hours until a consultation schedule is saved."
							: "These match your notarization hours until you save a consultation schedule."}
					</p>
				) : null}

				<div
					role="tablist"
					aria-label="Part of the day"
					className="bg-muted/60 grid grid-cols-2 gap-1 rounded-xl p-1 sm:grid-cols-4"
				>
					{DAY_PERIODS.map((p, index) => {
						const active = index === periodIndex
						const openCount = periodOpenCounts[index] ?? 0
						return (
							<button
								key={p.label}
								type="button"
								role="tab"
								aria-selected={active}
								onClick={() => setSelectedPeriod(index)}
								className={cn(
									"focus-visible:ring-ring flex flex-col items-start rounded-lg px-3 py-1.5 text-left transition-colors outline-none focus-visible:ring-2",
									active
										? "bg-background text-foreground shadow-sm"
										: "text-muted-foreground hover:text-foreground"
								)}
							>
								<span className="flex w-full items-center justify-between gap-2 text-xs font-semibold">
									{p.label}
									{openCount > 0 ? (
										<span className="rounded-full bg-emerald-100 px-1.5 text-[0.6rem] font-semibold text-emerald-800 tabular-nums dark:bg-emerald-500/20 dark:text-emerald-100">
											{openCount}
										</span>
									) : null}
								</span>
								<span className="text-[0.65rem] tabular-nums">{p.range}</span>
							</button>
						)
					})}
				</div>

				{isPending ? (
					<div className="space-y-2">
						{WEEKDAYS.map(day => (
							<Skeleton key={day.key} className="h-12 rounded-lg" />
						))}
					</div>
				) : (
					<ul className="divide-border/70 border-border/70 divide-y rounded-xl border">
						{WEEKDAYS.map(day => {
							const dayTimes = week[day.key]
							const openTimes = new Set(dayTimes)
							const isOpen = openTimes.size > 0
							const isAllDay = openTimes.size === ALL_DAY_TIMES.length
							return (
								<li key={day.key} className="space-y-2 px-3 py-2.5">
									<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
										<div className="flex min-w-0 items-center gap-2">
											<Switch
												checked={isOpen}
												onCheckedChange={checked => setDayOpen(day.key, checked)}
												aria-label={`${day.label} ${isOpen ? "open" : "closed"}`}
											/>
											<span className="text-foreground w-24 text-sm font-medium">{day.label}</span>
											<span
												className={cn(
													"truncate text-xs tabular-nums",
													isOpen ? "text-foreground/80" : "text-muted-foreground"
												)}
											>
												{summarizeDayHours(dayTimes)}
											</span>
										</div>
										{isOpen ? (
											<button
												type="button"
												aria-pressed={isAllDay}
												onClick={() => toggleAllDay(day.key)}
												className={cn(
													"focus-visible:ring-ring rounded-full border px-2.5 py-0.5 text-[0.7rem] font-medium transition-colors outline-none focus-visible:ring-2",
													isAllDay
														? "border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/20 dark:text-emerald-100"
														: "border-border text-muted-foreground hover:text-foreground"
												)}
											>
												24 hours
											</button>
										) : null}
									</div>

									{isOpen ? (
										<div className="grid grid-cols-6 gap-1 md:grid-cols-12">
											{period.times.map(time => {
												const open = openTimes.has(time)
												return (
													<button
														key={time}
														type="button"
														aria-pressed={open}
														aria-label={`${day.label} ${formatTimeAmPm(time)}, ${open ? "open" : "blocked"}`}
														onClick={() => toggleTime(day.key, time)}
														className={cn(
															"h-6 rounded-md text-[0.65rem] font-medium tabular-nums transition-colors",
															"focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
															open
																? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200/90 dark:bg-emerald-500/20 dark:text-emerald-100"
																: "bg-rose-100/80 text-rose-700/80 line-through hover:bg-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300/90"
														)}
													>
														{formatTimeAmPm(time).replace(" ", "")}
													</button>
												)
											})}
										</div>
									) : null}
								</li>
							)
						})}
					</ul>
				)}

				<p className="text-muted-foreground text-center text-[0.7rem]">
					{dirty
						? "Unsaved changes — press Save schedule."
						: `${weeklyOpenCount} open slots per week · ${description ?? "Green = open · Rose = blocked"}`}
				</p>
			</CardContent>
		</Card>
	)
}
