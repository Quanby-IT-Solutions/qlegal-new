"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import {
	BookOpen01Icon,
	Chart01Icon,
	Download04FreeIcons,
	File01Icon,
	UserGroupIcon,
	ViewFreeIcons,
	WorkAlertIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, XAxis, YAxis } from "recharts"
import { toast } from "sonner"

import type {
	SecretaryAppointmentRow,
	SecretaryDocumentReviewRow,
	SecretaryEnbAccessRow,
	SecretaryQuicksignRow,
	SecretaryRegistryActRow,
	SecretaryReport,
} from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/core/components/ui/chart"
import {
	Pagination,
	PaginationContent,
	PaginationItem,
	PaginationNext,
	PaginationPrevious,
} from "@/core/components/ui/pagination"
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"
import { SendReviewQuoteDialog } from "@/features/document-review/components/send-review-quote-dialog"
import {
	downloadReviewFile,
	openReviewFile,
} from "@/features/document-review/lib/review-file-actions"
import {
	useSecretaryAppointmentsQuery,
	useSecretaryDocumentReviewsQuery,
	useSecretaryEnbAccessQuery,
	useSecretaryOverviewQuery,
	useSecretaryQuicksignQuery,
	useSecretaryRegistryQuery,
	useSecretaryReportsQuery,
} from "@/features/secretary/api/secretary.hooks"
import { SecretaryMessageClientButton } from "@/features/secretary/components/secretary-message-client-button"

function formatDate(value: string | null | undefined): string {
	if (!value) return "-"
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return value
	return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })
}

function formatBytes(value: number): string {
	if (!Number.isFinite(value) || value <= 0) return "0 B"
	const units = ["B", "KB", "MB", "GB"]
	let size = value
	let unit = 0
	while (size >= 1024 && unit < units.length - 1) {
		size /= 1024
		unit += 1
	}
	return `${size >= 10 || unit === 0 ? Math.round(size) : size.toFixed(1)} ${units[unit]}`
}

function StatusBadge({ value }: { value: string }) {
	return (
		<Badge variant="secondary" className="capitalize">
			{formatStatusLabel(value)}
		</Badge>
	)
}

function CountBadge({ count, loading }: { count: number; loading: boolean }) {
	return (
		<Badge variant="outline" className="ml-2 tabular-nums">
			{loading ? "-" : count}
		</Badge>
	)
}

function LoadingRows({ columns }: { columns: number }) {
	return (
		<>
			{[0, 1, 2].map(row => (
				<TableRow key={row}>
					{Array.from({ length: columns }).map((_, index) => (
						<TableCell key={index}>
							<Skeleton className="h-4 w-full" />
						</TableCell>
					))}
				</TableRow>
			))}
		</>
	)
}

function EmptyRow({ columns, label }: { columns: number; label: string }) {
	return (
		<TableRow>
			<TableCell colSpan={columns} className="text-muted-foreground h-24 text-center text-sm">
				{label}
			</TableCell>
		</TableRow>
	)
}

const SECRETARY_TABLE_PAGE_SIZE = 10
const SECRETARY_REPORT_PAGE_SIZE = 10
const ALL_STATUSES = "all"

const APPOINTMENT_STATUS_OPTIONS = [
	"pending",
	"quote_sent",
	"confirmed",
	"in_session",
	"ended",
	"declined",
	"cancelled",
] as const

const DOCUMENT_REVIEW_STATUS_OPTIONS = ["open", "pending"] as const

const IEN_STATUS_OPTIONS = [
	"draft",
	"pending_signatures",
	"partially_signed",
	"completed",
	"expired",
	"cancelled",
] as const

function formatStatusLabel(value: string): string {
	return value
		.replaceAll("_", " ")
		.split(" ")
		.map(word => (word ? `${word[0]!.toUpperCase()}${word.slice(1)}` : word))
		.join(" ")
}

function usePaginatedRows<T>(rows: T[], pageSize: number) {
	const [page, setPage] = React.useState(1)
	const totalPages = Math.max(1, Math.ceil(rows.length / pageSize))
	const safePage = Math.min(page, totalPages)

	React.useEffect(() => {
		setPage(1)
	}, [rows, pageSize])

	React.useEffect(() => {
		if (page !== safePage) setPage(safePage)
	}, [page, safePage])

	const pagedRows = React.useMemo(
		() => rows.slice((safePage - 1) * pageSize, safePage * pageSize),
		[rows, pageSize, safePage]
	)

	return {
		page: safePage,
		pageSize,
		pagedRows,
		totalItems: rows.length,
		totalPages,
		setPage,
	}
}

