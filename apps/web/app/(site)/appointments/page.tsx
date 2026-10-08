import { Suspense } from "react"
import type { Metadata, Route } from "next"
import Link from "next/link"

import { PageHeader } from "@/core/components/page-header"
import { buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { AppointmentsUploadsRedirect } from "@/features/appointments/components/appointments-uploads-redirect"
import { NotarizationHubContent } from "@/features/appointments/components/notarization-hub-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { resolveModuleAvailability } from "@/features/dashboard/server/module-availability"

export const metadata: Metadata = {
	title: "Appointments",
}

export default async function AppointmentsPage() {
	const initialProfile = await loadSessionBootstrap()
	const availability = resolveModuleAvailability(initialProfile, "appointmentsModuleEnabled")
	const moduleEnabled = availability === "enabled"
	const availabilityUnknown = availability === "unknown"
	const bootstrapUnavailable = availabilityUnknown

	return (
		<div className="w-full space-y-4">
			<PageHeader
				title="Appointments"
				description={
					moduleEnabled
						? "Track notarization sessions, manage scheduled appointments, and review document upload requests."
						: availabilityUnknown
							? "We could not load your account just now."
							: "Appointments are temporarily paused on this platform."
				}
				actions={
					moduleEnabled || bootstrapUnavailable ? undefined : (
						<Link
							href={"/dashboard" as Route}
							className={buttonVariants({ variant: "outline", size: "sm" })}
						>
							Back to dashboard
						</Link>
					)
				}
			/>
			{moduleEnabled ? (
				<Suspense fallback={<AppointmentsPageSkeleton />}>
					<AppointmentsUploadsRedirect />
					<NotarizationHubContent />
				</Suspense>
			) : bootstrapUnavailable ? (
				<Card>
					<CardHeader>
						<CardTitle>Appointments status unavailable</CardTitle>
						<CardDescription>
							We could not load your session status. This can happen if the profile service is slow
							or temporarily unreachable.
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-wrap gap-2">
						<a href="/appointments" className={buttonVariants({ variant: "default" })}>
							Try again
						</a>
						<Link href={"/dashboard" as Route} className={buttonVariants({ variant: "outline" })}>
							Return to dashboard
						</Link>
					</CardContent>
				</Card>
			) : (
				<Card>
					<CardHeader>
						<CardTitle>
							{availabilityUnknown ? "We could not load this page" : "Appointments paused"}
						</CardTitle>
						<CardDescription>
							{availabilityUnknown
								? "We could not reach your account just now, so we cannot tell whether this is available. This is usually temporary — please try again."
								: "Appointments will resume once Electronic Notaries Public (ENPs) are accredited by the Supreme Court. You can continue using other features in the meantime."}
						</CardDescription>
					</CardHeader>
					<CardContent>
						<Link href={"/dashboard" as Route} className={buttonVariants({ variant: "default" })}>
							Return to dashboard
						</Link>
					</CardContent>
				</Card>
			)}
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
