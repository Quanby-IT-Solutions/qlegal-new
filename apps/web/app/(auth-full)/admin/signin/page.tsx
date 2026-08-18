import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { AdminSignInForm } from "@/features/auth/components/admin-sign-in-form"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Admin Sign In",
}

export default async function AdminSignInPage() {
	const auth = await resolveProtectedSession()

	if (auth.kind === "authenticated") {
		const profile = await loadDashboardProfile()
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
	}

	return <AdminSignInForm />
}
