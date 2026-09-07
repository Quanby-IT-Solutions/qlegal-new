"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type { SecretaryOverview } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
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

const METRIC_LABELS: Array<[keyof SecretaryOverview["metrics"], string]> = [
	["appointments", "Appointments"],
	["documentReviews", "Document reviews"],
	["quicksignProjects", "QuickSign"],
	["enbAccessRequests", "ENB access"],
	["registryActs", "Registry acts"],
	["pendingScSyncs", "SC sync pending"],
]

const DATE_LABELS: Array<[keyof SecretaryOverview["dateLabels"], string]> = [
	["appointments", "Appointments"],
	["documentReviews", "Document reviews"],
	["enbAccessRequests", "ENB access"],
	["registryActs", "Registry acts"],
]

const ACTION_LINKS = [
	["Needs Quote", "needsQuote", "/secretary/requests"],
	["Quote Sent", "quoteSent", "/secretary/requests?view=quote_sent"],
	["Needs Reassignment", "needsReassignment", "/secretary/requests?view=cancelled"],
	["Awaiting Client", "awaitingClientReassignment", "/secretary/requests?view=cancelled"],
	["ENB Access Pending", "pendingEnbAccess", "/secretary/enb-access"],
	["SC Sync Failed", "pendingScSyncs", "/secretary/registry"],
] as const

type SecretaryAppointmentRows = SecretaryOverview["upcomingAppointments"][number][]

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
	if (value === "in_person") return "In Person"
	return "Hybrid"
}

