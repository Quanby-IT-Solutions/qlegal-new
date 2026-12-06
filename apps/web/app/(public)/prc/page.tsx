import type { Metadata, Viewport } from "next"

import { PrcSite } from "@/features/prc/components/prc-site"

export const metadata: Metadata = {
	title: "PRC Notaryo — Notary services for every professional",
	description:
		"Notarize your documents online from anywhere in the Philippines, or book a lawyer consultation. In partnership with the Professional Regulation Commission and NotarioPH.",
	alternates: { canonical: "/prc" },
}

export const viewport: Viewport = {
	themeColor: "#041c52",
}

/** The PRC Notaryo website the PRC QR code opens (public; sign-up here tags the account `prc`). */
export default function PrcPage() {
	return <PrcSite />
}
