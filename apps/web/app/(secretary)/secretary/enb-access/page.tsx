import type { Metadata } from "next"

import { SecretaryEnbAccessContent } from "@/features/secretary/components/secretary-enb-access-content"

export const metadata: Metadata = {
	title: "Secretary ENB Access",
}

export default function SecretaryEnbAccessPage() {
	return <SecretaryEnbAccessContent />
}
