import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { BookNotarizationGate } from "@/features/notary-directory/components/book-notarization-gate"

export const metadata: Metadata = {
	title: "Transactions",
	description: `Book electronic notarization or a lawyer consultation, track your sessions, and manage appointments on ${brand.name}.`,
	alternates: { canonical: "/book-appointments" },
	openGraph: {
		title: `Transactions | ${brand.name}`,
		description:
			"Upload documents for notarization, book a consultation with a lawyer, and track your sessions and appointments.",
		url: "/book-appointments",
	},
}

export default async function BookAppointmentsPage() {
	const initialBootstrap = await loadSessionBootstrap()
	return <BookNotarizationGate initialBootstrap={initialBootstrap} />
}
