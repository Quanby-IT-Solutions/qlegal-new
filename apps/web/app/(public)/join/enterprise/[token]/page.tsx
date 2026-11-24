import type { Metadata } from "next"

import { EnterpriseEnpJoinContent } from "@/features/enterprises/components/enterprise-enp-join-content"

export const metadata: Metadata = {
	title: "Join enterprise",
	robots: { index: false, follow: false },
}

export default async function EnterpriseEnpJoinPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params
	return <EnterpriseEnpJoinContent token={token} />
}
