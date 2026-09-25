import type { Metadata } from "next"

import { EnpClientInviteJoinContent } from "@/features/enp-client-invite/components/enp-client-invite-join-content"

export const metadata: Metadata = {
	title: "Upload to your notary",
	description: "Scan an independent ENP invite QR to send documents directly to that notary.",
	robots: { index: false, follow: false },
}

export default async function EnpClientInviteJoinPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params
	return <EnpClientInviteJoinContent token={token} />
}
