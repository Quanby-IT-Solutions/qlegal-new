import type { Metadata } from "next"

export const metadata: Metadata = {
	title: "Create Account",
	description:
		"Create a free Quanby Legal Basic Individual account, or request Enterprise firm setup through sales.",
	alternates: { canonical: "/register" },
}

/** Route entry for /register — UI is rendered by AuthRoutesShell in the parent layout. */
export default function RegisterPage() {
	return null
}
