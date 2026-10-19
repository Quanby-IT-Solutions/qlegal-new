import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"

export const metadata: Metadata = {
	title: "Log in",
	description: `Log in to your ${brand.shortName} account.`,
	robots: { index: false, follow: false },
}

/** Route entry for /login — UI is rendered by AuthRoutesShell in the parent layout. */
export default function LoginPage() {
	return null
}
