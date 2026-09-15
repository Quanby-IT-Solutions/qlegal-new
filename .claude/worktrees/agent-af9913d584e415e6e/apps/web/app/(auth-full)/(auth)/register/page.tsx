import type { Metadata } from "next"

export const metadata: Metadata = {
	title: "Create Account",
	description:
		"Create a free Quanby Legal account to start secure electronic notarization workflows in the Philippines.",
	alternates: { canonical: "/register" },
}

/** Route entry for /register — UI is rendered by AuthRoutesShell in the parent layout. */
export default function RegisterPage() {
	return null
}
