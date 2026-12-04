"use client"

import type { Route } from "next"
import Link from "next/link"
import {
	Alert02FreeIcons,
	ArrowRight01FreeIcons,
	Coins01FreeIcons,
	CreditCardFreeIcons,
	DocumentValidationFreeIcons,
	File01FreeIcons,
	IdVerifiedFreeIcons,
	Money03FreeIcons,
	RefreshFreeIcons,
	UserBlock01FreeIcons,
	UserGroupFreeIcons,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import { useQuery } from "@tanstack/react-query"

import type { AdminDashboardStats, AdminDoconchainParentOrg } from "@repo/contracts"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import {
	useAdminDashboardQuery,
	useAdminDoconchainParentOrgQuery,
} from "@/features/admin/api/admin.hooks"
import { AdminOverviewInsightsSection } from "@/features/admin/components/admin-overview-insights"
import {
	compactPhp,
	ErrorPanel,
	formatPhp,
	MetricCard,
	MetricCardSkeleton,
	SectionHeading,
} from "@/features/admin/components/admin-overview-ui"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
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

const HEALTH_PILL: Record<HealthTone, { pill: string; dot: string }> = {
	healthy: {
		pill: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
		dot: "bg-emerald-500",
	},
	degraded: {
		pill: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
		dot: "bg-amber-500",
	},
	down: { pill: "bg-red-500/10 text-red-700 dark:text-red-400", dot: "bg-red-500" },
	unknown: { pill: "bg-muted text-muted-foreground", dot: "bg-muted-foreground/50" },
}

function HealthPill({ tone }: { tone: HealthTone }) {
	const style = HEALTH_PILL[tone]
	return (
		<span
			className={cn(
				"inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
				style.pill
			)}
		>
			<span className="relative flex size-2">
				{tone === "healthy" ? (
					<span
						className={cn(
							"absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:hidden",
							style.dot
						)}
					/>
				) : null}
				<span className={cn("relative inline-flex size-2 rounded-full", style.dot)} />
			</span>
			{healthLabel(tone)}
		</span>
	)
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

type QuickAction = { label: string; href: Route; icon: IconSvgElement }

export const platformQuickActions: QuickAction[] = [
	{
		label: "View KYC cases awaiting review",
		href: "/admin/identity-audit",
		icon: IdVerifiedFreeIcons,
	},
	{ label: "Request ENB inspect or copy access", href: "/admin/enb-access", icon: File01FreeIcons },
	{
		label: "Review certified true copy requests",
		href: "/admin/ctc-requests",
		icon: DocumentValidationFreeIcons,
	},
	{ label: "Retry failed SC sync entries", href: "/admin/sc-sync-monitor", icon: RefreshFreeIcons },
	{ label: "Approve pending payments", href: "/admin/payments", icon: CreditCardFreeIcons },
	{ label: "Review suspended user accounts", href: "/admin/users", icon: UserBlock01FreeIcons },
]

export const subOrgQuickActions: QuickAction[] = [
	{ label: "Stock Qredits and grant them to ENPs", href: "/admin/tokens", icon: Coins01FreeIcons },
	{
		label: "View payments for your organization",
		href: "/admin/payments",
		icon: CreditCardFreeIcons,
	},
]

export function AdminOverviewContent() {
	const profileQ = useAuthProfileMeQuery()
	const isSubOrgAdmin = profileQ.data?.role === "sub_org_admin"
	const dashboardQ = useAdminDashboardQuery()
	const healthQ = useBackendHealthQuery()
	const vaultQ = useAdminDoconchainParentOrgQuery()

	const stats = dashboardQ.data as AdminDashboardStats | undefined
	const vault = vaultQ.data as AdminDoconchainParentOrg | undefined

	const scSyncTone: HealthTone = dashboardQ.isLoading
		? "unknown"
		: dashboardQ.isError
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
	const databaseTone: HealthTone = healthQ.data?.database ?? "unknown"
	const quickActions = isSubOrgAdmin ? subOrgQuickActions : platformQuickActions
	const healthRows: { label: string; tone: HealthTone }[] = [
		{ label: "Backend API", tone: backendTone },
		{ label: "SC Sync Service", tone: scSyncTone },
		{ label: "Document Vault", tone: vaultTone },
		{ label: "Database", tone: databaseTone },
	]

	return (
		<div className="space-y-8">
			<section className="space-y-3">
				<SectionHeading title="At a glance" description="Platform totals right now" />
				{dashboardQ.isError ? (
					<ErrorPanel
						message="We couldn't load dashboard metrics."
						onRetry={() => void dashboardQ.refetch()}
						retrying={dashboardQ.isFetching}
					/>
				) : (
					<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
						{dashboardQ.isLoading ? (
							<>
								<MetricCardSkeleton />
								<MetricCardSkeleton />
								<MetricCardSkeleton />
								<MetricCardSkeleton />
							</>
						) : (
							<>
								<MetricCard
									title="Total Users"
									icon={UserGroupFreeIcons}
									value={(stats?.totalUsers ?? 0).toLocaleString()}
									subtitle={`${(stats?.activeUsers ?? 0).toLocaleString()} active`}
								/>
								<MetricCard
									title="Revenue (PHP)"
									icon={Money03FreeIcons}
									tone="success"
									value={formatPhp(stats?.revenuePaid ?? 0)}
									subtitle={`${compactPhp(stats?.revenuePending ?? 0)} pending`}
								/>
								<MetricCard
									title="Failed Syncs"
									icon={RefreshFreeIcons}
									tone={(stats?.failedSyncs ?? 0) > 0 ? "danger" : "success"}
									value={(stats?.failedSyncs ?? 0).toLocaleString()}
									subtitle={(stats?.failedSyncs ?? 0) > 0 ? "Requires attention" : "All synced"}
								/>
								<MetricCard
									title="Pending Verifications"
									icon={Alert02FreeIcons}
									tone={(stats?.pendingVerifications ?? 0) > 0 ? "warning" : "success"}
									value={(stats?.pendingVerifications ?? 0).toLocaleString()}
									subtitle="Needs KYC review"
								/>
							</>
						)}
					</div>
				)}
			</section>

			{profileQ.data && !isSubOrgAdmin ? <AdminOverviewInsightsSection /> : null}

			<section className="space-y-3">
				<SectionHeading title="Operations" />
				<div className="grid gap-4 lg:grid-cols-3">
					<Card className="lg:col-span-2">
						<CardHeader>
							<CardTitle className="font-semibold">Quick Actions</CardTitle>
							<CardDescription className="text-xs">
								Jump straight to common admin tasks
							</CardDescription>
						</CardHeader>
						<CardContent>
							<ul className="grid gap-2 sm:grid-cols-2">
								{quickActions.map(action => (
									<li key={action.href}>
										<Link
											href={action.href}
											className="group/qa border-border/60 hover:border-primary/40 hover:bg-primary/5 focus-visible:ring-ring/50 flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors outline-none focus-visible:ring-3"
										>
											<span className="bg-primary/10 text-primary flex size-8 shrink-0 items-center justify-center rounded-md">
												<HugeiconsIcon icon={action.icon} className="size-4" strokeWidth={2} />
											</span>
											<span className="text-foreground min-w-0 flex-1 font-medium">
												{action.label}
											</span>
											<HugeiconsIcon
												icon={ArrowRight01FreeIcons}
												className="text-muted-foreground group-hover/qa:text-primary size-4 shrink-0 transition-transform group-hover/qa:translate-x-0.5"
												strokeWidth={2}
											/>
										</Link>
									</li>
								))}
							</ul>
						</CardContent>
					</Card>
					<Card>
						<CardHeader>
							<CardTitle className="font-semibold">System Health</CardTitle>
							<CardDescription className="text-xs">Live status of core services</CardDescription>
						</CardHeader>
						<CardContent>
							<ul className="divide-border/60 divide-y">
								{healthRows.map(row => (
									<li
										key={row.label}
										className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
									>
										<span className="text-sm font-medium">{row.label}</span>
										<HealthPill tone={row.tone} />
									</li>
								))}
							</ul>
						</CardContent>
					</Card>
				</div>
			</section>
		</div>
	)
}
