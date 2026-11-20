"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	ArrowLeft01Icon,
	ArrowRight01Icon,
	BookOpen01Icon,
	Calendar03Icon,
	Clock01Icon,
	File02Icon,
	Shield01Icon,
	SignatureIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { SecretaryOverview } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Calendar } from "@/core/components/ui/calendar"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Progress, ProgressLabel, ProgressValue } from "@/core/components/ui/progress"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useSecretaryAssignedEnpsQuery,
	useSecretaryOverviewQuery,
} from "@/features/secretary/api/secretary.hooks"
import {
	addDaysToYmd,
	secretaryOverviewSearchParams,
	selectedOverviewDateFromSearch,
	todayYmd,
} from "@/features/secretary/lib/secretary-overview-date"

const METRIC_ITEMS = [
	["appointments", "Appointments", Calendar03Icon, "Scheduled on selected date"],
	["documentReviews", "Document reviews", File02Icon, "Created on selected date"],
	["quicksignProjects", "QuickSign", SignatureIcon, "Projects created"],
	["enbAccessRequests", "ENB access", Shield01Icon, "Requested on selected date"],
	["registryActs", "Registry acts", BookOpen01Icon, "Executed on selected date"],
	["pendingScSyncs", "SC sync pending", Clock01Icon, "Awaiting synchronization"],
] as const satisfies ReadonlyArray<
	readonly [keyof SecretaryOverview["metrics"], string, typeof Calendar03Icon, string]
>

const DATE_LABELS: Array<[keyof SecretaryOverview["dateLabels"], string]> = [
	["appointments", "Appointments"],
	["documentReviews", "Document reviews"],
	["enbAccessRequests", "ENB access"],
	["registryActs", "Registry acts"],
]

const WEEKLY_ACTIVITY = [
	["appointments", "Appointments"],
	["documentReviews", "Reviews"],
	["enbAccessRequests", "Access"],
] as const satisfies ReadonlyArray<readonly [keyof SecretaryOverview["metrics"], string]>

type SecretaryAppointmentRow = SecretaryOverview["upcomingAppointments"][number]
type SecretaryAppointmentRows = SecretaryAppointmentRow[]

function localDateFromYmd(value: string): Date {
	const [year = 0, month = 1, day = 1] = value.split("-").map(Number)
	return new Date(year, month - 1, day)
}

function localYmdFromDate(value: Date): string {
	const year = value.getFullYear()
	const month = String(value.getMonth() + 1).padStart(2, "0")
	const day = String(value.getDate()).padStart(2, "0")
	return `${year}-${month}-${day}`
}

function selectedDateHeading(value: string): string {
	return new Intl.DateTimeFormat(undefined, {
		weekday: "long",
		month: "long",
		day: "numeric",
	}).format(localDateFromYmd(value))
}

function selectedWeekRange(value: string): { from: string; to: string } {
	const selected = localDateFromYmd(value)
	const from = new Date(selected)
	from.setDate(selected.getDate() - selected.getDay())
	const to = new Date(from)
	to.setDate(from.getDate() + 6)
	return { from: localYmdFromDate(from), to: localYmdFromDate(to) }
}

function formatTime(value: string): string {
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return value.slice(11, 16)
	return new Intl.DateTimeFormat(undefined, {
		hour: "numeric",
		minute: "2-digit",
	}).format(date)
}

function sessionModeLabel(value: string): string {
	if (value === "remote") return "Remote"
	if (value === "in_person") return "In person"
	return "Hybrid"
}

