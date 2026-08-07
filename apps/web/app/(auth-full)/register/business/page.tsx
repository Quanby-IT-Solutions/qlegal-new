import type { Metadata } from "next"

import { BusinessRegisterForm } from "@/features/auth/register/components/business-register-form"
import { redirectAuthenticatedFromGuestAuth } from "@/features/auth/server/redirect-authenticated-from-guest-auth"

export const metadata: Metadata = {
	title: "Join Quanby Legal for Business",
	description:
		"Create a Quanby Legal business account for your firm, ENP practice, or enterprise team.",
}

export default async function BusinessRegisterPage() {
	await redirectAuthenticatedFromGuestAuth()

	return <BusinessRegisterForm />
}
