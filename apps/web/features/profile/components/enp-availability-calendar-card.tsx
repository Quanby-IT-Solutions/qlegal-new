"use client"

import * as React from "react"
import { Calendar03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { EnpWeeklyAvailability } from "@repo/contracts"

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
import { buildDaySlotTemplate, formatTimeAmPm } from "@/features/profile/lib/enp-sample-schedule"

type WeekdayKey = keyof EnpWeeklyAvailability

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

const DAY_TIMES = buildDaySlotTemplate().map(slot => slot.time)

function emptyWeek(): EnpWeeklyAvailability {
	return { "0": [], "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] }
}

function sortTimes(times: Iterable<string>): string[] {
	return [...new Set(times)].toSorted()
}

export function EnpAvailabilityCalendarCard({
	className,
	title = "Schedule & Availability",
	description,
}: {
	className?: string
	title?: string
	description?: string
}) {
	const [todayKey] = React.useState(() => toDateKeyInZone(new Date(), DEFAULT_TIME_ZONE))
	const availabilityQ = useMyEnpAvailabilityQuery({ fromDate: todayKey, toDate: todayKey })
	const saveMutation = useUpdateMyEnpAvailabilityMutation()

	const [draft, setDraft] = React.useState<EnpWeeklyAvailability | null>(null)
	const saved = availabilityQ.data?.weekly ?? null
	const week = draft ?? saved ?? emptyWeek()
	const dirty = draft !== null
	const timeZoneLabel = (availabilityQ.data?.timeZone ?? DEFAULT_TIME_ZONE).replaceAll("_", " ")
	const weeklyOpenCount = WEEKDAYS.reduce((sum, day) => sum + week[day.key].length, 0)

	function updateDay(key: WeekdayKey, next: (times: string[]) => string[]) {
		setDraft(current => {
			const base = current ?? saved ?? emptyWeek()
			return { ...base, [key]: sortTimes(next(base[key])) }
		})
	}

	function toggleTime(key: WeekdayKey, time: string) {
		updateDay(key, times =>
			times.includes(time) ? times.filter(value => value !== time) : [...times, time]
		)
	}

	function setDayOpen(key: WeekdayKey, open: boolean) {
		updateDay(key, () => (open ? DAY_TIMES : []))
	}

	async function handleSave() {
		if (!draft) return
		try {
			await saveMutation.mutateAsync({ weekly: draft })
			toast.success("Weekly schedule saved — it now repeats every week")
			setDraft(null)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not save schedule")
		}
	}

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
								disabled={saveMutation.isPending}
								onClick={() => setDraft(null)}
							>
								Discard
							</Button>
							<Button
								size="xs"
								type="button"
								disabled={saveMutation.isPending}
								onClick={() => void handleSave()}
							>
								{saveMutation.isPending ? "Saving…" : "Save schedule"}
							</Button>
						</>
					) : null}
				</CardAction>
			</CardHeader>
			<CardContent className="space-y-3">
				<p className="text-muted-foreground text-xs">
					Your weekly hours repeat every week. Turn a day off to close it, or tap a time to
					block it on that weekday. 30-minute slots · {timeZoneLabel}
				</p>

				{availabilityQ.isPending ? (
					<div className="space-y-2">
						{WEEKDAYS.map(day => (
							<Skeleton key={day.key} className="h-12 rounded-lg" />
						))}
					</div>
				) : (
					<ul className="divide-border/70 border-border/70 divide-y rounded-xl border">
						{WEEKDAYS.map(day => {
							const openTimes = new Set(week[day.key])
							const isOpen = openTimes.size > 0
							return (
								<li
									key={day.key}
									className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start sm:gap-4"
								>
									<div className="flex shrink-0 items-center justify-between gap-3 sm:w-36 sm:pt-0.5">
										<div className="flex items-center gap-2">
											<Switch
												checked={isOpen}
												onCheckedChange={checked => setDayOpen(day.key, checked)}
												aria-label={`${day.label} ${isOpen ? "open" : "closed"}`}
											/>
											<span className="text-foreground text-sm font-medium">{day.label}</span>
										</div>
										<span className="text-muted-foreground text-[0.7rem] tabular-nums sm:hidden">
											{isOpen ? `${openTimes.size} open` : "Closed"}
										</span>
									</div>

									{isOpen ? (
										<div className="grid flex-1 grid-cols-4 gap-1 sm:grid-cols-8">
											{DAY_TIMES.map(time => {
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
									) : (
										<p className="text-muted-foreground flex-1 text-xs sm:pt-1">
											Closed every {day.label}
										</p>
									)}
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
