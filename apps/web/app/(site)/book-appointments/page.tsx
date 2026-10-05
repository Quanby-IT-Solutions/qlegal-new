import type { Metadata } from "next"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { BookNotarizationGate } from "@/features/notary-directory/components/book-notarization-gate"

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
	const initialBootstrap = await loadSessionBootstrap()
	return <BookNotarizationGate initialBootstrap={initialBootstrap} />
}
