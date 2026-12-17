import type { Metadata } from "next"

import { InhouseKycPhone } from "@/features/kyc/components/inhouse-kyc-phone"

export const metadata: Metadata = {
	title: "Verify your identity",
	robots: { index: false, follow: false },
	referrer: "no-referrer",
}

export default async function KycPhonePage({ params }: { params: Promise<{ token: string }> }) {
	const { token } = await params
	return <InhouseKycPhone token={token} />
}
