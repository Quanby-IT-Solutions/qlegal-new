import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { FirmClientInviteJoinContent } from "@/features/firm-client-invite/components/firm-client-invite-join-content"

export const metadata: Metadata = {
	title: "Join organization",
	description: `Join a ${brand.shortName} organization via invite.`,
	robots: { index: false, follow: false },
}

export default async function FirmClientInviteJoinPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params
	return <FirmClientInviteJoinContent token={token} />
}
