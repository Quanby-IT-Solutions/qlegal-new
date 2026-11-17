import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { SubOrgAdminInviteJoinContent } from "@/features/sub-org-admin-invite/components/sub-org-admin-invite-join-content"

export const metadata: Metadata = {
	title: "Firm admin invite",
	description: `Accept a ${brand.shortName} firm admin invite and set your password.`,
	robots: { index: false, follow: false },
}

export default async function SubOrgAdminInviteJoinPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params
	return <SubOrgAdminInviteJoinContent token={token} />
}
