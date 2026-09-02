import { Suspense } from "react"
import type { Metadata } from "next"

import { VerifyEnpCommissionContent } from "@/features/enp-commission-verification/components/verify-enp-commission-content"

export const metadata: Metadata = {
	title: "Verify Electronic Notary Public Commission Status",
	description:
		"Verify an Electronic Notary Public commission status in the Philippines from a notarial seal, certificate, or QR code.",
	alternates: { canonical: "/verify/enp-commission" },
}

export default function VerifyEnpCommissionPage() {
	return (
		<div className="py-4 sm:py-6 lg:py-8">
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<VerifyEnpCommissionContent />
			</Suspense>
		</div>
	)
}
