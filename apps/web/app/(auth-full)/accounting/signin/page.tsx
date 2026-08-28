import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { AccountingSignInForm } from "@/features/auth/components/accounting-sign-in-form"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Accounting Sign In",
	robots: { index: false, follow: false },
}

export default async function AccountingSignInPage() {
	const auth = await resolveProtectedSession()

	if (auth.kind === "authenticated") {
		const profile = await loadSessionBootstrap()
		if (profile?.role === "accounting") {
			redirect("/accounting")
		}
		if (
			profile?.role === "admin" ||
			profile?.role === "super_admin" ||
			profile?.role === "sub_org_admin"
		) {
			redirect("/admin")
		}
		if (profile?.role === "sales") {
			redirect("/sales")
		}
		if (profile?.role === "warehouse") {
			redirect("/warehouse")
		}
	}

	return <AccountingSignInForm />
}
