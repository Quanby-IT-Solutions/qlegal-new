import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { getSession } from "@/services/better-auth/auth-server"

export const metadata: Metadata = {
	title: "Signing in",
}

export default async function OAuthCallbackPage() {
	const session = await getSession()

	if (session) {
		redirect("/dashboard")
	}

	redirect("/")
}
