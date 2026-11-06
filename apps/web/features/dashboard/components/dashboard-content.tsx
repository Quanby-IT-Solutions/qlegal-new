"use client"

import dynamic from "next/dynamic"
import { format } from "date-fns"

import type { MaintenanceWindow, UserProfile } from "@repo/contracts"

import { ErrorState } from "@/core/components/shared-states"
import { Card, CardContent } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	selectAppointmentList,
	useAppointmentsQuery,
} from "@/features/appointments/api/appointments.hooks"
import { isAdminRole } from "@/features/auth/lib/admin-role"
import {
	useAuthProfileMeQuery,
	useMaintenanceNoticesQuery,
} from "@/features/dashboard/api/dashboard.hooks"
import { ClientActivityBento } from "@/features/dashboard/components/client-dashboard-bento"
import { EnpCommissionCertificateNoticeDialog } from "@/features/enp-commission-certificate/components/enp-commission-certificate-notice-dialog"

const EnpDashboard = dynamic(
	() =>
		import("@/features/dashboard/components/enp-dashboard-content").then(
			module => module.EnpDashboard
		),
	{ loading: () => <DashboardSkeleton /> }
)

function maintenanceNoticeCopy(window: MaintenanceWindow): string {
	const starts = format(new Date(window.startsAt), "PPp")
	const ends = format(new Date(window.endsAt), "PPp")
	const duration =
		window.durationMinutes >= 60
			? `${Math.floor(window.durationMinutes / 60)}h ${window.durationMinutes % 60}m`
			: `${window.durationMinutes}m`
	return `${starts} to ${ends} (${duration})`
}

function MaintenanceNoticesBanner({ notices }: { notices: MaintenanceWindow[] }) {
	if (notices.length === 0) return null
	return (
		<Card className="border-border shadow-sm">
			<CardContent className="space-y-3 p-6">
				<div>
					<p className="text-base font-semibold">Upcoming Maintenance Windows</p>
					<p className="text-muted-foreground text-sm">
						Scheduled platform maintenance. Some features may be unavailable during these windows.
					</p>
				</div>
				{notices.map(notice => (
					<div key={notice.id} className="border-border rounded-md border p-3">
						<p className="text-sm font-semibold">{notice.title}</p>
						<p className="text-muted-foreground text-xs">{maintenanceNoticeCopy(notice)}</p>
						<p className="text-sm leading-relaxed">{notice.message}</p>
					</div>
				))}
			</CardContent>
		</Card>
	)
}

function ClientDashboard({ profile }: { profile: UserProfile }) {
	const apptQ = useAppointmentsQuery({ page: 1, limit: 100 })
	const maintenanceQ = useMaintenanceNoticesQuery()
	const appointmentList = selectAppointmentList(apptQ.data)
	const appointments = appointmentList?.items ?? []

	return (
		<div className="space-y-8">
			<MaintenanceNoticesBanner
				notices={(maintenanceQ.data as MaintenanceWindow[] | undefined) ?? []}
			/>

			<ClientActivityBento
				profile={profile}
				appointments={appointments}
				appointmentStatusCounts={appointmentList?.statusCounts}
				appointmentsLoading={apptQ.isPending}
			/>
		</div>
	)
}

function DashboardSkeleton() {
	const smallStats = Array.from({ length: 4 })
	const accountStats = Array.from({ length: 5 })
	const squareTiles = Array.from({ length: 3 })

	return (
		<div className="animate-in fade-in space-y-8 duration-500">
			<section className="space-y-3">
				<div className="text-muted-foreground flex items-center gap-2 text-sm font-semibold tracking-wide uppercase">
					<Skeleton className="size-4" />
					<Skeleton className="h-4 w-40" />
				</div>
				<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
					{smallStats.map((_, i) => (
						<Card key={i} className="border-border shadow-sm">
							<CardContent className="space-y-3 p-6">
								<div className="flex items-start justify-between gap-3">
									<Skeleton className="h-3 w-24" />
									<Skeleton className="size-9 rounded-lg" />
								</div>
								<Skeleton className="h-8 w-20" />
								<Skeleton className="h-4 w-3/4" />
							</CardContent>
						</Card>
					))}
				</div>
			</section>

			<section className="space-y-3">
				<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
					{accountStats.map((_, i) => (
						<Card key={i} className="border-border shadow-sm">
							<CardContent className="space-y-3 p-6">
								<div className="flex items-start justify-between gap-3">
									<Skeleton className="h-3 w-20" />
									<Skeleton className="size-9 rounded-lg" />
								</div>
								<Skeleton className="h-5 w-28" />
								<Skeleton className="h-4 w-4/5" />
							</CardContent>
						</Card>
					))}
				</div>
			</section>

			<section className="space-y-3">
				<div className="grid gap-4 xl:grid-cols-3">
					{squareTiles.map((_, i) => (
						<Card key={i} className="border-border flex min-h-[250px] flex-col shadow-sm">
							<CardContent className="flex min-h-0 flex-1 flex-col gap-4 p-6">
								<Skeleton className="h-3 w-36" />
								<Skeleton className="h-[150px] w-full rounded-xl" />
								<Skeleton className="h-8 w-full rounded-md" />
							</CardContent>
						</Card>
					))}
				</div>
			</section>
		</div>
	)
}

export function DashboardContent({ initialProfile }: { initialProfile: UserProfile | null }) {
	const q = useAuthProfileMeQuery(initialProfile)

	if (q.isPending) {
		return <DashboardSkeleton />
	}
	if (q.isError || !q.data) {
		return (
			<Card className="border-border shadow-sm">
				<CardContent className="py-16">
					<ErrorState
						message="Could not load your profile. Sign in and try again."
						onRetry={() => void q.refetch()}
					/>
				</CardContent>
			</Card>
		)
	}

	const profile = q.data as UserProfile

	if (isAdminRole(profile.role)) {
		if (typeof window !== "undefined") window.location.replace("/admin")
		return null
	}

	if (profile.role === "warehouse") {
		if (typeof window !== "undefined") window.location.replace("/warehouse")
		return null
	}

	if (profile.role === "accounting") {
		if (typeof window !== "undefined") window.location.replace("/accounting")
		return null
	}

	if (profile.role === "sales") {
		if (typeof window !== "undefined") window.location.replace("/sales")
		return null
	}

	return (
		<>
			{/* The notice is account-badge gated and must also reach ENP-role applicants. */}
			<EnpCommissionCertificateNoticeDialog profile={profile} />
			{profile.role === "enp" ? (
				<EnpDashboard profile={profile} />
			) : (
				<ClientDashboard profile={profile} />
			)}
		</>
	)
}