export function SecretaryConsoleContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const selectedDate = selectedOverviewDateFromSearch(searchParams)
	const enpUserId = searchParams.get("enpUserId") ?? "all"
	const assignedQ = useSecretaryAssignedEnpsQuery()
	const overviewInput =
		enpUserId === "all"
			? { from: selectedDate, to: selectedDate }
			: { enpUserId, from: selectedDate, to: selectedDate }
	const overviewQ = useSecretaryOverviewQuery(overviewInput)
	const assignedEnps = assignedQ.data ?? overviewQ.data?.assignedEnps ?? []
	const dateLabels = overviewQ.data?.dateLabels
	const metrics = overviewQ.data?.metrics
	const currentAppointments = overviewQ.data?.currentAppointments ?? []
	const upcomingAppointments = overviewQ.data?.upcomingAppointments ?? []
	const actionQueue = overviewQ.data?.actionQueue
	const enpWorkload = overviewQ.data?.enpWorkload

	function replaceOverviewDate(nextDate: string, nextEnpUserId = enpUserId) {
		const qs = secretaryOverviewSearchParams({
			date: nextDate,
			enpUserId: nextEnpUserId,
		}).toString()
		router.replace(`${pathname}?${qs}`, { scroll: false })
	}

	function handleEnpChange(value: string | null) {
		const nextEnpUserId = value || "all"
		replaceOverviewDate(selectedDate, nextEnpUserId)
	}

	return (
		<div className="space-y-6">
			<div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
				<div className="space-y-1.5">
					<label
						htmlFor="secretary-overview-date"
						className="text-muted-foreground text-xs font-medium"
					>
						Selected Date
					</label>
					<Input
						id="secretary-overview-date"
						type="date"
						value={selectedDate}
						onChange={event => replaceOverviewDate(event.target.value)}
						className="h-9 w-full sm:w-44"
					/>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						aria-label="Previous Day"
						onClick={() => replaceOverviewDate(addDaysToYmd(selectedDate, -1))}
					>
						Previous
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => replaceOverviewDate(todayYmd())}
					>
						Today
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						aria-label="Next Day"
						onClick={() => replaceOverviewDate(addDaysToYmd(selectedDate, 1))}
					>
						Next
					</Button>
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => replaceOverviewDate(addDaysToYmd(todayYmd(), 1))}
					>
						Tomorrow
					</Button>
				</div>
			</div>

			{dateLabels ? (
				<div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-sm">
					{DATE_LABELS.map(([key, label]) => (
						<p key={key}>
							{label}: {dateLabels[key]}
						</p>
					))}
				</div>
			) : null}

			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<div className="space-y-1">
						<CardTitle>Sub-organization ENPs</CardTitle>
						<p className="text-muted-foreground text-sm">
							Data shown here is limited to your sub-organization.
						</p>
					</div>
					<Select value={enpUserId} onValueChange={handleEnpChange}>
						<SelectTrigger className="w-56">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="all">All sub-organization ENPs</SelectItem>
							{assignedEnps.map(enp => (
								<SelectItem key={enp.id} value={enp.id}>
									{enp.name}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</CardHeader>
				<CardContent>
					{assignedQ.isPending ? (
						<div className="flex flex-wrap gap-2">
							<Skeleton className="h-6 w-32 rounded-full" />
							<Skeleton className="h-6 w-40 rounded-full" />
						</div>
					) : assignedEnps.length > 0 ? (
						<div className="flex flex-wrap gap-2">
							{assignedEnps.map(enp => (
								<Badge key={enp.id} variant="secondary" className="font-normal">
									{enp.name}
								</Badge>
							))}
						</div>
					) : (
						<p className="text-muted-foreground text-sm">No ENPs in your sub-organization yet.</p>
					)}
				</CardContent>
			</Card>

			<SecretaryAppointmentsTable
				title="Current Appointments"
				rows={currentAppointments}
				loading={overviewQ.isPending}
				emptyMessage="No appointments currently in session."
			/>

			<SecretaryAppointmentsAgenda rows={upcomingAppointments} loading={overviewQ.isPending} />

			<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
				<SecretaryActionQueue
					queue={actionQueue}
					selectedDate={selectedDate}
					enpUserId={enpUserId}
				/>
				<SecretaryEnpWorkload rows={enpWorkload} />
			</div>

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
				{METRIC_LABELS.map(([key, label]) => (
					<Card key={key}>
						<CardContent className="p-4">
							<p className="text-muted-foreground text-xs uppercase tracking-wide">{label}</p>
							{overviewQ.isPending ? (
								<Skeleton className="mt-3 h-8 w-16" />
							) : (
								<p className="mt-2 text-2xl font-semibold tabular-nums">{metrics?.[key] ?? 0}</p>
							)}
						</CardContent>
					</Card>
				))}
			</div>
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
		<SecretaryAppointmentsTable
			title="Selected-Date Agenda"
			rows={rows}
			loading={loading}
			emptyMessage="No appointments scheduled for this date."
		/>
	)
}

function SecretaryAppointmentsTable({
	title,
	rows,
	loading,
	emptyMessage,
}: {
	title: string
	rows: SecretaryAppointmentRows
	loading: boolean
	emptyMessage: string
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>
					<h2>{title}</h2>
				</CardTitle>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Time</TableHead>
							<TableHead>Title</TableHead>
							<TableHead>ENP</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Mode</TableHead>
							<TableHead>Documents</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{rows.map(row => (
							<TableRow key={row.id}>
								<TableCell className="font-medium tabular-nums">
									{formatTime(row.scheduledAt)}
								</TableCell>
								<TableCell className="max-w-64 truncate">{row.title}</TableCell>
								<TableCell>{row.enpName}</TableCell>
								<TableCell>
									<Badge variant="secondary">{row.status}</Badge>
								</TableCell>
								<TableCell>{sessionModeLabel(row.sessionMode)}</TableCell>
								<TableCell className="tabular-nums">{row.files.length}</TableCell>
							</TableRow>
						))}
						{loading ? (
							<TableRow>
								<TableCell colSpan={6} className="py-4">
									<Skeleton className="h-6 w-full" />
								</TableCell>
							</TableRow>
						) : null}
						{!loading && rows.length === 0 ? (
							<TableRow>
								<TableCell colSpan={6} className="text-muted-foreground py-8 text-center">
									{emptyMessage}
								</TableCell>
							</TableRow>
						) : null}
					</TableBody>
				</Table>
			</CardContent>
		</Card>
	)
}

function SecretaryActionQueue({
	queue,
	selectedDate,
	enpUserId,
}: {
	queue: SecretaryOverview["actionQueue"] | undefined
	selectedDate: string
	enpUserId: string
}) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>
					<h2>Action Queue</h2>
				</CardTitle>
			</CardHeader>
			<CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
				{ACTION_LINKS.map(([label, key, href]) => {
					const count = queue?.[key] ?? 0
					const targetHref = actionQueueHref(href, selectedDate, enpUserId)

					return (
						<Link
							key={key}
							href={targetHref as Route}
							aria-label={`${label} ${count}`}
							className="hover:bg-muted focus-visible:ring-ring flex items-center justify-between gap-3 rounded-md border p-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2"
						>
							<span>{label}</span>
							<span className="font-semibold tabular-nums">{count}</span>
						</Link>
					)
				})}
			</CardContent>
		</Card>
	)
}

function actionQueueHref(href: string, selectedDate: string, enpUserId: string): string {
	const [path = "", rawSearch = ""] = href.split("?")
	const params = new URLSearchParams(rawSearch)
	params.set("date", selectedDate)
	if (enpUserId !== "all") {
		params.set("enpUserId", enpUserId)
	}
	const search = params.toString()
	return search ? `${path}?${search}` : path
}

function SecretaryEnpWorkload({ rows }: { rows: SecretaryOverview["enpWorkload"] | undefined }) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>
					<h2>ENP Workload</h2>
				</CardTitle>
			</CardHeader>
			<CardContent>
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
								<TableCell>{row.enpName}</TableCell>
								<TableCell className="tabular-nums">{row.appointments}</TableCell>
								<TableCell className="tabular-nums">{row.inSession}</TableCell>
								<TableCell className="tabular-nums">{row.documentReviews}</TableCell>
								<TableCell className="tabular-nums">{row.needsReassignment}</TableCell>
							</TableRow>
						))}
						{(rows ?? []).length === 0 ? (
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
