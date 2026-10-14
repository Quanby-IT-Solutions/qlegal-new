import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { VerifyCertificateContent } from "@/features/certificate-verification/components/verify-certificate-content"

export const metadata: Metadata = {
	title: "Verify Certificate",
	description: `Verify ${brand.shortName} certificates and notarized document records using a certificate ID or QR code.`,
	alternates: { canonical: "/verify" },
}

export default function VerifySearchPage() {
	return (
		<div className="py-4 sm:py-6 lg:py-8">
			<VerifyCertificateContent initialId="" />
		</div>
	)
}
