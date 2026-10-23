import { Suspense } from "react"
import type { Metadata } from "next"

import { EnotarizationPhNotice } from "@/core/components/enotarization-ph-notice"
import { PageHeader } from "@/core/components/page-header"
import { Skeleton } from "@/core/components/ui/skeleton"
import { AppointmentsUploadsRedirect } from "@/features/appointments/components/appointments-uploads-redirect"
import { NotarizationHubContent } from "@/features/appointments/components/notarization-hub-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { ModuleMaintenancePage } from "@/features/platform-modules/components/module-maintenance-page"

export const metadata: Metadata = {
	title: "Appointments",
}

export default async function AppointmentsPage() {
	const initialBootstrap = await loadSessionBootstrap()
	if (initialBootstrap?.appointmentsModuleEnabled === false) {
		return (
			<ModuleMaintenancePage
				moduleName="appointments"
				description="We’re currently performing scheduled maintenance to make your experience even better."
			/>
		)
	}

	return (
		<div className="w-full space-y-4">
			<EnotarizationPhNotice />
			<PageHeader
				title="Appointments"
				titleClassName="text-3xl font-bold"
				description="Manage your notarization and consultation schedule in one place. View upcoming sessions, track appointments, and manage requests with ease."
			/>
			<Suspense fallback={<AppointmentsPageSkeleton />}>
				<AppointmentsUploadsRedirect />
				<NotarizationHubContent />
			</Suspense>
		</div>
	)
}

function AppointmentsPageSkeleton() {
	return (
		<div className="w-full space-y-6" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading appointments…</span>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex w-full max-w-md gap-1 rounded-lg border p-1 sm:w-auto">
					<Skeleton className="h-8 w-28 rounded-md" />
					<Skeleton className="h-8 w-36 rounded-md" />
				</div>
				<Skeleton className="h-9 w-32 rounded-md" />
			</div>
		</div>
	)
}
