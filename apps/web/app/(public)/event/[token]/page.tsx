import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { EventSignInGate } from "@/features/sales-events/components/event-sign-in-gate"

export const metadata: Metadata = {
	title: "Event sign-in",
	description: `Sign in to record attendance for a ${brand.shortName} event.`,
	robots: { index: false, follow: false },
}

export default async function EventQrSignInPage({
	params,
}: {
	params: Promise<{ token: string }>
}) {
	const { token } = await params

	return <EventSignInGate token={token} />
}
