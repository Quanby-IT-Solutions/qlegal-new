import type { Metadata } from "next"

export const metadata: Metadata = {
	title: "Create Account",
	description: "Create a free Quanby Legal account to get started with digital notarization.",
	alternates: { canonical: "/register" },
}

/** Route entry for /register — UI is rendered by AuthRoutesShell in the parent layout. */
export default function RegisterPage() {
	return null
}
