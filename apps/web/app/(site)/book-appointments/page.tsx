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
import { BookNotarizationContent } from "@/features/notary-directory/components/book-notarization-content"
import { BookNotarizationSkeleton } from "@/features/notary-directory/components/book-notarization-skeleton"

export const metadata: Metadata = {
	title: "Book Electronic Notarization",
	description:
		"Book online (REN) or in-person (IEN) electronic notarization with a Supreme Court–accredited Electronic Notary Public on NotarioPH by QLegal.",
	alternates: { canonical: "/book-appointments" },
	openGraph: {
		title: "Book Electronic Notarization | NotarioPH by QLegal",
		description:
			"Start remote or in-person e-notarization. Upload documents, choose an ENP session type, and track your appointment.",
		url: "/book-appointments",
	},
}

export default async function BookAppointmentsPage() {
	const initialProfile = await loadSessionBootstrap()
	const bootstrapUnavailable = initialProfile === null
	const moduleEnabled = initialProfile?.notarizeModuleEnabled === true

	return (
		<div className="space-y-6">
			<PageHeader
				title="Notarize"
				description={
					moduleEnabled
						? "Upload documents for notarization, track sessions, and manage your appointments. Choose remote (REN), in-person (IEN), or hybrid review — your notary validates the document and either sends a quote for a video session or approves it for an IEN session."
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
						<CardTitle>Notarization paused</CardTitle>
						<CardDescription>
							Notarization will resume once Electronic Notaries Public (ENPs) are accredited by the
							Supreme Court. You can continue using other features in the meantime.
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
