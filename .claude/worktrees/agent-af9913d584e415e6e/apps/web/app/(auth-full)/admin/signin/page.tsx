import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { AdminSignInForm } from "@/features/auth/components/admin-sign-in-form"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Admin Sign In",
}

export default async function AdminSignInPage() {
	const auth = await resolveProtectedSession()

	if (auth.kind === "authenticated") {
		const profile = await loadSessionBootstrap()
		if (
			profile?.role === "admin" ||
			profile?.role === "super_admin" ||
			profile?.role === "sub_org_admin"
		) {
			redirect("/admin")
		}
		if (profile?.role === "warehouse") {
			redirect("/warehouse")
		}
		if (profile?.role === "accounting") {
			redirect("/accounting")
		}
		if (profile?.role === "sales") {
			redirect("/sales")
		}
	}

	return <AdminSignInForm />
}