function statusLabel(value: string): string {
	return value
		.split("_")
		.map(word => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
		.join(" ")
}

function mergeAppointmentRows(
	currentAppointments: SecretaryAppointmentRows,
	upcomingAppointments: SecretaryAppointmentRows
): SecretaryAppointmentRows {
	const rowsById = new Map<string, SecretaryAppointmentRow>()
	for (const row of [...currentAppointments, ...upcomingAppointments]) rowsById.set(row.id, row)
	return [...rowsById.values()].sort(
		(left, right) => new Date(left.scheduledAt).getTime() - new Date(right.scheduledAt).getTime()
	)
}

export function SecretaryConsoleContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const selectedDate = selectedOverviewDateFromSearch(searchParams)
	const selectedDateValue = localDateFromYmd(selectedDate)
	const enpUserId = searchParams.get("enpUserId") ?? "all"
	const assignedQ = useSecretaryAssignedEnpsQuery()
	const weekRange = selectedWeekRange(selectedDate)
	const weeklyInput = enpUserId === "all" ? weekRange : { enpUserId, ...weekRange }
	const weeklyOverviewQ = useSecretaryOverviewQuery(weeklyInput)
	const overviewInput =
		enpUserId === "all"
			? { from: selectedDate, to: selectedDate }
			: { enpUserId, from: selectedDate, to: selectedDate }
	const overviewQ = useSecretaryOverviewQuery(overviewInput)
	const assignedEnps = assignedQ.data ?? overviewQ.data?.assignedEnps ?? []
	const dateLabels = overviewQ.data?.dateLabels
	const metrics = overviewQ.data?.metrics
	const appointments = mergeAppointmentRows(
		overviewQ.data?.currentAppointments ?? [],
		overviewQ.data?.upcomingAppointments ?? []
	)
	const enpWorkload = overviewQ.data?.enpWorkload
	const weeklyMetrics = weeklyOverviewQ.data?.metrics
	const weeklyActivityTotal = WEEKLY_ACTIVITY.reduce(
		(total, [key]) => total + (weeklyMetrics?.[key] ?? 0),
		0
	)

	function replaceOverviewDate(nextDate: string, nextEnpUserId = enpUserId) {
		const qs = secretaryOverviewSearchParams({
			date: nextDate,
			enpUserId: nextEnpUserId,
		}).toString()
		router.replace(`${pathname}?${qs}`, { scroll: false })
	}

	function handleEnpChange(value: string | null) {
		replaceOverviewDate(selectedDate, value || "all")
	}

	return (
		<div className="bg-muted/20 grid min-h-[calc(100svh-4rem)] lg:grid-cols-[17rem_minmax(0,1fr)]">
			<aside
				aria-label="Overview calendar and weekly activity"
				className="bg-background border-b p-4 lg:border-r lg:border-b-0 lg:p-5"
			>
				<div className="flex items-start justify-between gap-3">
					<div>
						<h2 className="text-sm font-semibold">Calendar</h2>
						<p className="text-muted-foreground mt-1 text-xs">Choose a working day</p>
					</div>
					<Button
						type="button"
						variant="ghost"
						size="sm"
						className="h-7 px-2 text-xs"
						onClick={() => replaceOverviewDate(todayYmd())}
					>
						Today
					</Button>
				</div>

				<Calendar
					key={selectedDate.slice(0, 7)}
					mode="single"
					selected={selectedDateValue}
					defaultMonth={selectedDateValue}
					onSelect={date => {
						if (date) replaceOverviewDate(localYmdFromDate(date))
					}}
					className="mt-3 w-full p-0 [--cell-size:--spacing(8)]"
					classNames={{
						root: "w-full",
						months: "relative w-full",
						month: "flex w-full flex-col gap-3",
						month_grid: "w-full table-fixed border-collapse",
						weekdays: "grid w-full grid-cols-7",
						weekday: "text-muted-foreground py-2 text-center text-xs font-normal",
						week: "grid w-full grid-cols-7 gap-y-1",
						day: "group/day relative flex min-w-0 items-center justify-center p-0 text-center [&_button]:mx-auto [&_button]:size-9 lg:[&_button]:size-8",
					}}
				/>

				<div className="mt-4 border-t pt-4">
					<label htmlFor="secretary-overview-enp" className="text-muted-foreground text-xs">
						Showing work for
					</label>
					<Select value={enpUserId} onValueChange={handleEnpChange}>
						<SelectTrigger id="secretary-overview-enp" className="mt-2 w-full">
							<SelectValue>
								{enpUserId === "all"
									? "All assigned ENPs"
									: (assignedEnps.find(enp => enp.id === enpUserId)?.name ?? "Select ENP")}
							</SelectValue>
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All assigned ENPs</SelectItem>
							{assignedEnps.map(enp => (
								<SelectItem key={enp.id} value={enp.id}>
									{enp.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>

				<div className="mt-5 border-t pt-5">
					<p className="text-muted-foreground text-[0.68rem] font-medium tracking-wide uppercase">
						This week
					</p>
					<div className="mt-3 grid grid-cols-3 gap-3 lg:grid-cols-1 lg:gap-4">
						{WEEKLY_ACTIVITY.map(([key, label]) => {
							const count = weeklyMetrics?.[key] ?? 0
							const share = weeklyActivityTotal === 0 ? 0 : (count / weeklyActivityTotal) * 100

							return weeklyOverviewQ.isPending ? (
								<Skeleton key={key} className="h-8 w-full" />
							) : (
								<Progress key={key} value={share} aria-label={`${label} ${count} this week`}>
									<ProgressLabel className="text-xs font-normal">{label}</ProgressLabel>
									<ProgressValue className="text-foreground text-xs font-semibold">
										{() => count}
									</ProgressValue>
								</Progress>
							)
						})}
					</div>
				</div>
			</aside>

			<section className="min-w-0 p-4 sm:p-6 lg:p-7">
				<div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
					<div>
						<p className="text-primary text-[0.68rem] font-semibold tracking-wide uppercase">
							Selected date
						</p>
						<h2 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
							{selectedDateHeading(selectedDate)}
						</h2>
						<p className="text-muted-foreground mt-1 text-sm">
							{overviewQ.isPending
								? "Loading scheduled work…"
								: `${appointments.length} ${appointments.length === 1 ? "appointment" : "appointments"} across assigned ENPs`}
						</p>
					</div>
					<div className="bg-background flex items-center rounded-lg border p-1 shadow-xs">
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label="Previous Day"
							onClick={() => replaceOverviewDate(addDaysToYmd(selectedDate, -1))}
						>
							<HugeiconsIcon icon={ArrowLeft01Icon} className="size-4" strokeWidth={2} />
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => replaceOverviewDate(todayYmd())}
						>
							Today
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							aria-label="Next Day"
							onClick={() => replaceOverviewDate(addDaysToYmd(selectedDate, 1))}
						>
							<HugeiconsIcon icon={ArrowRight01Icon} className="size-4" strokeWidth={2} />
						</Button>
					</div>
				</div>

				<div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
					{METRIC_ITEMS.map(([key, label, icon, detail]) => (
						<Card key={key} className="gap-3 py-4 shadow-none">
							<CardContent className="flex items-start justify-between gap-3 px-4">
								<div className="min-w-0">
									<p className="text-muted-foreground truncate text-xs">{label}</p>
									{overviewQ.isPending ? (
										<Skeleton className="mt-2 h-7 w-12" />
									) : (
										<p className="mt-1 text-2xl font-semibold tabular-nums">
											{metrics?.[key] ?? 0}
										</p>
									)}
									<p className="text-muted-foreground mt-1 truncate text-[0.68rem]">{detail}</p>
								</div>
								<span className="bg-primary/8 text-primary flex size-8 shrink-0 items-center justify-center rounded-md">
									<HugeiconsIcon icon={icon} className="size-4" strokeWidth={1.8} />
								</span>
							</CardContent>
						</Card>
					))}
				</div>

				{dateLabels ? (
					<div className="text-muted-foreground mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs">
						{DATE_LABELS.map(([key, label]) => (
							<p key={key}>
								{label}: {dateLabels[key]}
							</p>
						))}
					</div>
				) : null}

				<div className="mt-6 space-y-6 border-t pt-5">
					<SecretaryAppointmentsAgenda rows={appointments} loading={overviewQ.isPending} />
					<SecretaryEnpWorkload rows={enpWorkload} loading={overviewQ.isPending} />
				</div>
			</section>
		</div>
	)
}

function SecretaryAppointmentsAgenda({
	rows,
	loading,
}: {
	rows: SecretaryAppointmentRows
	loading: boolean
}) {
	return (
		<section aria-labelledby="secretary-day-agenda">
			<div className="mb-3">
				<h2 id="secretary-day-agenda" className="font-semibold">
					Day agenda
				</h2>
				<p className="text-muted-foreground mt-0.5 text-xs">Ordered by appointment time</p>
			</div>
			<Card className="overflow-hidden py-0 shadow-none">
				<Table>
					<TableHeader className="sr-only">
						<TableRow>
							<TableHead>Time</TableHead>
							<TableHead>Appointment</TableHead>
							<TableHead>ENP</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Mode</TableHead>
							<TableHead>Documents</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map(row => (
							<TableRow key={row.id} className="h-16">
								<TableCell className="w-24 px-4 font-semibold tabular-nums">
									{formatTime(row.scheduledAt)}
								</TableCell>
								<TableCell className="min-w-52">
									<p className="font-medium">{row.title}</p>
									<p className="text-muted-foreground mt-0.5 text-xs">{row.enpName}</p>
								</TableCell>
								<TableCell className="text-muted-foreground hidden lg:table-cell">
									{row.enpName}
								</TableCell>
								<TableCell>
									<Badge variant="secondary" className="font-normal">
										{statusLabel(row.status)}
									</Badge>
								</TableCell>
								<TableCell className="text-muted-foreground hidden xl:table-cell">
									{sessionModeLabel(row.sessionMode)}
								</TableCell>
								<TableCell className="text-muted-foreground hidden text-right tabular-nums sm:table-cell sm:pr-4">
									{row.files.length} {row.files.length === 1 ? "document" : "documents"}
								</TableCell>
							</TableRow>
						))}
						{loading ? (
							<TableRow>
								<TableCell colSpan={6} className="p-4">
									<Skeleton className="h-8 w-full" />
								</TableCell>
							</TableRow>
						) : null}
						{!loading && rows.length === 0 ? (
							<TableRow>
								<TableCell colSpan={6} className="text-muted-foreground py-10 text-center">
									No appointments scheduled for this date.
								</TableCell>
							</TableRow>
						) : null}
					</TableBody>
				</Table>
			</Card>
		</section>
	)
}

function SecretaryEnpWorkload({
	rows,
	loading,
}: {
	rows: SecretaryOverview["enpWorkload"] | undefined
	loading: boolean
}) {
	return (
		<Card className="gap-3 py-4 shadow-none">
			<CardHeader className="px-4">
				<CardTitle>
					<h2>ENP workload</h2>
				</CardTitle>
				<p className="text-muted-foreground text-xs">Actual selected-date workload by ENP</p>
			</CardHeader>
			<CardContent className="px-4">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>ENP</TableHead>
							<TableHead>Appointments</TableHead>
							<TableHead>In Session</TableHead>
							<TableHead>Reviews</TableHead>
							<TableHead>Reassignment</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{(rows ?? []).map(row => (
							<TableRow key={row.enpUserId}>
								<TableCell className="font-medium">{row.enpName}</TableCell>
								<TableCell className="tabular-nums">{row.appointments}</TableCell>
								<TableCell className="tabular-nums">{row.inSession}</TableCell>
								<TableCell className="tabular-nums">{row.documentReviews}</TableCell>
								<TableCell className="tabular-nums">{row.needsReassignment}</TableCell>
							</TableRow>
						))}
						{loading ? (
							<TableRow>
								<TableCell colSpan={5} className="p-4">
									<Skeleton className="h-8 w-full" />
								</TableCell>
							</TableRow>
						) : null}
						{!loading && (rows ?? []).length === 0 ? (
							<TableRow>
								<TableCell colSpan={5} className="text-muted-foreground py-8 text-center">
									No ENP workload for this date.
								</TableCell>
							</TableRow>
						) : null}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	)
}
