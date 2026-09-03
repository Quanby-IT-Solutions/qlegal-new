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
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { resolveModuleAvailability } from "@/features/dashboard/server/module-availability"
import { BookNotarizationContent } from "@/features/notary-directory/components/book-notarization-content"
import { BookNotarizationSkeleton } from "@/features/notary-directory/components/book-notarization-skeleton"

export const metadata: Metadata = {
	title: "Book Appointment",
}

export default async function BookAppointmentsPage() {
	const initialProfile = await loadSessionBootstrap()
	const availability = resolveModuleAvailability(initialProfile, "notarizeModuleEnabled")
	const moduleEnabled = availability === "enabled"
	const availabilityUnknown = availability === "unknown"

	return (
		<div className="space-y-6">
			<PageHeader
				title="Book Appointment"
				description={
					moduleEnabled
						? "Upload documents for notarization, track sessions, and manage your appointments. Choose remote (REN), in-person (IEN), or hybrid review — your notary validates the document and either sends a quote for a video session or approves it for QuickSign."
						: "Notarization is temporarily paused on this platform."
				}
				actions={
					moduleEnabled ? undefined : (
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
				<Suspense fallback={<BookNotarizationSkeleton />}>
					<BookNotarizationContent />
				</Suspense>
			) : (
				<Card>
					<CardHeader>
						<CardTitle>{availabilityUnknown ? "We could not load this page" : "Notarization paused"}</CardTitle>
						<CardDescription>
							{availabilityUnknown
								? "We could not reach your account just now, so we cannot tell whether this is available. This is usually temporary — please try again."
								: "Notarization will resume once Electronic Notaries Public (ENPs) are accredited by the Supreme Court. You can continue using other features in the meantime."}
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
