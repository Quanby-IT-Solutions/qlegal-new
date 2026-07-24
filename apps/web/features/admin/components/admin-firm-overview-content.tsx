"use client"

import type { Route } from "next"
import Link from "next/link"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { useAdminFirmDashboardQuery } from "@/features/admin/api/admin.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

export function AdminFirmOverviewContent() {
	const dashboard = useAdminFirmDashboardQuery()
	const profileQ = useAuthProfileMeQuery()
	const canManageStaff = profileQ.data?.role === "admin"

	if (dashboard.isLoading) {
		return (
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{Array.from({ length: 4 }).map((_, i) => (
					<Skeleton key={i} className="h-28 rounded-xl" />
				))}
			</div>
		)
	}

	if (dashboard.isError || !dashboard.data) {
		return (
			<p className="text-destructive text-sm">
				{dashboard.error instanceof Error
					? dashboard.error.message
					: "Could not load firm overview."}
			</p>
		)
	}

	const d = dashboard.data
	const firmLabel = d.subOrgName ?? "Firm"

	return (
		<div className="space-y-6">
			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<KpiCard
					title="Platform credits"
					value={d.availableCredits === null ? "—" : d.availableCredits.toLocaleString()}
					subtitle={
						d.availableCredits === null
							? "Wallet not enabled"
							: `≈ ${d.appointmentsRemaining} appointments${d.lowBalance ? " · low" : ""}`
					}
				/>
				<KpiCard
					title="Firm ENPs"
					value={d.firmEnpCount}
					subtitle={`${d.appointmentCount} appointments · ${d.registryActCount} registry`}
				/>
				<KpiCard
					title="Secretaries"
					value={d.activeSecretaryCount}
					subtitle={`${d.activeAssignmentCount} active ENP assignments`}
				/>
				<KpiCard
					title="Organization"
					value={firmLabel}
					subtitle={d.subOrgId ? "Billing firm" : "Not linked"}
				/>
			</div>

			<div className="grid gap-6 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Quick actions</CardTitle>
					</CardHeader>
					<CardContent className="flex flex-wrap gap-2">
						{canManageStaff ? (
							<>
								<Button
									variant="outline"
									size="sm"
									nativeButton={false}
									render={<Link href={"/admin/firm-enps" as Route} />}
								>
									View firm ENPs
								</Button>
								<Button
									variant="outline"
									size="sm"
									nativeButton={false}
									render={<Link href={"/admin/secretaries" as Route} />}
								>
									Manage secretaries
								</Button>
							</>
						) : null}
						<Button
							variant="outline"
							size="sm"
							nativeButton={false}
							render={<Link href={"/admin/firm-credits" as Route} />}
						>
							Platform credits
						</Button>
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>What this portal covers</CardTitle>
					</CardHeader>
					<CardContent className="text-muted-foreground text-sm">
						<ul className="list-inside list-disc space-y-1">
							<li>ENPs linked to {firmLabel} via DocOnChain membership</li>
							{canManageStaff ? (
								<li>Secretary accounts and which ENPs they can monitor</li>
							) : null}
							<li>Prepaid platform credits for firm-sponsored appointments</li>
						</ul>
					</CardContent>
				</Card>
			</div>
		</div>
	)
}

function KpiCard({
	title,
	value,
	subtitle,
}: {
	title: string
	value: string | number
	subtitle: string
}) {
	return (
		<Card>
			<CardContent className="pt-6">
				<p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
					{title}
				</p>
				<p className="mt-1 truncate text-2xl font-bold">{value}</p>
				<p className="text-muted-foreground mt-0.5 text-xs">{subtitle}</p>
			</CardContent>
		</Card>
	)
}
