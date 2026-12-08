import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"

import { brand } from "@/core/brand/brand"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { BookNotarizationGate } from "@/features/notary-directory/components/book-notarization-gate"

export const metadata: Metadata = {
	title: "Transactions",
	description: `Book electronic notarization or a lawyer consultation, track your sessions, and manage appointments on ${brand.name}.`,
	alternates: { canonical: "/transactions" },
	openGraph: {
		title: `Transactions | ${brand.name}`,
		description:
			"Upload documents for notarization, book a consultation with a lawyer, and track your sessions and appointments.",
		url: "/transactions",
	},
}

export default async function BookAppointmentsPage({
	searchParams,
}: {
	searchParams?: Promise<{ rmsHandoff?: string }>
} = {}) {
	const { rmsHandoff } = (await searchParams) ?? {}
	const initialBootstrap = await loadSessionBootstrap()
	if (rmsHandoff && /^qlh_[A-Za-z0-9_-]{43}$/.test(rmsHandoff)) {
		if (!initialBootstrap)
			throw new Error("Unable to load your NPH account. Retry to continue the document transfer.")
		const query = new URLSearchParams({ rmsHandoff }).toString()
		if (initialBootstrap.role === "secretary") redirect(`/secretary/requests/create?${query}`)
		if (initialBootstrap.role === "enp")
			return (
				<main className="space-y-4">
					<h1 className="text-2xl font-semibold">Who is this document for?</h1>
					<div className="flex flex-wrap gap-3">
						<Link
							className="bg-primary text-primary-foreground rounded-lg px-4 py-2"
							href={`/transactions/create?uploadFor=client&${query}`}
						>
							Upload for client
						</Link>
						<Link
							className="rounded-lg border px-4 py-2"
							href={`/transactions/create?purpose=notarization&${query}`}
						>
							Upload for yourself
						</Link>
					</div>
				</main>
			)
		redirect(`/transactions/create?rmsHandoff=${encodeURIComponent(rmsHandoff)}`)
	}
	return <BookNotarizationGate initialBootstrap={initialBootstrap} />
}
