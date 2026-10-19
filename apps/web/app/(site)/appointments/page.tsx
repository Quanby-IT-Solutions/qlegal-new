import { Suspense } from "react"
import type { Metadata } from "next"

// import type { Route } from "next"
// import Link from "next/link"

import { PageHeader } from "@/core/components/page-header"
// import { buttonVariants } from "@/core/components/ui/button"
// import {
// 	Card,
// 	CardContent,
// 	CardDescription,
// 	CardHeader,
// 	CardTitle,
// } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { AppointmentsUploadsRedirect } from "@/features/appointments/components/appointments-uploads-redirect"
import { NotarizationHubContent } from "@/features/appointments/components/notarization-hub-content"

// import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Appointments",
}

export default async function AppointmentsPage() {
	// Temporarily disabled: paused gate when appointmentsModuleEnabled is false
	// (also falsely triggers when loadSessionBootstrap() returns null).
	// const initialProfile = await loadSessionBootstrap()
	// const moduleEnabled = initialProfile?.appointmentsModuleEnabled === true

	return (
		<div className="w-full space-y-4">
			<PageHeader
				title="Appointments"
				titleClassName="text-3xl font-bold"
				description="Manage your notarization and consultation schedule in one place. View upcoming sessions, track appointments, and manage requests with ease."
				// description={
				// 	moduleEnabled
				// 		? "Manage your notarization and consultation schedule in one place. View upcoming sessions, track appointments, and manage requests with ease."
				// 		: "Appointments are temporarily paused on this platform."
				// }
				// actions={
				// 	moduleEnabled ? undefined : (
				// 		<Link
				// 			href={"/dashboard" as Route}
				// 			className={buttonVariants({ variant: "outline", size: "sm" })}
				// 		>
				// 			Back to dashboard
				// 		</Link>
				// 	)
				// }
			/>
			{/* {moduleEnabled ? ( */}
			<Suspense fallback={<AppointmentsPageSkeleton />}>
				<AppointmentsUploadsRedirect />
				<NotarizationHubContent />
			</Suspense>
			{/* ) : (
				<Card>
					<CardHeader>
						<CardTitle>Appointments paused</CardTitle>
						<CardDescription>
							Appointments will resume once Electronic Notaries Public (ENPs) are accredited by the
							Supreme Court. You can continue using other features in the meantime.
						</CardDescription>
					</CardHeader>
					<CardContent>
						<Link href={"/dashboard" as Route} className={buttonVariants({ variant: "default" })}>
							Return to dashboard
						</Link>
					</CardContent>
				</Card>
			)} */}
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
