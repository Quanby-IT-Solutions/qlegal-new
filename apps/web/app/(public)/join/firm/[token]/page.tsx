import type { Metadata } from "next"

import { FirmClientInviteJoinContent } from "@/features/firm-client-invite/components/firm-client-invite-join-content"

export const metadata: Metadata = {
	title: "Join a law firm",
	description: "Accept a Quanby Legal firm invite and join as a client.",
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
