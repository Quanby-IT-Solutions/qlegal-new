"use client"

import * as React from "react"
import { Csv01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type {
	AdminListFreeQreditUsageInput,
	AdminListFreeQreditsInput,
	AdminQreditUsagePeriodPreset,
} from "@repo/contracts"
import { AdminQreditUsagePeriodPresetEnum } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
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
	useAdminFreeQreditUsageQuery,
	useAdminFreeQreditsQuery,
} from "@/features/admin/api/admin-free-qredits.hooks"
import {
	downloadAdminFreeQreditBalancesCsv,
	downloadAdminFreeQreditUsageCsv,
} from "@/features/admin/lib/export-admin-free-qredits"

const PAGE_SIZE = 50

type WorkspaceFilter = "all" | "personal" | "firm"

const PERIOD_LABELS: Record<AdminQreditUsagePeriodPreset, string> = {
	today: "Today",
	yesterday: "Yesterday",
	month: "This month",
	all: "All time",
	custom: "Custom range",
}

function formatQredits(value: number): string {
	return value.toLocaleString("en-PH")
}

function fromDatetimeLocalValue(value: string): string | undefined {
	if (!value) return undefined
	const date = new Date(value)
	if (Number.isNaN(date.getTime())) return undefined
	return date.toISOString()
}

function SummaryCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
	return (
		<Card>
			<CardHeader className="pb-2">
				<CardTitle className="text-muted-foreground text-sm font-medium">{label}</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-2xl font-semibold tabular-nums">{value}</p>
				{hint ? <p className="text-muted-foreground mt-1 text-xs">{hint}</p> : null}
			</CardContent>
		</Card>
	)
}