function SecretaryPagination({
	page,
	pageSize,
	totalItems,
	totalPages,
	onPageChange,
}: {
	page: number
	pageSize: number
	totalItems: number
	totalPages: number
	onPageChange: (page: number) => void
}) {
	if (totalPages <= 1) return null

	const from = totalItems === 0 ? 0 : (page - 1) * pageSize + 1
	const to = Math.min(page * pageSize, totalItems)

	return (
		<div className="flex flex-col items-center gap-2 pt-4 sm:flex-row sm:justify-between">
			<p className="text-muted-foreground text-xs tabular-nums">
				Showing {from}-{to} of {totalItems}
			</p>
			<Pagination className="mx-0 w-auto">
				<PaginationContent>
					<PaginationItem>
						<PaginationPrevious
							href="#"
							text="Previous"
							className={page <= 1 ? "pointer-events-none opacity-50" : undefined}
							onClick={event => {
								event.preventDefault()
								if (page > 1) onPageChange(page - 1)
							}}
						/>
					</PaginationItem>
					<PaginationItem>
						<span className="text-muted-foreground px-2 text-xs tabular-nums">
							Page {page} of {totalPages}
						</span>
					</PaginationItem>
					<PaginationItem>
						<PaginationNext
							href="#"
							text="Next"
							className={page >= totalPages ? "pointer-events-none opacity-50" : undefined}
							onClick={event => {
								event.preventDefault()
								if (page < totalPages) onPageChange(page + 1)
							}}
						/>
					</PaginationItem>
				</PaginationContent>
			</Pagination>
			<div className="hidden sm:block sm:w-[120px]" aria-hidden />
		</div>
	)
}

