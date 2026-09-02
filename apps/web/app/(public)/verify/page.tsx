import type { Metadata } from "next"

import { VerifyCertificateContent } from "@/features/certificate-verification/components/verify-certificate-content"

export const metadata: Metadata = {
	title: "Verify Quanby Legal Certificates and Notarized Documents",
	description:
		"Verify Quanby Legal certificates, notarized document records, and electronic notarization details using a certificate ID or QR code.",
	alternates: { canonical: "/verify" },
}

export default function VerifySearchPage() {
	return (
		<div className="py-4 sm:py-6 lg:py-8">
			<VerifyCertificateContent initialId="" />
		</div>
	)
}
