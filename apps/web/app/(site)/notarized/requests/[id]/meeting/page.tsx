import type { Metadata } from "next"

import { InspectionMeetingRoom } from "@/features/notarial-record-requests/components/inspection-meeting-room"

export const metadata: Metadata = {
	title: "Virtual inspection",
}

/** RON-157: the built-in video room for a scheduled virtual inspection. */
export default async function InspectionMeetingPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const { id } = await params
	return <InspectionMeetingRoom id={id} />
}