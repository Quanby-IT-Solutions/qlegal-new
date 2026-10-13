"use client"

import { Suspense } from "react"
import type { Route } from "next"
import Link from "next/link"

import type { SessionBootstrap } from "@repo/contracts"

import { PageHeader } from "@/core/components/page-header"
import { Button, buttonVariants } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import { BookNotarizationContent } from "@/features/notary-directory/components/book-notarization-content"
import { BookNotarizationSkeleton } from "@/features/notary-directory/components/book-notarization-skeleton"

const ENABLED_DESCRIPTION =
	"Upload documents for notarization, track sessions, and manage your appointments. Choose remote (REN), in-person (IEN), or hybrid review — your notary validates the document and either sends a quote for a video session or approves it for an IEN session."

const ENP_ENABLED_DESCRIPTION =
	"Upload your own documents to be notarized by another notary or reviewed by a lawyer. Track your uploads, sessions, and appointments as a principal here — your notary work stays under Appointments."

/**
 * The server bootstrap read is time-boxed and returns `null` when Nest is slow;
 * that must fall back to a client fetch, never to "paused" or a dead-end error.
 */
export function BookNotarizationGate({
	initialBootstrap,
}: {
	initialBootstrap: SessionBootstrap | null
}) {
	const bootstrapQuery = useSessionBootstrapQuery(initialBootstrap)
	const bootstrap = bootstrapQuery.data

	if (bootstrap?.notarizeModuleEnabled === true) {
		return (
			<div className="space-y-6">
				<PageHeader
					title="Transactions"
					description={bootstrap.role === "enp" ? ENP_ENABLED_DESCRIPTION : ENABLED_DESCRIPTION}
				/>
				<Suspense fallback={<BookNotarizationSkeleton />}>
					<BookNotarizationContent />
				</Suspense>
			</div>
		)
	}

	if (bootstrap) {
		return (
			<div className="space-y-6">
				<PageHeader
					title="Transactions"
					description="Notarization is temporarily paused on this platform."
					actions={
						<Link
							href={"/dashboard" as Route}
							className={buttonVariants({ variant: "outline", size: "sm" })}
						>
							Back to dashboard
						</Link>
					}
				/>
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
			</div>
		)
	}

	if (!bootstrapQuery.isError) {
		return (
			<div className="space-y-6">
				<PageHeader title="Transactions" description={ENABLED_DESCRIPTION} />
				<BookNotarizationSkeleton />
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Transactions"
				description="We could not confirm notarization availability. Please try again."
			/>
			<Card>
				<CardHeader>
					<CardTitle>Notarization status unavailable</CardTitle>
					<CardDescription>
						We could not load your session status. This can happen if the profile service is slow or
						temporarily unreachable.
					</CardDescription>
				</CardHeader>
				<CardContent className="flex flex-wrap gap-2">
					<Button
						type="button"
						disabled={bootstrapQuery.isFetching}
						onClick={() => void bootstrapQuery.refetch()}
					>
						{bootstrapQuery.isFetching ? "Retrying…" : "Try again"}
					</Button>
					<Link href={"/dashboard" as Route} className={buttonVariants({ variant: "outline" })}>
						Return to dashboard
					</Link>
				</CardContent>
			</Card>
		</div>
	)
}
