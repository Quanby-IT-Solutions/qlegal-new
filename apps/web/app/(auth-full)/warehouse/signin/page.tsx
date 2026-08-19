import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { WarehouseSignInForm } from "@/features/auth/components/warehouse-sign-in-form"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export const metadata: Metadata = {
	title: {
		absolute: "Warehouse Sign In | Quanby Legal",
	},
	robots: { index: false, follow: false },
}

export default async function WarehouseSignInPage() {
	const auth = await resolveProtectedSession()

	if (auth.kind === "authenticated") {
		const profile = await loadDashboardProfile()
		if (profile?.role === "warehouse") {
			redirect("/warehouse")
		}
		if (
			profile?.role === "admin" ||
			profile?.role === "super_admin" ||
			profile?.role === "sub_org_admin"
		) {
			redirect("/admin")
		}
	}

	return <WarehouseSignInForm />
}
