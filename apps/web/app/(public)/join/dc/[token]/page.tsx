import type { Metadata } from "next"

import { DoconchainInviteJoinContent } from "@/features/doconchain-invite/components/doconchain-invite-join-content"

export const metadata: Metadata = {
	title: "Join sub-organization",
	description: "Join a Blockchain-linked sub-organization via invite.",
	robots: { index: false, follow: false },
}

export default async function DoconchainInviteJoinPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params
	return <DoconchainInviteJoinContent token={token} />
}
