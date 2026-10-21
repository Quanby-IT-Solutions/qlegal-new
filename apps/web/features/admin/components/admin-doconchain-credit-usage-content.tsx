"use client"

import * as React from "react"

import type { DoconchainCreditUsageResult } from "@repo/contracts"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Label } from "@/core/components/ui/label"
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
import { useAdminDoconchainCreditUsageQuery } from "@/features/admin/api/admin-doconchain-credit-usage.hooks"

function currentMonthKey(): string {
	const now = new Date()
	return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

function monthLabel(monthKey: string): string {
	if (monthKey === "all") return "All time"
	const [year, mon] = monthKey.split("-").map(Number)
	if (!year || !mon) return monthKey
	return new Date(year, mon - 1, 1).toLocaleDateString(undefined, {
		month: "long",
		year: "numeric",
	})
}

function formatWhen(value: string): string {
	return new Date(value).toLocaleString(undefined, {
		year: "numeric",
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	})
}

function poolLabel(kind: "parent" | "sub-org"): string {
	return kind === "parent" ? "Parent organization" : "Sub-organization"
}

function SummaryCard({ label, value }: { label: string; value: number }) {
	return (
		<Card>
			<CardHeader className="pb-2">
				<CardTitle className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
					{label}
				</CardTitle>
			</CardHeader>
			<CardContent>
				<p className="text-2xl font-semibold tabular-nums">{value.toLocaleString()}</p>
			</CardContent>
		</Card>
	)
}

export function AdminDoconchainCreditUsageContent() {
	const [month, setMonth] = React.useState("all")
	const usageQ = useAdminDoconchainCreditUsageQuery(month)
	const data = usageQ.data as DoconchainCreditUsageResult | undefined
	const monthOptions = React.useMemo(() => {
		const keys = new Set<string>(["all", currentMonthKey(), ...(data?.months ?? [])])
		return [...keys]
	}, [data?.months])

	return (
		<div className="space-y-6">
			<Card>
				<CardHeader>
					<CardTitle>Period</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="max-w-xs space-y-2">
						<Label htmlFor="dc-credit-month">Month</Label>
						<Select value={month} onValueChange={value => setMonth(String(value ?? "all"))}>
							<SelectTrigger id="dc-credit-month" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{monthOptions.map(option => (
									<SelectItem key={option} value={option}>
										{monthLabel(option)}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
						<p className="text-muted-foreground text-xs">
							1 credit per Document Vault project. Vault-linked firms spend their sub-organization
							credits. Enterprises we create here, and independent notaries, spend the parent
							organization credits. The pool follows each notary&apos;s current firm.
						</p>
					</div>
				</CardContent>
			</Card>

			{usageQ.isError ? (
				<p className="text-destructive text-sm">Could not load DocOnChain credit consumption.</p>
			) : null}

			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<SummaryCard label="Projects" value={data?.summary.projectCount ?? 0} />
				<SummaryCard label="Credits used" value={data?.summary.credits ?? 0} />
				<SummaryCard label="Parent credits" value={data?.summary.parentCredits ?? 0} />
				<SummaryCard label="Sub-org credits" value={data?.summary.subOrgCredits ?? 0} />
			</div>

			<Card>
				<CardHeader>
					<CardTitle>Credit pools — {monthLabel(data?.month ?? month)}</CardTitle>
				</CardHeader>
				<CardContent>
					{usageQ.isLoading ? (
						<p className="text-muted-foreground text-sm">Loading consumption…</p>
					) : (data?.pools.length ?? 0) === 0 ? (
						<p className="text-muted-foreground text-sm">
							No Document Vault projects in this period.
						</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Pool</TableHead>
									<TableHead>Charged to</TableHead>
									<TableHead className="text-right">Projects</TableHead>
									<TableHead className="text-right">Credits</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data?.pools.map(pool => (
									<TableRow key={pool.key}>
										<TableCell className="font-medium">{pool.name}</TableCell>
										<TableCell>{poolLabel(pool.kind)}</TableCell>
										<TableCell className="text-right tabular-nums">{pool.projectCount}</TableCell>
										<TableCell className="text-right tabular-nums">{pool.credits}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>By enterprise</CardTitle>
				</CardHeader>
				<CardContent>
					{(data?.enterprises.length ?? 0) === 0 ? (
						<p className="text-muted-foreground text-sm">No enterprises in this period.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>Enterprise</TableHead>
									<TableHead>Credit pool</TableHead>
									<TableHead className="text-right">Projects</TableHead>
									<TableHead className="text-right">Credits</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data?.enterprises.map(row => (
									<TableRow key={row.id ?? "independent"}>
										<TableCell className="font-medium">{row.name}</TableCell>
										<TableCell>{row.poolName}</TableCell>
										<TableCell className="text-right tabular-nums">{row.projectCount}</TableCell>
										<TableCell className="text-right tabular-nums">{row.credits}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Transactions</CardTitle>
				</CardHeader>
				<CardContent>
					{(data?.transactions.length ?? 0) === 0 ? (
						<p className="text-muted-foreground text-sm">No projects in this period.</p>
					) : (
						<Table>
							<TableHeader>
								<TableRow>
									<TableHead>When</TableHead>
									<TableHead>Document</TableHead>
									<TableHead>Notary</TableHead>
									<TableHead>Enterprise</TableHead>
									<TableHead>Pool</TableHead>
									<TableHead className="text-right">Credits</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{data?.transactions.map(row => (
									<TableRow key={row.projectId}>
										<TableCell className="whitespace-nowrap">{formatWhen(row.createdAt)}</TableCell>
										<TableCell className="max-w-64 truncate font-medium">{row.title}</TableCell>
										<TableCell>
											<div>{row.enpName}</div>
											<div className="text-muted-foreground text-xs">{row.enpEmail}</div>
										</TableCell>
										<TableCell>{row.enterpriseName}</TableCell>
										<TableCell>{row.poolName}</TableCell>
										<TableCell className="text-right tabular-nums">{row.credits}</TableCell>
									</TableRow>
								))}
							</TableBody>
						</Table>
					)}
					{(data?.summary.projectCount ?? 0) > (data?.transactions.length ?? 0) ? (
						<p className="text-muted-foreground mt-3 text-xs">
							Showing the {data?.transactions.length} most recent projects. Totals above include
							every project in the period.
						</p>
					) : null}
				</CardContent>
			</Card>
		</div>
	)
}
