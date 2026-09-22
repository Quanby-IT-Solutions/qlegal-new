"use client"

import type { Route } from "next"
import Link from "next/link"
import { useQuery } from "@tanstack/react-query"

import type { AdminDashboardStats, AdminDoconchainParentOrg } from "@repo/contracts"

import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	useAdminDashboardQuery,
	useAdminDoconchainParentOrgQuery,
} from "@/features/admin/api/admin.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { SubOrgTokenBalanceBanner } from "@/features/sub-org-tokens/components/sub-org-token-balance-banner"
import { env } from "@/env"

type HealthTone = "healthy" | "degraded" | "down" | "unknown"

function healthLabel(tone: HealthTone): string {
	switch (tone) {
		case "healthy":
			return "Healthy"
		case "degraded":
			return "Degraded"
		case "down":
			return "Down"
		default:
			return "Unknown"
	}
}

function healthClass(tone: HealthTone): string {
	switch (tone) {
		case "healthy":
			return "font-medium text-emerald-600"
		case "degraded":
			return "font-medium text-yellow-600"
		case "down":
			return "font-medium text-destructive"
		default:
			return "text-muted-foreground font-medium"
	}
}

function useBackendHealthQuery() {
	return useQuery({
		queryKey: ["health", "ready"],
		queryFn: async (): Promise<{ api: HealthTone; database: HealthTone }> => {
			const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
			try {
				const res = await fetch(`${base}/v1/health/ready`, { credentials: "include" })
				if (!res.ok) {
					return { api: "degraded", database: "unknown" }
				}
				const body = (await res.json()) as {
					status?: string
					checks?: { database?: { status?: string } }
				}
				const dbUp = body.checks?.database?.status === "up"
				return {
					api: body.status === "ok" ? "healthy" : "degraded",
					database: dbUp ? "healthy" : "down",
				}
			} catch {
				return { api: "down", database: "unknown" }
			}
		},
		staleTime: 15 * 1000,
		retry: 1,
	})
}

const platformQuickActions: { label: string; href: Route }[] = [
	{ label: "View KYC cases awaiting review", href: "/admin/identity-audit" },
	{ label: "Request ENB inspect or copy access", href: "/admin/enb-access" },
	{ label: "Review certified true copy requests", href: "/admin/ctc-requests" },
	{ label: "Retry failed SC sync entries", href: "/admin/sc-sync-monitor" },
	{ label: "Approve pending payments", href: "/admin/payments" },
	{ label: "Review suspended user accounts", href: "/admin/users" },
]

const subOrgQuickActions: { label: string; href: Route }[] = [
	{ label: "Stock Qredits and grant them to ENPs", href: "/admin/tokens" },
	{ label: "Review users in your organization", href: "/admin/users" },
	{ label: "View payments for your organization", href: "/admin/payments" },
]

export function AdminOverviewContent() {
	const profileQ = useAuthProfileMeQuery()
	const isSubOrgAdmin = profileQ.data?.role === "sub_org_admin"
	const dashboardQ = useAdminDashboardQuery()
	const healthQ = useBackendHealthQuery()
	const vaultQ = useAdminDoconchainParentOrgQuery()

	const stats = dashboardQ.data as AdminDashboardStats | undefined
	const vault = vaultQ.data as AdminDoconchainParentOrg | undefined

	const scSyncTone: HealthTone = dashboardQ.isError
		? "unknown"
		: (stats?.failedSyncs ?? 0) > 0
			? "degraded"
			: "healthy"

	const vaultTone: HealthTone = vaultQ.isLoading
		? "unknown"
		: vaultQ.isError || vault?.error
			? "degraded"
			: vault?.organization
				? "healthy"
				: "degraded"

	const backendTone: HealthTone = healthQ.data?.api ?? (healthQ.isLoading ? "unknown" : "down")
	const databaseTone: HealthTone =
		healthQ.data?.database ?? (healthQ.isLoading ? "unknown" : "unknown")
	const quickActions = isSubOrgAdmin ? subOrgQuickActions : platformQuickActions

	return (
		<div className="space-y-6">
			{isSubOrgAdmin ? <SubOrgTokenBalanceBanner /> : null}

			<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
				{dashboardQ.isLoading ? (
					<>
						<KpiSkeleton />
						<KpiSkeleton />
						<KpiSkeleton />
						<KpiSkeleton />
					</>
				) : dashboardQ.isError ? (
					<Card className="sm:col-span-2 lg:col-span-4">
						<CardContent className="text-destructive pt-6 text-sm">
							Could not load dashboard metrics. Refresh and try again.
						</CardContent>
					</Card>
				) : (
					<>
						<KpiCard
							title="Total Users"
							value={stats?.totalUsers ?? 0}
							subtitle={`${stats?.activeUsers ?? 0} active`}
						/>
						<KpiCard
							title="Revenue (PHP)"
							value={(stats?.revenuePaid ?? 0).toLocaleString()}
							subtitle={`${(stats?.revenuePending ?? 0).toLocaleString()} pending`}
						/>
						<KpiCard
							title="Failed Syncs"
							value={stats?.failedSyncs ?? 0}
							subtitle="Requires attention"
						/>
						<KpiCard
							title="Pending Verifications"
							value={stats?.pendingVerifications ?? 0}
							subtitle="Needs KYC review"
						/>
					</>
				)}
			</div>

			<div className="grid gap-6 lg:grid-cols-2">
				<Card>
					<CardHeader>
						<CardTitle>Quick Actions</CardTitle>
					</CardHeader>
					<CardContent className="text-muted-foreground text-sm">
						<ul className="list-inside list-disc space-y-1">
							{quickActions.map(action => (
								<li key={action.href}>
									<Link
										href={action.href}
										className="text-foreground hover:text-primary underline-offset-4 hover:underline"
									>
										{action.label}
									</Link>
								</li>
							))}
						</ul>
					</CardContent>
				</Card>
				<Card>
					<CardHeader>
						<CardTitle>System Health</CardTitle>
					</CardHeader>
					<CardContent className="text-muted-foreground text-sm">
						<ul className="space-y-2">
							<li className="flex items-center justify-between">
								<span>Backend API</span>
								<span className={healthClass(backendTone)}>{healthLabel(backendTone)}</span>
							</li>
							<li className="flex items-center justify-between">
								<span>SC Sync Service</span>
								<span className={healthClass(scSyncTone)}>{healthLabel(scSyncTone)}</span>
							</li>
							<li className="flex items-center justify-between">
								<span>Document Vault</span>
								<span className={healthClass(vaultTone)}>{healthLabel(vaultTone)}</span>
							</li>
							<li className="flex items-center justify-between">
								<span>Database</span>
								<span className={healthClass(databaseTone)}>{healthLabel(databaseTone)}</span>
							</li>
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
				<p className="mt-1 text-2xl font-bold">{value}</p>
				<p className="text-muted-foreground mt-0.5 text-xs">{subtitle}</p>
			</CardContent>
		</Card>
	)
}

function KpiSkeleton() {
	return (
		<Card>
			<CardContent className="space-y-2 pt-6">
				<Skeleton className="h-3 w-24" />
				<Skeleton className="h-8 w-16" />
				<Skeleton className="h-3 w-20" />
			</CardContent>
		</Card>
	)
}
