import type { Metadata } from "next"

import { EnterpriseLinkJoinContent } from "@/features/enterprises/components/enterprise-link-join-content"

export const metadata: Metadata = {
	title: "Department invite",
	robots: { index: false, follow: false },
}

export default async function EnterpriseLinkJoinPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params
	return <EnterpriseLinkJoinContent token={token} />
}
