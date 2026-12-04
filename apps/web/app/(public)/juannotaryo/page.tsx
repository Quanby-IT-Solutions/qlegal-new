import type { Metadata, Viewport } from "next"

import { JuanNotaryoSite } from "@/features/juannotaryo/components/juannotaryo-site"

export const metadata: Metadata = {
	title: "JuanNotaryo — Notary services for every Juan",
	description:
		"Notarize your documents online from anywhere in the Philippines, or book a lawyer consultation. Powered by JuanPay and NotarioPH.",
	alternates: { canonical: "/juannotaryo" },
}

export const viewport: Viewport = {
	themeColor: "#0b2a55",
}

/** The JuanNotario website the JuanPay QR code opens (public; sign-up here tags the account). */
export default function JuanNotaryoPage() {
	return <JuanNotaryoSite />
}
