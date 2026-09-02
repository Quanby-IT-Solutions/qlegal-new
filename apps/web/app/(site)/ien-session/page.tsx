import type { Metadata } from "next"

import { QuicksignPageShell } from "@/features/quicksign/components/quicksign-page-shell"

export const metadata: Metadata = {
	title: "IEN Session",
}

export default function IenSessionPage() {
	return <QuicksignPageShell mode="ien-session" />
}
