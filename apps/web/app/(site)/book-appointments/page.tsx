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
	title: "Upload",
}

export default async function BookAppointmentsPage() {
	const initialProfile = await loadSessionBootstrap()
	const availability = resolveModuleAvailability(initialProfile, "notarizeModuleEnabled")
	const moduleEnabled = availability === "enabled"
	const availabilityUnknown = availability === "unknown"
	// Same condition under dev's name — a null bootstrap is exactly `unknown`.
	const bootstrapUnavailable = availabilityUnknown
	// dev's addition: an ENP uploading here is doing so as a principal, and the description
	// says which hat they are wearing.
	const isEnp = initialProfile?.role === "enp"

	return (
		<div className="space-y-6">
			<PageHeader
				title="Upload"
				description={
					moduleEnabled
						? isEnp
							? "Upload your own documents to be notarized by another notary or reviewed by a lawyer. Track your uploads, sessions, and appointments as a principal here — your notary work stays under Appointments."
							: "Upload documents for notarization, track sessions, and manage your appointments. Choose remote (REN), in-person (IEN), or hybrid review — your notary validates the document and either sends a quote for a video session or approves it for an IEN session."
						: bootstrapUnavailable
							? "We could not confirm notarization availability. Please try again."
							: "Notarization is temporarily paused on this platform."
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
				<Suspense fallback={<BookNotarizationSkeleton />}>
					<BookNotarizationContent />
				</Suspense>
			) : bootstrapUnavailable ? (
				<Card>
					<CardHeader>
						<CardTitle>Notarization status unavailable</CardTitle>
						<CardDescription>
							We could not load your session status. This can happen if the profile service is slow
							or temporarily unreachable.
						</CardDescription>
					</CardHeader>
					<CardContent className="flex flex-wrap gap-2">
						<a href="/book-appointments" className={buttonVariants({ variant: "default" })}>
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
							{availabilityUnknown ? "We could not load this page" : "Notarization paused"}
						</CardTitle>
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
