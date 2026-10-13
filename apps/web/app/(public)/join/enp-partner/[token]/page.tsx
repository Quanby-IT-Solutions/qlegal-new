import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { EnpPartnerJoinContent } from "@/features/onboarding-partners/components/enp-partner-join-content"

export const metadata: Metadata = {
	title: "Join as ENP partner",
	description: `Start ENP onboarding on ${brand.shortName} with your partner group pre-assigned.`,
	robots: { index: false, follow: false },
}

export default async function EnpPartnerJoinPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params
	return <EnpPartnerJoinContent token={token} />
}
