import type { Metadata } from "next"

import { SecretaryAvailabilityContent } from "@/features/secretary/components/secretary-availability-content"

export const metadata: Metadata = {
	title: "ENP schedules",
}

export default function SecretaryAvailabilityPage() {
	return <SecretaryAvailabilityContent />
}
