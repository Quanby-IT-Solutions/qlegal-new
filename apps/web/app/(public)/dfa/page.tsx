import type { Metadata, Viewport } from "next"

import { DfaSite } from "@/features/dfa/components/dfa-site"

export const metadata: Metadata = {
	title: "DFA — Notary services for Filipinos here and abroad",
	description:
		"Notarize your documents online from anywhere in the Philippines or abroad, or book a lawyer consultation. Powered by NotarioPH, operated by Quanby Legal.",
	alternates: { canonical: "/dfa" },
}

export const viewport: Viewport = {
	themeColor: "#060e2e",
}

/** The DFA website the DFA QR code opens (public; sign-up here tags the account `dfa`). */
export default function DfaPage() {
	return <DfaSite />
}
