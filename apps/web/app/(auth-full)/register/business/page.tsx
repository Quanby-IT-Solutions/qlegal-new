import type { Metadata } from "next"

import { EnterpriseRegistrationContent } from "@/features/enterprise-registration/components/enterprise-registration-content"

export const metadata: Metadata = {
	title: "Enterprise Account Registration",
	description:
		"A secure, scalable electronic notarization solution for organizations and high-volume transactions.",
}

export default function BusinessRegisterPage() {
	return <EnterpriseRegistrationContent />
}
