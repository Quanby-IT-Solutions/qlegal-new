import type { Metadata } from "next"

import { BusinessRegisterForm } from "@/features/auth/register/components/business-register-form"
import { redirectAuthenticatedFromGuestAuth } from "@/features/auth/server/redirect-authenticated-from-guest-auth"

export const metadata: Metadata = {
	title: "Join QLegal for Business",
	description:
		"Create a QLegal business account for your firm, ENP practice, or enterprise team.",
}

export default async function BusinessRegisterPage() {
	await redirectAuthenticatedFromGuestAuth()

	return <BusinessRegisterForm />
}
