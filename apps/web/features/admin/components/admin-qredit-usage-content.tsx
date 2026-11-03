"use client"

import * as React from "react"
import { Csv01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	AdminGetQreditUsageSummaryInput,
	AdminListQreditUsageInput,
	AdminQreditUsagePeriodPreset,
	IntegrationQreditService,
} from "@repo/contracts"
import { AdminQreditUsagePeriodPresetEnum, IntegrationQreditServiceEnum } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/core/components/ui/select"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"
import {
	useAdminQreditUsageListQuery,
	useAdminQreditUsageSummaryQuery,
} from "@/features/admin/api/admin-qredit-usage.hooks"
import {
	downloadAdminQreditUsageItemsCsv,
	downloadAdminQreditUsageSummaryCsv,
} from "@/features/admin/lib/export-admin-qredit-usage"
import { PostpaidUsageBreakdown } from "@/features/tokens/components/postpaid-usage-breakdown"

const PAGE_SIZE = 50
const ENP_PAGE_SIZE = 25

const PERIOD_LABELS: Record<AdminQreditUsagePeriodPreset, string> = {
	today: "Today",
	yesterday: "Yesterday",
	month: "This month",
	all: "All time",
	custom: "Custom range",
}

const SERVICE_LABELS: Record<IntegrationQreditService, string> = {
	IEN: "IEN (in-person)",
	REN: "REN (remote)",
	HYBRID: "Hybrid",
	CONSULTATION: "Consultation",
	COMMISSION_HEARING: "Commission hearing",
	KYC: "KYC",
	OTHER: "Other",
}

function formatPhp(amount: number): string {
	return new Intl.NumberFormat("en-PH", {
		style: "currency",
		currency: "PHP",
		maximumFractionDigits: 0,
	}).format(amount)
}

function formatQredits(value: number): string {
	return value.toLocaleString("en-PH")
}

function formatWhen(value: string): string {
	return new Date(value).toLocaleString("en-PH", {
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	})
}

function fromDatetimeLocalValue(value: string): string | undefined {
	if (!value) return undefined
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return undefined
	return date.toISOString()
}

function SummaryCard({
	label,
	value,
	hint,
}: {
	label: string
	value: string
	hint?: string
}) {
	return (
		<Card>
			<CardHeader className="pb-2">
				<CardTitle className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					{label}
				</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-2xl font-semibold tabular-nums">{value}</p>
				{hint ? <p className="text-muted-foreground mt-1 text-xs">{hint}</p> : null}
			</CardContent>
		</Card>
	)
}

