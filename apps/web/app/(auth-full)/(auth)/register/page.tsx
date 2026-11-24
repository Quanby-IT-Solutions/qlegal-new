import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"

export const metadata: Metadata = {
	title: "Create Account",
	description: `Create a free ${brand.shortName} account to get started with electronic notarization.`,
	alternates: { canonical: "/register" },
}

/** Route entry for /register — UI is rendered by AuthRoutesShell in the parent layout. */
export default function RegisterPage() {
	return null
}
