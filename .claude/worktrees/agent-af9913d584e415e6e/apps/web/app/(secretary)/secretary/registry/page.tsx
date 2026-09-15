import type { Metadata } from "next"

import { SecretaryRegistryContent } from "@/features/secretary/components/secretary-registry-content"

export const metadata: Metadata = {
	title: "Secretary Registry",
}

export default function SecretaryRegistryPage() {
	return <SecretaryRegistryContent />
}
