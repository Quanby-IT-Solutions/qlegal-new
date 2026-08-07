import type { Metadata } from "next"

import { VerifyCertificateContent } from "@/features/certificate-verification/components/verify-certificate-content"

export const metadata: Metadata = {
	title: "Verify Certificate",
}

export default function VerifySearchPage() {
	return (
		<div className="py-4 sm:py-6 lg:py-8">
			<VerifyCertificateContent initialId="" />
		</div>
	)
}