export function AdminFreeQreditsContent() {
	const [tab, setTab] = React.useState<"balances" | "usage">("balances")
	const [searchInput, setSearchInput] = React.useState("")
	const [q, setQ] = React.useState("")
	const [workspace, setWorkspace] = React.useState<WorkspaceFilter>("all")
	const [includeZero, setIncludeZero] = React.useState(false)
	const [balancePage, setBalancePage] = React.useState(0)
	const [usagePage, setUsagePage] = React.useState(0)
	const [period, setPeriod] = React.useState<AdminQreditUsagePeriodPreset>("month")
	const [customFrom, setCustomFrom] = React.useState("")
	const [customTo, setCustomTo] = React.useState("")

	React.useEffect(() => {
		const handle = window.setTimeout(() => {
			setQ(searchInput.trim())
			setBalancePage(0)
			setUsagePage(0)
		}, 300)
		return () => window.clearTimeout(handle)
	}, [searchInput])

	const balanceInput: AdminListFreeQreditsInput = {
		limit: PAGE_SIZE,
		offset: balancePage * PAGE_SIZE,
		q: q || undefined,
		includeZero: includeZero || undefined,
		workspace: workspace === "all" ? undefined : workspace,
	}

	const usageInput: AdminListFreeQreditUsageInput = {
		limit: PAGE_SIZE,
		offset: usagePage * PAGE_SIZE,
		q: q || undefined,
		workspace: workspace === "all" ? undefined : workspace,
		period,
		from: period === "custom" ? fromDatetimeLocalValue(customFrom) : undefined,
		to: period === "custom" ? fromDatetimeLocalValue(customTo) : undefined,
	}

	const balancesQ = useAdminFreeQreditsQuery(balanceInput, tab === "balances")
	const usageQ = useAdminFreeQreditUsageQuery(
		usageInput,
		tab === "usage" && (period !== "custom" || Boolean(usageInput.from && usageInput.to))
	)

	const balanceItems = balancesQ.data?.items ?? []
	const balanceTotal = balancesQ.data?.total ?? 0
	const usageItems = usageQ.data?.items ?? []
	const usageTotal = usageQ.data?.total ?? 0
	const overall = usageQ.data?.overall

	return (
		<div className="space-y-4">
			<div className="flex flex-wrap gap-2">
				<Button
					type="button"
					size="sm"
					variant={tab === "balances" ? "default" : "outline"}
					onClick={() => setTab("balances")}
				>
					Balances
				</Button>
				<Button
					type="button"
					size="sm"
					variant={tab === "usage" ? "default" : "outline"}
					onClick={() => setTab("usage")}
				>
					Usage
				</Button>
			</div>

			<Card>
				<CardHeader className="space-y-4">
					<div className="flex flex-wrap items-end justify-between gap-3">
						<div>
							<CardTitle className="text-base">
								{tab === "balances" ? "Free Qredit balances" : "Free vs purchased usage"}
							</CardTitle>
							<p className="text-muted-foreground mt-1 text-sm">
								{tab === "balances"
									? "ENPs with remaining free (bonus) Qredits, plus lifetime grant totals."
									: "Period spend attributed to free vs purchased Qredits (bonus spent first)."}
							</p>
						</div>
						<div className="flex flex-wrap gap-2">
							{tab === "balances" ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={balanceItems.length === 0}
									onClick={() => downloadAdminFreeQreditBalancesCsv(balanceItems)}
								>
									<HugeiconsIcon icon={Csv01Icon} className="size-4" />
									Export CSV
								</Button>
							) : (
								<Button
									type="button"
									variant="outline"
									size="sm"
									disabled={!usageQ.data || usageItems.length === 0}
									onClick={() => usageQ.data && downloadAdminFreeQreditUsageCsv(usageQ.data)}
								>
									<HugeiconsIcon icon={Csv01Icon} className="size-4" />
									Export CSV
								</Button>
							)}
						</div>
					</div>

					<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="free-q-search">ENP</Label>
							<Input
								id="free-q-search"
								placeholder="Name or email"
								value={searchInput}
								onChange={e => setSearchInput(e.target.value)}
								className="h-8"
							/>
						</div>
						<div className="flex flex-col gap-1.5">
							<Label htmlFor="free-q-workspace">Workspace</Label>
							<Select
								value={workspace}
								onValueChange={v => {
									setWorkspace((v as WorkspaceFilter) || "all")
									setBalancePage(0)
									setUsagePage(0)
								}}
							>
								<SelectTrigger id="free-q-workspace" className="h-8">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectItem value="all">All</SelectItem>
									<SelectItem value="personal">Personal</SelectItem>
									<SelectItem value="firm">Firm</SelectItem>
								</SelectContent>
							</Select>
						</div>
						{tab === "balances" ? (
							<div className="flex items-end gap-2 pb-1">
								<Checkbox
									id="free-q-include-zero"
									checked={includeZero}
									onCheckedChange={checked => {
										setIncludeZero(checked === true)
										setBalancePage(0)
									}}
								/>
								<Label htmlFor="free-q-include-zero" className="text-sm font-normal">
									Include zero balances
								</Label>
							</div>
						) : (
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="free-q-period">Period</Label>
								<Select
									value={period}
									onValueChange={v => {
										const next = AdminQreditUsagePeriodPresetEnum.parse(v)
										setPeriod(next)
										setUsagePage(0)
									}}
								>
									<SelectTrigger id="free-q-period" className="h-8">
										<SelectValue>{PERIOD_LABELS[period]}</SelectValue>
									</SelectTrigger>
									<SelectContent>
										{AdminQreditUsagePeriodPresetEnum.options.map(value => (
											<SelectItem key={value} value={value}>
												{PERIOD_LABELS[value]}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							</div>
						)}
					</div>

					{tab === "usage" && period === "custom" ? (
						<div className="grid gap-3 sm:grid-cols-2">
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="free-q-from">From</Label>
								<Input
									id="free-q-from"
									type="datetime-local"
									value={customFrom}
									onChange={e => setCustomFrom(e.target.value)}
									className="h-8"
								/>
							</div>
							<div className="flex flex-col gap-1.5">
								<Label htmlFor="free-q-to">To</Label>
								<Input
									id="free-q-to"
									type="datetime-local"
									value={customTo}
									onChange={e => setCustomTo(e.target.value)}
									className="h-8"
								/>
							</div>
						</div>
					) : null}
				</CardHeader>

				<CardContent className="space-y-4">
					{tab === "usage" && overall ? (
						<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
							<SummaryCard
								label="Free spent"
								value={formatQredits(overall.freeQreditsSpent)}
								hint="From bonus bucket"
							/>
							<SummaryCard
								label="Purchased spent"
								value={formatQredits(overall.purchasedQreditsSpent)}
								hint="Where bonus metadata was present"
							/>
							<SummaryCard
								label="Admin granted"
								value={formatQredits(overall.adminGranted)}
								hint="Free Qredits granted in period"
							/>
							<SummaryCard
								label="Wallets"
								value={formatQredits(overall.enpWalletCount)}
								hint="With activity or remaining free"
							/>
						</div>
					) : null}

					{tab === "balances" ? (
						balancesQ.isLoading ? (
							<div className="space-y-2">
								<Skeleton className="h-10 w-full" />
								<Skeleton className="h-10 w-full" />
							</div>
						) : balancesQ.isError ? (
							<p className="text-destructive text-sm" role="alert">
								Could not load free Qredit balances.
							</p>
						) : balanceItems.length === 0 ? (
							<p className="text-muted-foreground text-sm">No free Qredit balances found.</p>
						) : (
							<>
								<Table className="min-w-[56rem]">
									<TableHeader>
										<TableRow>
											<TableHead>ENP</TableHead>
											<TableHead>Workspace</TableHead>
											<TableHead className="text-right">Free remaining</TableHead>
											<TableHead className="text-right">Available</TableHead>
											<TableHead className="text-right">Purchased</TableHead>
											<TableHead className="text-right">Admin granted</TableHead>
											<TableHead className="text-right">Other free credits</TableHead>
										</TableRow>
									</TableHeader>
									<TableBody>
										{balanceItems.map(row => (
											<TableRow key={`${row.userId}:${row.workspaceSubOrgId}`}>
												<TableCell className="max-w-[16rem]">
													<p className="truncate text-sm font-medium">{row.userName || "—"}</p>
													<p className="text-muted-foreground truncate text-xs">
														{row.userEmail}
													</p>
												</TableCell>
												<TableCell>
													<div className="flex flex-col gap-1">
														<span className="text-sm">{row.workspaceName}</span>
														<Badge variant="secondary" className="w-fit">
															{row.workspaceKind}
														</Badge>
													</div>
												</TableCell>
												<TableCell className="text-right text-sm font-medium tabular-nums">
													{formatQredits(row.bonusTokens)}
												</TableCell>
												<TableCell className="text-right text-sm tabular-nums">
													{formatQredits(row.availableTokens)}
												</TableCell>
												<TableCell className="text-right text-sm tabular-nums">
													{formatQredits(row.purchasedTokens)}
												</TableCell>
												<TableCell className="text-right text-sm tabular-nums">
													{formatQredits(row.lifetimeAdminGranted)}
												</TableCell>
												<TableCell className="text-right text-sm tabular-nums">
													{formatQredits(row.lifetimeOtherBonusCredits)}
												</TableCell>
											</TableRow>
										))}
									</TableBody>
								</Table>
								<div className="flex flex-wrap items-center justify-between gap-2">
									<p className="text-muted-foreground text-xs">
										Showing {balancePage * PAGE_SIZE + 1}–
										{Math.min((balancePage + 1) * PAGE_SIZE, balanceTotal)} of {balanceTotal}
									</p>
									<div className="flex gap-2">
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={balancePage === 0 || balancesQ.isFetching}
											onClick={() => setBalancePage(p => Math.max(0, p - 1))}
										>
											Previous
										</Button>
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={(balancePage + 1) * PAGE_SIZE >= balanceTotal || balancesQ.isFetching}
											onClick={() => setBalancePage(p => p + 1)}
										>
											Next
										</Button>
									</div>
								</div>
							</>
						)
					) : usageQ.isLoading ? (
						<div className="space-y-2">
							<Skeleton className="h-10 w-full" />
							<Skeleton className="h-10 w-full" />
						</div>
					) : usageQ.isError ? (
						<p className="text-destructive text-sm" role="alert">
							Could not load free Qredit usage.
						</p>
					) : usageItems.length === 0 ? (
						<p className="text-muted-foreground text-sm">No free Qredit usage for this period.</p>
					) : (
						<>
							<Table className="min-w-[56rem]">
								<TableHeader>
									<TableRow>
										<TableHead>ENP</TableHead>
										<TableHead>Workspace</TableHead>
										<TableHead className="text-right">Free remaining</TableHead>
										<TableHead className="text-right">Free spent</TableHead>
										<TableHead className="text-right">Purchased spent</TableHead>
										<TableHead className="text-right">Admin granted</TableHead>
									</TableRow>
								</TableHeader>
								<TableBody>
									{usageItems.map(row => (
										<TableRow key={`${row.userId}:${row.workspaceSubOrgId}`}>
											<TableCell className="max-w-[16rem]">
												<p className="truncate text-sm font-medium">{row.userName || "—"}</p>
												<p className="text-muted-foreground truncate text-xs">{row.userEmail}</p>
											</TableCell>
											<TableCell>
												<div className="flex flex-col gap-1">
													<span className="text-sm">{row.workspaceName}</span>
													<Badge variant="secondary" className="w-fit">
														{row.workspaceKind}
													</Badge>
												</div>
											</TableCell>
											<TableCell className="text-right text-sm tabular-nums">
												{formatQredits(row.bonusTokens)}
											</TableCell>
											<TableCell className="text-right text-sm font-medium tabular-nums">
												{formatQredits(row.freeQreditsSpent)}
											</TableCell>
											<TableCell className="text-right text-sm tabular-nums">
												{formatQredits(row.purchasedQreditsSpent)}
											</TableCell>
											<TableCell className="text-right text-sm tabular-nums">
												{formatQredits(row.adminGrantedInPeriod)}
											</TableCell>
										</TableRow>
									))}
								</TableBody>
							</Table>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<p className="text-muted-foreground text-xs">
									Showing {usagePage * PAGE_SIZE + 1}–
									{Math.min((usagePage + 1) * PAGE_SIZE, usageTotal)} of {usageTotal}
								</p>
								<div className="flex gap-2">
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={usagePage === 0 || usageQ.isFetching}
										onClick={() => setUsagePage(p => Math.max(0, p - 1))}
									>
										Previous
									</Button>
									<Button
										type="button"
										variant="outline"
										size="sm"
										disabled={(usagePage + 1) * PAGE_SIZE >= usageTotal || usageQ.isFetching}
										onClick={() => setUsagePage(p => p + 1)}
									>
										Next
									</Button>
								</div>
							</div>
						</>
					)}
				</CardContent>
			</Card>
		</div>
	)
}
