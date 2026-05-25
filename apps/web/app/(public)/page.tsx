import { redirect } from "next/navigation"

import { getSession } from "@/services/better-auth/auth-server"

export default async function RootPage() {
	const session = await getSession()

	if (session) {
		redirect("/dashboard")
	}

	redirect("/login")
}
