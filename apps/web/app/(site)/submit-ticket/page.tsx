import type { Metadata } from "next"

import { SubmitTicketContent } from "@/features/tickets/components/submit-ticket-content"

export const metadata: Metadata = {
	title: "Support Tickets",
	description: "Submit and review your QLegal support tickets.",
}

export default function SubmitTicketPage() {
	return <SubmitTicketContent />
}