export function AdminQreditUsageContent() {
	const [period, setPeriod] = React.useState<AdminQreditUsagePeriodPreset>("month")
	const [customFrom, setCustomFrom] = React.useState("")
	const [customTo, setCustomTo] = React.useState("")
	const [service, setService] = React.useState<IntegrationQreditService | "all">("all")
	const [search, setSearch] = React.useState("")
	const [debouncedSearch, setDebouncedSearch] = React.useState("")
	const [subOrgId, setSubOrgId] = React.useState("")
	const [enpId, setEnpId] = React.useState("")
	const [includeUnfinished, setIncludeUnfinished] = React.useState(false)
	const [expandedEnpId, setExpandedEnpId] = React.useState<string | null>(null)
	const [monthlyUsageEnp, setMonthlyUsageEnp] = React.useState<{
		id: string
		name: string
		email: string
	} | null>(null)
	const [page, setPage] = React.useState(0)
	const [enpPage, setEnpPage] = React.useState(0)

	React.useEffect(() => {
		const handle = window.setTimeout(() => setDebouncedSearch(search.trim()), 300)
		return () => window.clearTimeout(handle)
	}, [search])

	React.useEffect(() => {
		setPage(0)
		setEnpPage(0)
	}, [period, customFrom, customTo, service, debouncedSearch, subOrgId, enpId, includeUnfinished])

	const summaryInput = React.useMemo((): AdminGetQreditUsageSummaryInput => {
		const input: AdminGetQreditUsageSummaryInput = {
			period,
			includeUnfinished,
			page: enpPage,
			limit: ENP_PAGE_SIZE,
		}
		if (period === "custom") {
			input.from = fromDatetimeLocalValue(customFrom)
			input.to = fromDatetimeLocalValue(customTo)
		}
		if (service !== "all") input.service = service
		if (debouncedSearch) input.q = debouncedSearch
		if (subOrgId.trim()) input.subOrgId = subOrgId.trim()
		if (enpId.trim()) input.enpId = enpId.trim()
		return input
	}, [
		period,
		customFrom,
		customTo,
		service,
		debouncedSearch,
		subOrgId,
		enpId,
		includeUnfinished,
		enpPage,
	])

	const listInput = React.useMemo((): AdminListQreditUsageInput => {
		return {
			...summaryInput,
			page,
			limit: PAGE_SIZE,
		}
	}, [summaryInput, page])

	const customRangeValid =
		period !== "custom" ||
		Boolean(
			fromDatetimeLocalValue(customFrom) &&
				fromDatetimeLocalValue(customTo) &&
				new Date(fromDatetimeLocalValue(customFrom)!) <
					new Date(fromDatetimeLocalValue(customTo)!)
		)

	const summaryQ = useAdminQreditUsageSummaryQuery(summaryInput, customRangeValid)
	const listQ = useAdminQreditUsageListQuery(listInput, customRangeValid)

	const summary = summaryQ.data
	const list = listQ.data
	const totalPages = Math.max(1, Math.ceil((list?.total ?? 0) / PAGE_SIZE))
	const enpTotalPages = Math.max(
		1,
		Math.ceil((summary?.itemsTotal ?? 0) / (summary?.limit ?? ENP_PAGE_SIZE))
	)

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Filters</CardTitle>
				</CardHeader>
				<CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
					<div className="space-y-2">
						<Label htmlFor="qredit-period">Period</Label>
						<Select
							value={period}
							onValueChange={value =>
								setPeriod(
									AdminQreditUsagePeriodPresetEnum.parse(String(value ?? "month"))
								)
							}
						>
							<SelectTrigger id="qredit-period" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{AdminQreditUsagePeriodPresetEnum.options.map(option => (
									<SelectItem key={option} value={option}>
										{PERIOD_LABELS[option]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-2">
						<Label htmlFor="qredit-service">Service</Label>
						<Select
							value={service}
							onValueChange={value => {
								const next = String(value ?? "all")
								setService(
									next === "all"
										? "all"
										: IntegrationQreditServiceEnum.parse(next)
								)
							}}
						>
							<SelectTrigger id="qredit-service" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="all">All services</SelectItem>
								{IntegrationQreditServiceEnum.options.map(option => (
									<SelectItem key={option} value={option}>
										{SERVICE_LABELS[option]}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</div>

					<div className="space-y-2">
						<Label htmlFor="qredit-search">ENP search</Label>
						<Input
							id="qredit-search"
							placeholder="Name, email, roll no, or user id"
							value={search}
							onChange={event => setSearch(event.target.value)}
						/>
					</div>

					<div className="space-y-2">
						<Label htmlFor="qredit-enp-id">ENP user id</Label>
						<Input
							id="qredit-enp-id"
							placeholder="Exact ENP user id"
							value={enpId}
							onChange={event => setEnpId(event.target.value)}
						/>
					</div>

					<div className="space-y-2">
						<Label htmlFor="qredit-sub-org">Workspace / sub-org id</Label>
						<Input
							id="qredit-sub-org"
							placeholder="Workspace id (includes child enterprises)"
							value={subOrgId}
							onChange={event => setSubOrgId(event.target.value)}
						/>
					</div>

					<div className="flex items-end gap-2 pb-1">
						<Checkbox
							id="qredit-unfinished"
							checked={includeUnfinished}
							onCheckedChange={checked => setIncludeUnfinished(checked === true)}
						/>
						<Label htmlFor="qredit-unfinished" className="font-normal">
							Include unfinished sessions
						</Label>
					</div>

					{period === "custom" ? (
						<>
							<div className="space-y-2">
								<Label htmlFor="qredit-from">From</Label>
								<Input
									id="qredit-from"
									type="datetime-local"
									value={customFrom}
									onChange={event => setCustomFrom(event.target.value)}
								/>
							</div>
							<div className="space-y-2">
								<Label htmlFor="qredit-to">To (exclusive)</Label>
								<Input
									id="qredit-to"
									type="datetime-local"
									value={customTo}
									onChange={event => setCustomTo(event.target.value)}
								/>
							</div>
						</>
					) : null}
				</CardContent>
			</Card>

			{!customRangeValid ? (
				<p className="text-destructive text-sm">
					Custom range needs a valid From and To, with From before To.
				</p>
			) : null}

			{summaryQ.isError || listQ.isError ? (
				<p className="text-destructive text-sm">Could not load ENP Qredit usage.</p>
			) : null}

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<SummaryCard
					label="Overall Qredits"
					value={formatQredits(summary?.overall.qredits ?? 0)}
					hint={summary ? formatPhp(summary.overall.amountPhp) : undefined}
				/>
				<SummaryCard
					label="ENPs with usage"
					value={formatQredits(summary?.overall.enpCount ?? 0)}
					hint={
						summary
							? `${PERIOD_LABELS[summary.period.preset]} · ₱${summary.phpPerQredit}/Qredit`
							: undefined
					}
				/>
				<SummaryCard
					label="Prepaid"
					value={formatQredits(summary?.overall.prepaidQredits ?? 0)}
					hint={summary ? formatPhp(summary.overall.prepaidAmountPhp) : undefined}
				/>
				<SummaryCard
					label="Postpaid"
					value={formatQredits(summary?.overall.postpaidQredits ?? 0)}
					hint={summary ? formatPhp(summary.overall.postpaidAmountPhp) : undefined}
				/>
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Overall by service</CardTitle>
					<p className="text-muted-foreground mt-1 text-xs">
						{summary
							? `${formatWhen(summary.period.from)} → ${formatWhen(summary.period.to)}`
							: "Loading period…"}
					</p>
				</CardHeader>
				<CardContent>
					{summaryQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading overall totals…</p>
					) : (summary?.overall.byService.length ?? 0) === 0 ? (
						<p className="text-muted-foreground text-sm">No Qredit usage in this period.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Service</TableHead>
									<TableHead className="text-right">Sessions</TableHead>
									<TableHead className="text-right">Qredits</TableHead>
									<TableHead className="text-right">Amount</TableHead>
									<TableHead className="text-right">Postpaid</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{summary?.overall.byService.map(row => (
									<TableRow key={row.service}>
										<TableCell className="font-medium">
											{SERVICE_LABELS[row.service]}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{row.sessions}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatQredits(row.qredits)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatPhp(row.amountPhp)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatQredits(row.postpaidQredits)}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<div>
						<CardTitle>Per ENP totals</CardTitle>
						<p className="text-muted-foreground mt-1 text-xs">
							{summary
								? `${summary.itemsTotal.toLocaleString()} ENP${summary.itemsTotal === 1 ? "" : "s"}`
								: null}
						</p>
					</div>
					{summary && summary.items.length > 0 ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => downloadAdminQreditUsageSummaryCsv(summary)}
						>
							<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
							Export page
						</Button>
					) : null}
				</CardHeader>
				<CardContent className="space-y-4">
					{summaryQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading ENP totals…</p>
					) : (summary?.itemsTotal ?? 0) === 0 ? (
						<p className="text-muted-foreground text-sm">No ENPs match these filters.</p>
					) : (
						<>
							<Table>
								<TableHeader>
									<TableRow>
										<TableHead>ENP</TableHead>
										<TableHead className="text-right">Qredits</TableHead>
										<TableHead className="text-right">Amount</TableHead>
										<TableHead className="text-right">Prepaid</TableHead>
										<TableHead className="text-right">Postpaid</TableHead>
										<TableHead className="text-right">Details</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{summary?.items.map(item => {
										const open = expandedEnpId === item.enp.id
										return (
											<React.Fragment key={item.enp.id}>
												<TableRow>
													<TableCell>
														<div className="font-medium">{item.enp.name}</div>
														<div className="text-muted-foreground text-xs">
															{item.enp.email}
															{item.enp.rollNo ? ` · ${item.enp.rollNo}` : ""}
														</div>
													</TableCell>
													<TableCell className="text-right tabular-nums">
														{formatQredits(item.totals.qredits)}
													</TableCell>
													<TableCell className="text-right tabular-nums">
														{formatPhp(item.totals.amountPhp)}
													</TableCell>
													<TableCell className="text-right tabular-nums">
														{formatQredits(item.totals.prepaidQredits)}
													</TableCell>
													<TableCell className="text-right tabular-nums">
														{formatQredits(item.totals.postpaidQredits)}
													</TableCell>
													<TableCell className="text-right">
														<div className="flex flex-wrap justify-end gap-1">
															<Button
																type="button"
																variant="ghost"
																size="sm"
																onClick={() =>
																	setMonthlyUsageEnp({
																		id: item.enp.id,
																		name: item.enp.name,
																		email: item.enp.email,
																	})
																}
															>
																Monthly usage
															</Button>
															<Button
																type="button"
																variant="ghost"
																size="sm"
																onClick={() =>
																	setExpandedEnpId(open ? null : item.enp.id)
																}
															>
																{open ? "Hide" : "Show"}
															</Button>
														</div>
													</TableCell>
												</TableRow>
												{open
													? item.byService.length > 0
														? item.byService.map(serviceRow => (
																<TableRow
																	key={`${item.enp.id}-${serviceRow.service}`}
																	className="bg-muted/30"
																>
																	<TableCell>
																		<div className="pl-4">
																			<div className="flex items-center gap-2">
																				<Badge variant="secondary">
																					{SERVICE_LABELS[serviceRow.service]}
																				</Badge>
																				<span className="text-muted-foreground text-xs">
																					{serviceRow.sessions} session
																					{serviceRow.sessions === 1 ? "" : "s"}
																				</span>
																			</div>
																			<ul className="text-muted-foreground mt-2 space-y-1 text-xs">
																				{serviceRow.charges.map(charge => (
																					<li key={charge.chargeType}>
																						{charge.chargeLabel}:{" "}
																						{formatQredits(charge.qredits)} Qredits (
																						{charge.count})
																					</li>
																				))}
																			</ul>
																		</div>
																	</TableCell>
																	<TableCell className="text-right tabular-nums">
																		{formatQredits(serviceRow.qredits)}
																	</TableCell>
																	<TableCell className="text-right tabular-nums">
																		{formatPhp(serviceRow.amountPhp)}
																	</TableCell>
																	<TableCell className="text-right tabular-nums">
																		—
																	</TableCell>
																	<TableCell className="text-right tabular-nums">
																		{formatQredits(serviceRow.postpaidQredits)}
																	</TableCell>
																	<TableCell />
																</TableRow>
															))
														: [
																<TableRow
																	key={`${item.enp.id}-empty`}
																	className="bg-muted/30"
																>
																	<TableCell
																		colSpan={6}
																		className="text-muted-foreground pl-8 text-xs"
																	>
																		No Qredit charges in this period.
																	</TableCell>
																</TableRow>,
															]
													: null}
											</React.Fragment>
										)
									})}
								</TableBody>
							</Table>

							{(summary?.itemsTotal ?? 0) > (summary?.limit ?? ENP_PAGE_SIZE) ? (
								<div className="flex items-center justify-between gap-3">
									<p className="text-muted-foreground text-xs">
										Page {(summary?.page ?? enpPage) + 1} of {enpTotalPages}
									</p>
									<div className="flex gap-2">
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={enpPage <= 0}
											onClick={() => setEnpPage(current => Math.max(0, current - 1))}
										>
											Previous
										</Button>
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={enpPage + 1 >= enpTotalPages}
											onClick={() => setEnpPage(current => current + 1)}
										>
											Next
										</Button>
									</div>
								</div>
							) : null}
						</>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
					<div>
						<CardTitle>Itemized charges</CardTitle>
						<p className="text-muted-foreground mt-1 text-xs">
							{list ? `${list.total.toLocaleString()} charge${list.total === 1 ? "" : "s"}` : null}
						</p>
					</div>
					{list && list.items.length > 0 ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => downloadAdminQreditUsageItemsCsv(list)}
						>
							<HugeiconsIcon icon={Csv01Icon} className="size-3.5" strokeWidth={2} />
							Export page
						</Button>
					) : null}
				</CardHeader>
				<CardContent className="space-y-4">
					{listQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading charges…</p>
					) : (list?.items.length ?? 0) === 0 ? (
						<p className="text-muted-foreground text-sm">No charges match these filters.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Billable</TableHead>
									<TableHead>ENP</TableHead>
									<TableHead>Service</TableHead>
									<TableHead>Charge</TableHead>
									<TableHead className="text-right">Qredits</TableHead>
									<TableHead className="text-right">Amount</TableHead>
									<TableHead>Workspace</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{list?.items.map(item => (
									<TableRow key={item.id}>
										<TableCell className="whitespace-nowrap text-xs">
											{formatWhen(item.billableAt)}
										</TableCell>
										<TableCell>
											<div className="font-medium">{item.enp.name}</div>
											<div className="text-muted-foreground text-xs">{item.enp.email}</div>
										</TableCell>
										<TableCell>
											<Badge variant="secondary">{SERVICE_LABELS[item.service]}</Badge>
										</TableCell>
										<TableCell>
											<div>{item.chargeLabel}</div>
											{item.appointment?.title ? (
												<div className="text-muted-foreground text-xs">
													{item.appointment.title}
												</div>
											) : null}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatQredits(item.qredits)}
										</TableCell>
										<TableCell className="text-right tabular-nums">
											{formatPhp(item.amountPhp)}
										</TableCell>
										<TableCell className="text-xs">
											{item.workspace?.name ?? "—"}
										</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}

					{list && list.total > PAGE_SIZE ? (
						<div className="flex items-center justify-between gap-3">
							<p className="text-muted-foreground text-xs">
								Page {page + 1} of {totalPages}
							</p>
							<div className="flex gap-2">
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={page <= 0}
									onClick={() => setPage(current => Math.max(0, current - 1))}
								>
									Previous
								</Button>
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={page + 1 >= totalPages}
									onClick={() => setPage(current => current + 1)}
								>
									Next
								</Button>
							</div>
						</div>
					) : null}
				</CardContent>
			</Card>

			<Dialog
				open={monthlyUsageEnp !== null}
				onOpenChange={open => {
					if (!open) setMonthlyUsageEnp(null)
				}}
			>
				<DialogContent className="max-h-[90vh] w-full gap-0 overflow-y-auto p-0 sm:max-w-4xl">
					{monthlyUsageEnp ? (
						<>
							<DialogHeader className="border-b p-4 pr-12">
								<DialogTitle>Monthly Qredit usage</DialogTitle>
								<DialogDescription>
									{monthlyUsageEnp.name}
									{monthlyUsageEnp.email ? ` · ${monthlyUsageEnp.email}` : ""}
								</DialogDescription>
							</DialogHeader>
							<div className="p-4">
								<PostpaidUsageBreakdown
									key={monthlyUsageEnp.id}
									mode="admin"
									enpUserId={monthlyUsageEnp.id}
									initialStatementId={null}
								/>
							</div>
						</>
					) : null}
				</DialogContent>
			</Dialog>
		</div>
	)
}
