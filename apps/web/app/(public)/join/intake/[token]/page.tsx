import type { Metadata } from "next"

import { IntakeJoinContent } from "@/features/enterprise-intake/components/intake-join-content"

export const metadata: Metadata = {
	title: "Enterprise intake",
	description: "Complete your enterprise intake form via QR invite.",
	robots: { index: false, follow: false },
}

export default async function EnterpriseIntakeJoinPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params
	return <IntakeJoinContent token={token} />
}
