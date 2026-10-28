import type { Metadata } from "next"

import { RecordingsContent } from "@/features/recordings/components/recordings-content"

export const metadata: Metadata = {
	title: "Session Recordings",
}

export default function RecordingsPage() {
	return <RecordingsContent />
}
