import type { Metadata } from "next"

import { QuicksignPageShell } from "@/features/quicksign/components/quicksign-page-shell"

export const metadata: Metadata = {
	title: "QuickSign",
}

export default function QuickSignPage() {
	return <QuicksignPageShell />
}
