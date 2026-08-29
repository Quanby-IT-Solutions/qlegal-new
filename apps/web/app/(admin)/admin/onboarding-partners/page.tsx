import type { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = {
	title: "ENP Onboarding",
}

export default function AdminOnboardingPartnersRedirectPage() {
	redirect("/admin/sub-orgs")
}
