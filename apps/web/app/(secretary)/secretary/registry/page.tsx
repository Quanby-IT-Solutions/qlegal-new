import type { Metadata } from "next"

import { SecretaryRegistryContent } from "@/features/secretary/components/secretary-registry-content"

export const metadata: Metadata = {
	title: "Notarial Book (ENB)",
}

export default function SecretaryRegistryPage() {
	return <SecretaryRegistryContent />
}
