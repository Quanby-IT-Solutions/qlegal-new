import type { Metadata } from "next"

import { QsignDocumentVerifyContent } from "@/features/document-verification/qsign/components/qsign-document-verify-content"

export const metadata: Metadata = {
	title: "Verify Sealed Document",
	description: "Verify a document notarized and sealed on this platform.",
	robots: { index: false, follow: false },
	referrer: "no-referrer",
}

export default async function VerifySealedDocumentPage({
	params,
	searchParams,
}: {
	params: Promise<{ code: string }>
	searchParams: Promise<{ via?: string | string[] }>
}) {
	const [{ code }, query] = await Promise.all([params, searchParams])
	const via = Array.isArray(query.via) ? query.via[0] : query.via

	return (
		<div className="py-4 sm:py-6 lg:py-8">
			<QsignDocumentVerifyContent
				code={decodeURIComponent(code)}
				channel={via === "enb" ? "enb" : "verify_page"}
				scanChannel={
					via === "enb"
						? "enb"
						: via === "entry"
							? "manual_entry"
							: via === "upload"
								? "upload"
								: "qr_link"
				}
			/>
		</div>
	)
}
