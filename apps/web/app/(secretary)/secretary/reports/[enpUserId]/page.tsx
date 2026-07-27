import type { Metadata } from "next"

import { SecretaryEnpReportsContent } from "@/features/secretary/components/secretary-console-content"

export const metadata: Metadata = {
	title: "Secretary ENP Reports",
}

export default async function SecretaryEnpReportsPage({
	params,
}: {
	params: Promise<{ enpUserId: string }>
}) {
	const { enpUserId } = await params
	return <SecretaryEnpReportsContent enpUserId={enpUserId} />
}