function StatusFilter({
	value,
	options,
	onChange,
	label,
}: {
	value: string
	options: readonly string[]
	onChange: (value: string) => void
	label: string
}) {
	return (
		<Select value={value} onValueChange={next => onChange(next ?? ALL_STATUSES)}>
			<SelectTrigger className="w-full sm:w-48" aria-label={label}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={ALL_STATUSES}>All statuses</SelectItem>
				{options.map(option => (
					<SelectItem key={option} value={option}>
						{formatStatusLabel(option)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}

function EnpFilter({
	enps,
	value,
	onChange,
}: {
	enps: Array<{ id: string; name: string }>
	value: string
	onChange: (value: string) => void
}) {
	return (
		<Select value={value} onValueChange={next => onChange(next ?? "all")}>
			<SelectTrigger className="w-56">
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value="all">All assigned ENPs</SelectItem>
				{enps.map(enp => (
					<SelectItem key={enp.id} value={enp.id}>
						{enp.name}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	)
}

export function SecretaryOverviewContent() {
	const [enpFilter, setEnpFilter] = React.useState("all")
	const overview = useSecretaryOverviewQuery(enpFilter === "all" ? undefined : enpFilter)
	const report = useSecretaryReportsQuery(enpFilter === "all" ? {} : { enpUserId: enpFilter })
	const metrics = overview.data?.metrics
	const pendingWork =
		(metrics?.pendingAppointments ?? 0) +
		(metrics?.openDocumentReviews ?? 0) +
		(metrics?.pendingEnbAccessRequests ?? 0)
	const completedOutput = (metrics?.completedQuicksignProjects ?? 0) + (metrics?.registryActs ?? 0)
	const assignedEnps = overview.data?.assignedEnps.length ?? 0

	return (
		<div className="space-y-6">
			<PageHeader
				title="Secretary Console"
				description="Monitor assigned ENP activity from a read-only workspace."
				actions={
					<EnpFilter
						enps={overview.data?.assignedEnps ?? []}
						value={enpFilter}
						onChange={setEnpFilter}
					/>
				}
			/>
			<div className="grid auto-rows-fr gap-4 md:grid-cols-3">
				<SecretaryMetricCard
					label="Pending work"
					value={overview.isPending ? undefined : pendingWork}
					subtitle={`${metrics?.pendingAppointments ?? 0} appointments, ${metrics?.openDocumentReviews ?? 0} reviews, ${metrics?.pendingEnbAccessRequests ?? 0} ENB requests`}
					icon={WorkAlertIcon}
					tone={pendingWork > 0 ? "warning" : "neutral"}
				/>
				<SecretaryMetricCard
					label="Completed output"
					value={overview.isPending ? undefined : completedOutput}
					subtitle={`${metrics?.completedQuicksignProjects ?? 0} IEN completed, ${metrics?.registryActs ?? 0} registry acts recorded`}
					icon={File01Icon}
					tone={completedOutput > 0 ? "success" : "neutral"}
				/>
				<SecretaryMetricCard
					label="Assigned ENPs"
					value={overview.isPending ? undefined : assignedEnps}
					subtitle={`${metrics?.appointments ?? 0} appointments and ${metrics?.documentReviews ?? 0} reviews in scope`}
					icon={UserGroupIcon}
				/>
			</div>

			<div className="grid gap-4 xl:grid-cols-2">
				<SecretaryChartCard
					title="Request volume by ENP"
					description="Appointments, reviews, IEN, registry, and ENB volume for the selected scope."
					icon={Chart01Icon}
					loading={report.isPending}
				>
					<VolumeByEnpChart rows={report.data?.volumeByEnp ?? []} />
				</SecretaryChartCard>
				<SecretaryChartCard
					title="Work status breakdown"
					description="Current status distribution across monitored request categories."
					icon={File01Icon}
					loading={report.isPending}
				>
					<StatusBreakdownChart rows={report.data?.statusCounts ?? []} />
				</SecretaryChartCard>
			</div>
		</div>
	)
}

type HugeIcon = React.ComponentProps<typeof HugeiconsIcon>["icon"]
type MetricTone = "neutral" | "success" | "warning"

function SecretaryMetricCard({
	label,
	value,
	subtitle,
	icon,
	tone = "neutral",
}: {
	label: string
	value?: number
	subtitle: string
	icon: HugeIcon
	tone?: MetricTone
}) {
	const toneClass =
		tone === "success"
			? "bg-emerald-500/10 text-emerald-600"
			: tone === "warning"
				? "bg-amber-500/10 text-amber-600"
				: "bg-primary/10 text-primary"

	return (
		<Card className="border-border shadow-sm">
			<CardHeader className="pb-2">
				<div className="flex items-start justify-between gap-3">
					<p className="text-muted-foreground text-[11px] font-semibold tracking-wide uppercase">
						{label}
					</p>
					<span
						className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${toneClass}`}
					>
						<HugeiconsIcon icon={icon} className="size-[18px]" strokeWidth={2} />
					</span>
				</div>
				<p className="text-foreground text-3xl font-bold tabular-nums">
					{typeof value === "number" ? value.toLocaleString() : "—"}
				</p>
			</CardHeader>
			<CardContent className="pt-0">
				<p className="text-muted-foreground text-sm leading-relaxed">{subtitle}</p>
			</CardContent>
		</Card>
	)
}

function SecretaryChartCard({
	title,
	description,
	icon,
	loading,
	children,
}: {
	title: string
	description: string
	icon: HugeIcon
	loading: boolean
	children: React.ReactNode
}) {
	return (
		<Card className="border-border min-h-[360px] shadow-sm">
			<CardHeader className="pb-3">
				<div className="flex items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle className="text-base">{title}</CardTitle>
						<p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
					</div>
					<span className="bg-primary/10 text-primary inline-flex size-9 shrink-0 items-center justify-center rounded-lg">
						<HugeiconsIcon icon={icon} className="size-[18px]" strokeWidth={2} />
					</span>
				</div>
			</CardHeader>
			<CardContent>
				{loading ? (
					<div className="bg-muted/40 h-[240px] animate-pulse rounded-xl" aria-hidden />
				) : (
					children
				)}
			</CardContent>
		</Card>
	)
}

const volumeChartConfig = {
	appointments: {
		label: "Appointments",
		theme: { light: "#13295b", dark: "#5b8fd4" },
	},
	documentReviews: {
		label: "Reviews",
		theme: { light: "#3d5a8a", dark: "#7aa3e0" },
	},
	quicksignProjects: {
		label: "IEN",
		theme: { light: "#6b7f9e", dark: "#a8b8d0" },
	},
	registryActs: {
		label: "Registry",
		theme: { light: "#c5a059", dark: "#d4b56e" },
	},
	enbAccessRequests: {
		label: "ENB",
		theme: { light: "#10b981", dark: "#34d399" },
	},
} satisfies ChartConfig

const statusChartConfig = {
	count: {
		label: "Count",
		theme: {
			light: "#3d6bb5",
			dark: "#c5a059",
		},
	},
} satisfies ChartConfig

function ChartEmptyState({ message }: { message: string }) {
	return (
		<div className="text-muted-foreground border-border/60 bg-muted/20 flex h-[240px] items-center justify-center rounded-xl border border-dashed px-4 text-center text-sm">
			{message}
		</div>
	)
}

const VOLUME_KEYS = [
	"appointments",
	"documentReviews",
	"quicksignProjects",
	"registryActs",
	"enbAccessRequests",
] as const satisfies ReadonlyArray<keyof typeof volumeChartConfig>

function useChartTheme(): "light" | "dark" {
	return React.useSyncExternalStore(
		onStoreChange => {
			const observer = new MutationObserver(() => onStoreChange())
			observer.observe(document.documentElement, {
				attributes: true,
				attributeFilter: ["class"],
			})
			return () => observer.disconnect()
		},
		() => (document.documentElement.classList.contains("dark") ? "dark" : "light"),
		() => "light"
	)
}

function volumeSliceColor(key: (typeof VOLUME_KEYS)[number], theme: "light" | "dark") {
	return volumeChartConfig[key].theme[theme]
}

function volumeSlicesForEnp(row: SecretaryReport["volumeByEnp"][number], theme: "light" | "dark") {
	return VOLUME_KEYS.map(key => ({
		key,
		label: volumeChartConfig[key].label,
		count: row[key],
		fill: volumeSliceColor(key, theme),
	})).filter(slice => slice.count > 0)
}

function VolumeByEnpChart({ rows }: { rows: SecretaryReport["volumeByEnp"] }) {
	const theme = useChartTheme()

	if (rows.length === 0) {
		return <ChartEmptyState message="No request volume yet." />
	}

	// One ENP: donut breakdown of request types (clearer than a single stacked column).
	if (rows.length === 1) {
		const row = rows[0]!
		const slices = volumeSlicesForEnp(row, theme)
		const total = slices.reduce((sum, slice) => sum + slice.count, 0)

		if (total === 0) {
			return <ChartEmptyState message="No request volume yet." />
		}

		return (
			<div className="grid gap-4 sm:grid-cols-[1fr_auto]">
				<ChartContainer
					config={volumeChartConfig}
					className="mx-auto aspect-square h-[240px] w-full max-w-[260px]"
				>
					<PieChart>
						<ChartTooltip content={<ChartTooltipContent nameKey="label" hideLabel />} />
						<Pie
							data={slices}
							dataKey="count"
							nameKey="label"
							innerRadius={52}
							outerRadius={84}
							paddingAngle={2}
							strokeWidth={0}
						>
							{slices.map(slice => (
								<Cell key={slice.key} fill={slice.fill} stroke="transparent" />
							))}
						</Pie>
					</PieChart>
				</ChartContainer>
				<ul className="space-y-2 self-center text-sm">
					<li className="text-foreground mb-1 font-medium">{row.enpName}</li>
					{slices.map(slice => (
						<li key={slice.key} className="flex items-center justify-between gap-3">
							<span className="flex min-w-0 items-center gap-2">
								<span
									className="size-2.5 shrink-0 rounded-full"
									style={{ background: slice.fill }}
								/>
								<span className="truncate">{slice.label}</span>
							</span>
							<span className="text-muted-foreground tabular-nums">
								{slice.count}
								{` (${Math.round((slice.count / total) * 100)}%)`}
							</span>
						</li>
					))}
				</ul>
			</div>
		)
	}

	// Multiple ENPs: grouped bars so categories stay comparable across people.
	const data = rows.map(row => ({
		...row,
		enpName: row.enpName.length > 14 ? `${row.enpName.slice(0, 14)}…` : row.enpName,
	}))

	return (
		<ChartContainer config={volumeChartConfig} className="h-[260px] w-full">
			<BarChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 4 }} barGap={2}>
				<CartesianGrid vertical={false} stroke="var(--border)" />
				<XAxis
					dataKey="enpName"
					tickLine={false}
					axisLine={false}
					tickMargin={8}
					tick={{ fill: "var(--muted-foreground)" }}
				/>
				<YAxis
					tickLine={false}
					axisLine={false}
					width={28}
					allowDecimals={false}
					tick={{ fill: "var(--muted-foreground)" }}
				/>
				<ChartTooltip content={<ChartTooltipContent />} />
				<Legend />
				{VOLUME_KEYS.map(key => (
					<Bar
						key={key}
						dataKey={key}
						fill={`var(--color-${key})`}
						radius={[3, 3, 0, 0]}
						maxBarSize={28}
					/>
				))}
			</BarChart>
		</ChartContainer>
	)
}

function StatusBreakdownChart({ rows }: { rows: SecretaryReport["statusCounts"] }) {
	const data = rows
		.map(row => ({
			label: `${row.group} · ${formatStatusLabel(row.status)}`,
			count: row.count,
		}))
		.filter(row => row.count > 0)
		.sort((left, right) => right.count - left.count)
		.slice(0, 8)

	if (data.length === 0) {
		return <ChartEmptyState message="No status activity yet." />
	}

	return (
		<ChartContainer config={statusChartConfig} className="h-[260px] w-full">
			<BarChart data={data} layout="vertical" margin={{ top: 8, right: 16, left: 18, bottom: 4 }}>
				<CartesianGrid horizontal={false} stroke="var(--border)" />
				<XAxis
					type="number"
					tickLine={false}
					axisLine={false}
					allowDecimals={false}
					tick={{ fill: "var(--muted-foreground)" }}
				/>
				<YAxis
					type="category"
					dataKey="label"
					tickLine={false}
					axisLine={false}
					width={122}
					tickMargin={8}
					tick={{ fill: "var(--muted-foreground)" }}
				/>
				<ChartTooltip content={<ChartTooltipContent hideLabel />} />
				<Bar dataKey="count" fill="var(--color-count)" radius={4} />
			</BarChart>
		</ChartContainer>
	)
}

export function SecretaryRequestsContent() {
	const overview = useSecretaryOverviewQuery()
	const [enpFilter, setEnpFilter] = React.useState("all")
	const input = enpFilter === "all" ? {} : { enpUserId: enpFilter }
	const appointments = useSecretaryAppointmentsQuery(input)
	const reviews = useSecretaryDocumentReviewsQuery(input)
	const quicksign = useSecretaryQuicksignQuery(input)

	return (
		<div className="space-y-6">
			<PageHeader
				title="Requests"
				description="Appointments, document reviews, and IEN progress for assigned ENPs."
				actions={
					<EnpFilter
						enps={overview.data?.assignedEnps ?? []}
						value={enpFilter}
						onChange={setEnpFilter}
					/>
				}
			/>
			<Tabs defaultValue="appointments" className="w-full">
				<TabsList className="h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
					<TabsTrigger value="appointments">
						Appointments
						<CountBadge count={appointments.data?.length ?? 0} loading={appointments.isPending} />
					</TabsTrigger>
					<TabsTrigger value="reviews">
						Document reviews
						<CountBadge count={reviews.data?.length ?? 0} loading={reviews.isPending} />
					</TabsTrigger>
					<TabsTrigger value="quicksign">
						IEN progress
						<CountBadge count={quicksign.data?.length ?? 0} loading={quicksign.isPending} />
					</TabsTrigger>
				</TabsList>
				<TabsContent value="appointments" className="mt-4">
					<AppointmentsTable
						key={`appointments-${enpFilter}`}
						rows={appointments.data ?? []}
						loading={appointments.isPending}
					/>
				</TabsContent>
				<TabsContent value="reviews" className="mt-4">
					<DocumentReviewsTable
						key={`reviews-${enpFilter}`}
						rows={reviews.data ?? []}
						loading={reviews.isPending}
					/>
				</TabsContent>
				<TabsContent value="quicksign" className="mt-4">
					<QuicksignTable
						key={`quicksign-${enpFilter}`}
						rows={quicksign.data ?? []}
						loading={quicksign.isPending}
					/>
				</TabsContent>
			</Tabs>
		</div>
	)
}

function AppointmentsTable({
	rows,
	loading,
}: {
	rows: SecretaryAppointmentRow[]
	loading: boolean
}) {
	const [statusFilter, setStatusFilter] = React.useState(ALL_STATUSES)
	const filteredRows = React.useMemo(
		() => (statusFilter === ALL_STATUSES ? rows : rows.filter(row => row.status === statusFilter)),
		[rows, statusFilter]
	)
	const pagination = usePaginatedRows(filteredRows, SECRETARY_TABLE_PAGE_SIZE)

	return (
		<Card>
			<CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
				<CardTitle>Appointments</CardTitle>
				<StatusFilter
					value={statusFilter}
					options={APPOINTMENT_STATUS_OPTIONS}
					onChange={setStatusFilter}
					label="Filter appointment status"
				/>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Title</TableHead>
							<TableHead>ENP</TableHead>
							<TableHead>Client</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Scheduled</TableHead>
							<TableHead className="text-right">Action</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{loading ? <LoadingRows columns={6} /> : null}
						{!loading && rows.length === 0 ? (
							<EmptyRow columns={6} label="No appointments." />
						) : null}
						{!loading && rows.length > 0 && filteredRows.length === 0 ? (
							<EmptyRow columns={6} label="No appointments match this status." />
						) : null}
						{!loading &&
							pagination.pagedRows.map(row => (
								<TableRow key={row.id}>
									<TableCell className="font-medium">{row.title}</TableCell>
									<TableCell>{row.enpName}</TableCell>
									<TableCell>{row.clientName}</TableCell>
									<TableCell>
										<StatusBadge value={row.status} />
									</TableCell>
									<TableCell>{formatDate(row.scheduledAt)}</TableCell>
									<TableCell className="text-right">
										<SecretaryMessageClientButton
											clientUserId={row.clientUserId}
											source={{
												label: "appointment",
												title: row.title,
												fileObjectId: row.fileObjectId,
												fileName: row.fileName,
											}}
										/>
									</TableCell>
								</TableRow>
							))}
					</TableBody>
				</Table>
				{!loading ? (
					<SecretaryPagination
						page={pagination.page}
						pageSize={pagination.pageSize}
						totalItems={pagination.totalItems}
						totalPages={pagination.totalPages}
						onPageChange={pagination.setPage}
					/>
				) : null}
			</CardContent>
		</Card>
	)
}

function DocumentReviewsTable({
	rows,
	loading,
}: {
	rows: SecretaryDocumentReviewRow[]
	loading: boolean
}) {
	const [statusFilter, setStatusFilter] = React.useState(ALL_STATUSES)
	const [fileBusy, setFileBusy] = React.useState<{
		id: string
		action: "view" | "download"
	} | null>(null)
	const [quoteTarget, setQuoteTarget] = React.useState<SecretaryDocumentReviewRow | null>(null)
	const filteredRows = React.useMemo(
		() => (statusFilter === ALL_STATUSES ? rows : rows.filter(row => row.status === statusFilter)),
		[rows, statusFilter]
	)
	const pagination = usePaginatedRows(filteredRows, SECRETARY_TABLE_PAGE_SIZE)

	async function viewFile(fileObjectId: string) {
		setFileBusy({ id: fileObjectId, action: "view" })
		try {
			await openReviewFile(fileObjectId)
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not open document")
		} finally {
			setFileBusy(null)
		}
	}

	async function downloadFile(fileObjectId: string, name: string | null) {
		setFileBusy({ id: fileObjectId, action: "download" })
		try {
			await downloadReviewFile(fileObjectId, name ?? "document.pdf")
		} catch (error) {
			toast.error(error instanceof Error ? error.message : "Could not download document")
		} finally {
			setFileBusy(null)
		}
	}

	return (
		<Card>
			<CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
				<CardTitle>Document Reviews</CardTitle>
				<StatusFilter
					value={statusFilter}
					options={DOCUMENT_REVIEW_STATUS_OPTIONS}
					onChange={setStatusFilter}
					label="Filter document review status"
				/>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Title</TableHead>
							<TableHead>ENP</TableHead>
							<TableHead>Client</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Documents</TableHead>
							<TableHead>Created</TableHead>
							<TableHead className="text-right">Action</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{loading ? <LoadingRows columns={7} /> : null}
						{!loading && rows.length === 0 ? (
							<EmptyRow columns={7} label="No review requests." />
						) : null}
						{!loading && rows.length > 0 && filteredRows.length === 0 ? (
							<EmptyRow columns={7} label="No review requests match this status." />
						) : null}
						{!loading &&
							pagination.pagedRows.map(row => {
								const primaryFile = row.files[0]
								return (
									<TableRow key={row.id}>
										<TableCell className="font-medium">{row.title}</TableCell>
										<TableCell>{row.enpName ?? "-"}</TableCell>
										<TableCell>{row.clientName}</TableCell>
										<TableCell>
											<StatusBadge value={row.status} />
										</TableCell>
										<TableCell>
											<SecretaryReviewFiles
												files={row.files}
												fileBusy={fileBusy}
												onView={fileObjectId => void viewFile(fileObjectId)}
												onDownload={(fileObjectId, name) => void downloadFile(fileObjectId, name)}
											/>
										</TableCell>
										<TableCell>{formatDate(row.createdAt)}</TableCell>
										<TableCell className="text-right">
											<div className="flex justify-end gap-2">
												{row.status === "pending" && row.enpId ? (
													<Button
														type="button"
														size="sm"
														variant="outline"
														onClick={() => setQuoteTarget(row)}
													>
														Send quote
													</Button>
												) : null}
												<SecretaryMessageClientButton
													clientUserId={row.clientUserId}
													source={{
														label: "document review",
														title: row.title,
														fileObjectId: primaryFile?.fileObjectId ?? null,
														fileName: primaryFile?.displayName ?? null,
													}}
												/>
											</div>
										</TableCell>
									</TableRow>
								)
							})}
					</TableBody>
				</Table>
				{!loading ? (
					<SecretaryPagination
						page={pagination.page}
						pageSize={pagination.pageSize}
						totalItems={pagination.totalItems}
						totalPages={pagination.totalPages}
						onPageChange={pagination.setPage}
					/>
				) : null}
			</CardContent>
			<SendReviewQuoteDialog
				request={quoteTarget}
				open={quoteTarget !== null}
				onOpenChange={open => {
					if (!open) setQuoteTarget(null)
				}}
				onSent={() => setQuoteTarget(null)}
			/>
		</Card>
	)
}

function SecretaryReviewFiles({
	files,
	fileBusy,
	onView,
	onDownload,
}: {
	files: SecretaryDocumentReviewRow["files"]
	fileBusy: { id: string; action: "view" | "download" } | null
	onView: (fileObjectId: string) => void
	onDownload: (fileObjectId: string, name: string | null) => void
}) {
	if (files.length === 0) {
		return <span className="text-muted-foreground text-sm">No files</span>
	}

	return (
		<div className="flex max-w-80 flex-col gap-1.5">
			{files.map(file => {
				const name = file.displayName ?? "Document"
				const anyBusy = fileBusy !== null
				const isViewBusy =
					fileBusy !== null && fileBusy.id === file.fileObjectId && fileBusy.action === "view"
				const isDownloadBusy =
					fileBusy !== null && fileBusy.id === file.fileObjectId && fileBusy.action === "download"
				return (
					<div
						key={file.fileObjectId}
						className="border-border bg-muted/30 flex min-w-0 items-center gap-2 rounded-md border px-2 py-1.5"
					>
						<div className="min-w-0 flex-1">
							<p className="truncate text-sm font-medium" title={name}>
								{name}
							</p>
							<p className="text-muted-foreground text-xs">{formatBytes(file.sizeBytes)}</p>
						</div>
						<div className="flex shrink-0 items-center gap-0.5">
							<button
								type="button"
								className="hover:bg-background focus-visible:ring-ring inline-flex size-7 items-center justify-center rounded-md outline-none focus-visible:ring-2 disabled:opacity-50"
								onClick={() => onView(file.fileObjectId)}
								disabled={anyBusy}
								aria-label={`View ${name}`}
								title="View"
							>
								<HugeiconsIcon icon={ViewFreeIcons} className="size-3.5" strokeWidth={2} />
							</button>
							<button
								type="button"
								className="hover:bg-background focus-visible:ring-ring inline-flex size-7 items-center justify-center rounded-md outline-none focus-visible:ring-2 disabled:opacity-50"
								onClick={() => onDownload(file.fileObjectId, file.displayName)}
								disabled={anyBusy}
								aria-label={`Download ${name}`}
								title="Download"
							>
								<HugeiconsIcon icon={Download04FreeIcons} className="size-3.5" strokeWidth={2} />
							</button>
							<span className="sr-only">
								{isViewBusy ? "Opening..." : isDownloadBusy ? "Saving..." : ""}
							</span>
						</div>
					</div>
				)
			})}
		</div>
	)
}

function QuicksignTable({ rows, loading }: { rows: SecretaryQuicksignRow[]; loading: boolean }) {
	const [statusFilter, setStatusFilter] = React.useState(ALL_STATUSES)
	const filteredRows = React.useMemo(
		() => (statusFilter === ALL_STATUSES ? rows : rows.filter(row => row.status === statusFilter)),
		[rows, statusFilter]
	)
	const pagination = usePaginatedRows(filteredRows, SECRETARY_TABLE_PAGE_SIZE)

	return (
		<Card>
			<CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
				<CardTitle>IEN Progress</CardTitle>
				<StatusFilter
					value={statusFilter}
					options={IEN_STATUS_OPTIONS}
					onChange={setStatusFilter}
					label="Filter IEN status"
				/>
			</CardHeader>
			<CardContent>
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Title</TableHead>
							<TableHead>ENP</TableHead>
							<TableHead>Status</TableHead>
							<TableHead>Mode</TableHead>
							<TableHead>Client</TableHead>
							<TableHead>Completed</TableHead>
							<TableHead className="text-right">Action</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{loading ? <LoadingRows columns={7} /> : null}
						{!loading && rows.length === 0 ? (
							<EmptyRow columns={7} label="No IEN projects." />
						) : null}
						{!loading && rows.length > 0 && filteredRows.length === 0 ? (
							<EmptyRow columns={7} label="No IEN projects match this status." />
						) : null}
						{!loading &&
							pagination.pagedRows.map(row => (
								<TableRow key={row.id}>
									<TableCell className="font-medium">{row.title}</TableCell>
									<TableCell>{row.enpName}</TableCell>
									<TableCell>
										<StatusBadge value={row.status} />
									</TableCell>
									<TableCell className="capitalize">
										{row.signingMode.replaceAll("_", " ")}
									</TableCell>
									<TableCell>{row.clientName ?? "-"}</TableCell>
									<TableCell>{formatDate(row.completedAt)}</TableCell>
									<TableCell className="text-right">
										<SecretaryMessageClientButton
											clientUserId={row.clientUserId}
											source={{
												label: "IEN progress",
												title: row.title,
												fileObjectId: row.documentFileObjectId,
												fileName: row.documentName,
											}}
										/>
									</TableCell>
								</TableRow>
							))}
					</TableBody>
				</Table>
				{!loading ? (
					<SecretaryPagination
						page={pagination.page}
						pageSize={pagination.pageSize}
						totalItems={pagination.totalItems}
						totalPages={pagination.totalPages}
						onPageChange={pagination.setPage}
					/>
				) : null}
			</CardContent>
		</Card>
	)
}

export function SecretaryEnbAccessContent() {
	const rows = useSecretaryEnbAccessQuery()
	return (
		<SimpleRowsPage
			title="ENB Access"
			description="Inspect, copy, disposal, and certified true copy requests for assigned ENPs."
			loading={rows.isPending}
			rows={rows.data ?? []}
			kind="enb"
		/>
	)
}

export function SecretaryRegistryContent() {
	const rows = useSecretaryRegistryQuery()
	return (
		<SimpleRowsPage
			title="Registry"
			description="Read-only notarial book records for assigned ENPs."
			loading={rows.isPending}
			rows={rows.data ?? []}
			kind="registry"
		/>
	)
}

function SimpleRowsPage({
	title,
	description,
	loading,
	rows,
	kind,
}: {
	title: string
	description: string
	loading: boolean
	rows: Array<SecretaryEnbAccessRow | SecretaryRegistryActRow>
	kind: "enb" | "registry"
}) {
	const pagination = usePaginatedRows(rows, SECRETARY_TABLE_PAGE_SIZE)

	return (
		<div className="space-y-6">
			<PageHeader title={title} description={description} />
			<Card>
				<CardContent className="p-0">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Record</TableHead>
								<TableHead>ENP</TableHead>
								<TableHead>Status</TableHead>
								<TableHead>Date</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{loading ? <LoadingRows columns={4} /> : null}
							{!loading && rows.length === 0 ? <EmptyRow columns={4} label="No records." /> : null}
							{!loading &&
								pagination.pagedRows.map(row => (
									<TableRow key={row.id}>
										<TableCell className="font-medium">
											{kind === "enb" && "requesterName" in row ? row.requesterName : null}
											{kind === "registry" && "title" in row ? row.title : null}
										</TableCell>
										<TableCell>{row.enpName}</TableCell>
										<TableCell>
											<StatusBadge
												value={
													kind === "enb" && "outcome" in row
														? row.outcome
														: "scStatus" in row
															? row.scStatus
															: "unknown"
												}
											/>
										</TableCell>
										<TableCell>
											{formatDate(
												kind === "enb" && "requestedAt" in row
													? row.requestedAt
													: "executedAt" in row
														? row.executedAt
														: null
											)}
										</TableCell>
									</TableRow>
								))}
						</TableBody>
					</Table>
					{!loading ? (
						<div className="px-6 pb-4">
							<SecretaryPagination
								page={pagination.page}
								pageSize={pagination.pageSize}
								totalItems={pagination.totalItems}
								totalPages={pagination.totalPages}
								onPageChange={pagination.setPage}
							/>
						</div>
					) : null}
				</CardContent>
			</Card>
		</div>
	)
}

export function SecretaryReportsContent() {
	const report = useSecretaryReportsQuery()
	const data = report.data
	const volumeRows = data?.volumeByEnp ?? []
	const volumePagination = usePaginatedRows(volumeRows, SECRETARY_REPORT_PAGE_SIZE)

	return (
		<div className="space-y-6">
			<PageHeader
				title="Reports"
				description="Activity volume and status summaries across assigned ENPs."
			/>
			<Card>
				<CardHeader>
					<CardTitle>Volume by ENP</CardTitle>
				</CardHeader>
				<CardContent>
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>ENP</TableHead>
								<TableHead>Appointments</TableHead>
								<TableHead>Reviews</TableHead>
								<TableHead>IEN</TableHead>
								<TableHead>Registry</TableHead>
								<TableHead>ENB</TableHead>
								<TableHead className="text-right">Reports</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{report.isPending ? <LoadingRows columns={7} /> : null}
							{!report.isPending && !data?.volumeByEnp.length ? (
								<EmptyRow columns={7} label="No report data." />
							) : null}
							{!report.isPending &&
								volumePagination.pagedRows.map(row => (
									<TableRow key={row.enpUserId}>
										<TableCell className="font-medium">{row.enpName}</TableCell>
										<TableCell>{row.appointments}</TableCell>
										<TableCell>{row.documentReviews}</TableCell>
										<TableCell>{row.quicksignProjects}</TableCell>
										<TableCell>{row.registryActs}</TableCell>
										<TableCell>{row.enbAccessRequests}</TableCell>
										<TableCell className="text-right">
											<Link
												href={`/secretary/reports/${row.enpUserId}` as Route}
												className={cn(
													buttonVariants({ variant: "outline", size: "icon-sm" }),
													"inline-flex"
												)}
												aria-label={`Open ${row.enpName} reports`}
												title="Open reports"
											>
												<HugeiconsIcon icon={Chart01Icon} className="size-3.5" strokeWidth={2} />
											</Link>
										</TableCell>
									</TableRow>
								))}
						</TableBody>
					</Table>
					{!report.isPending ? (
						<SecretaryPagination
							page={volumePagination.page}
							pageSize={volumePagination.pageSize}
							totalItems={volumePagination.totalItems}
							totalPages={volumePagination.totalPages}
							onPageChange={volumePagination.setPage}
						/>
					) : null}
				</CardContent>
			</Card>
			<Card>
				<CardHeader>
					<CardTitle>Status Counts</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
						{data?.statusCounts.map(row => (
							<div key={`${row.group}:${row.status}`} className="rounded-md border p-3">
								<p className="text-muted-foreground text-xs">{row.group}</p>
								<p className="mt-1 text-sm font-medium capitalize">
									{row.status.replaceAll("_", " ")}
								</p>
								<p className="mt-2 text-xl font-semibold">{row.count}</p>
							</div>
						))}
					</div>
				</CardContent>
			</Card>
		</div>
	)
}

export function SecretaryEnpReportsContent({ enpUserId }: { enpUserId: string }) {
	const report = useSecretaryReportsQuery({ enpUserId })
	const volumeRow = report.data?.volumeByEnp[0]
	const totalRequests = volumeRow
		? volumeRow.appointments +
			volumeRow.documentReviews +
			volumeRow.quicksignProjects +
			volumeRow.registryActs +
			volumeRow.enbAccessRequests
		: 0

	return (
		<div className="space-y-6">
			<PageHeader
				title={volumeRow?.enpName ? `${volumeRow.enpName} Reports` : "ENP Reports"}
				description="Activity volume and status summaries for this assigned ENP."
				actions={
					<Link
						href={"/secretary/reports" as Route}
						className={buttonVariants({ variant: "outline", size: "sm" })}
					>
						Back to reports
					</Link>
				}
			/>

			<div className="grid auto-rows-fr gap-4 md:grid-cols-3">
				<SecretaryMetricCard
					label="Total activity"
					value={report.isPending ? undefined : totalRequests}
					subtitle={`${volumeRow?.appointments ?? 0} appointments, ${volumeRow?.documentReviews ?? 0} reviews, ${volumeRow?.quicksignProjects ?? 0} IEN`}
					icon={Chart01Icon}
				/>
				<SecretaryMetricCard
					label="Registry acts"
					value={report.isPending ? undefined : (volumeRow?.registryActs ?? 0)}
					subtitle="Notarial book entries recorded for this ENP."
					icon={BookOpen01Icon}
					tone={(volumeRow?.registryActs ?? 0) > 0 ? "success" : "neutral"}
				/>
				<SecretaryMetricCard
					label="ENB access"
					value={report.isPending ? undefined : (volumeRow?.enbAccessRequests ?? 0)}
					subtitle="Inspect, copy, disposal, and certified true copy requests."
					icon={File01Icon}
					tone={(volumeRow?.enbAccessRequests ?? 0) > 0 ? "warning" : "neutral"}
				/>
			</div>

			<div className="grid gap-4 xl:grid-cols-2">
				<SecretaryChartCard
					title="Request Volume"
					description="Scoped request mix for this ENP."
					icon={Chart01Icon}
					loading={report.isPending}
				>
					<VolumeByEnpChart rows={report.data?.volumeByEnp ?? []} />
				</SecretaryChartCard>
				<SecretaryChartCard
					title="Status Breakdown"
					description="Current status distribution for this ENP."
					icon={File01Icon}
					loading={report.isPending}
				>
					<StatusBreakdownChart rows={report.data?.statusCounts ?? []} />
				</SecretaryChartCard>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Status Counts</CardTitle>
				</CardHeader>
				<CardContent>
					{report.isPending ? (
						<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
							{[0, 1, 2].map(item => (
								<Skeleton key={item} className="h-24 rounded-md" />
							))}
						</div>
					) : report.data?.statusCounts.length ? (
						<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
							{report.data.statusCounts.map(row => (
								<div key={`${row.group}:${row.status}`} className="rounded-md border p-3">
									<p className="text-muted-foreground text-xs">{row.group}</p>
									<p className="mt-1 text-sm font-medium capitalize">
										{row.status.replaceAll("_", " ")}
									</p>
									<p className="mt-2 text-xl font-semibold">{row.count}</p>
								</div>
							))}
						</div>
					) : (
						<p className="text-muted-foreground py-8 text-center text-sm">
							No status activity for this ENP.
						</p>
					)}
				</CardContent>
			</Card>
		</div>
	)
}
