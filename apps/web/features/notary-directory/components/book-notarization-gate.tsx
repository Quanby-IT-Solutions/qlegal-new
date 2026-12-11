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
import { useIsMobile } from "@/core/hooks/use-mobile"
import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import { BookNotarizationContent } from "@/features/notary-directory/components/book-notarization-content"
import { BookNotarizationSkeleton } from "@/features/notary-directory/components/book-notarization-skeleton"
import { ModuleMaintenancePage } from "@/features/platform-modules/components/module-maintenance-page"

const ENABLED_DESCRIPTION =
	"View and manage your notarizations, consultations, and documents — all in one place."

const ENP_ENABLED_DESCRIPTION =
	"View and manage your notarization and consultation transactions — the ones you notarize and the ones you booked with another notary. Filter by date, search by client or document, and see the status of each."

/** Phones (< 768px): the same intro in one line, so the list starts on the first screen. */
const ENP_MOBILE_DESCRIPTION = "Transactions you notarize and ones you booked."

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
	const isMobile = useIsMobile()

	if (bootstrap?.notarizeModuleEnabled === true) {
		const isEnp = bootstrap.role === "enp"
		return (
			<div className={isEnp ? "flex flex-col gap-4" : "space-y-6"}>
				<Suspense fallback={<BookNotarizationSkeleton />}>
					<BookNotarizationContent
						header={
							isEnp
								? {
										title: "Transactions",
										description: isMobile ? ENP_MOBILE_DESCRIPTION : ENP_ENABLED_DESCRIPTION,
									}
								: null
						}
					/>
				</Suspense>
			</div>
		)
	}

	if (bootstrap) {
		return (
			<ModuleMaintenancePage
				moduleName="notarization"
				description="We’re currently performing scheduled maintenance to make your experience even better."
			/>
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
