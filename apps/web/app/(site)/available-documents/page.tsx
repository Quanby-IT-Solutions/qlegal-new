import { Suspense } from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { Skeleton } from "@/core/components/ui/skeleton"
import { AvailableDocumentsContent } from "@/features/available-documents/components/available-documents-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Available Documents",
}

export default async function AvailableDocumentsPage() {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "enp") {
		redirect("/dashboard")
	}

	return (
		<div className="dark:text-foreground w-full space-y-4 text-[#0b2a68]">
			<PageHeader
				title="Available Documents"
				titleClassName="text-3xl font-bold"
				description="Client uploads in the open pool, grouped by document type. Multi-file uploads appear as one item — approve to claim the upload and send a quote. Unclaimed uploads leave this list after 24 hours."
			/>
			<Suspense fallback={<AvailableDocumentsSkeleton />}>
				<AvailableDocumentsContent />
			</Suspense>
		</div>
	)
}

function AvailableDocumentsSkeleton() {
	return (
		<div className="space-y-3" aria-busy="true">
			<span className="sr-only">Loading available documents…</span>
			<Skeleton className="h-9 w-full max-w-xl" />
			<Skeleton className="h-24 w-full" />
		</div>
	)
}
