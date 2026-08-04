import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { AdminSignInForm } from "@/features/auth/components/admin-sign-in-form"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: "Admin Sign In",
}

export default async function AdminSignInPage() {
	const auth = await resolveProtectedSession()

	if (auth.kind === "authenticated") {
		const profile = await loadDashboardProfile()
		redirect(homeHrefForRole(profile?.role))
	}

	return <AdminSignInForm />
}
