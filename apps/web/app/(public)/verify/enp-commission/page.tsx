import { Suspense } from "react"
import type { Metadata } from "next"

import { VerifyEnpCommissionContent } from "@/features/enp-commission-verification/components/verify-enp-commission-content"

export const metadata: Metadata = {
	title: "ENP Commission Status",
	description:
		"Verify an Electronic Notary Public commission status from a notarial seal or certificate QR code.",
}

export default function VerifyEnpCommissionPage() {
	return (
		<div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-12">
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<VerifyEnpCommissionContent />
			</Suspense>
		</div>
	)
}
