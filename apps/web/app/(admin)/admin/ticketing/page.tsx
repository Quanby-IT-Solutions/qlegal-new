import type { Metadata } from "next"

import { TicketingPage } from "@/features/ticketing/page"

export const metadata: Metadata = {
	title: "Ticketing",
	description: "Create and manage QLegal support tickets.",
}

export default function AdminTicketingRoute() {
	return <TicketingPage />
}
