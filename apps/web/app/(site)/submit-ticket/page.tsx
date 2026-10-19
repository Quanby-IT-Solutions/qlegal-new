import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { SubmitTicketContent } from "@/features/tickets/components/submit-ticket-content"

export const metadata: Metadata = {
	title: "Support Tickets",
	description: `Submit and review your ${brand.shortName} support tickets.`,
}

export default function SubmitTicketPage() {
	return <SubmitTicketContent />
}
