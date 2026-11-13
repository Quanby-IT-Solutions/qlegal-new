import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { BookNotarizationGate } from "@/features/notary-directory/components/book-notarization-gate"
import { RmsUploadHandoff } from "@/features/partner-connect/components/rms-upload-handoff"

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
	return (
		<>
			<BookNotarizationGate initialBootstrap={initialBootstrap} />
			{rmsHandoff && /^qlh_[A-Za-z0-9_-]{43}$/.test(rmsHandoff) ? (
				<RmsUploadHandoff token={rmsHandoff} />
			) : null}
		</>
	)
}
