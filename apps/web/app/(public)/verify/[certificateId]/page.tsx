import type { Metadata } from "next"

import { VerifyCertificateContent } from "@/features/certificate-verification/components/verify-certificate-content"

export const metadata: Metadata = {
	title: "Verify Certificate",
	description:
		"Verify a Quanby Legal certificate or notarized document record using its certificate ID.",
	robots: { index: false, follow: false },
}

export default async function VerifyCertificatePage({
	params,
}: {
	params: Promise<{ certificateId: string }>
}) {
	const { certificateId } = await params

	return (
		<div className="py-4 sm:py-6 lg:py-8">
			<VerifyCertificateContent initialId={certificateId} />
		</div>
	)
}
