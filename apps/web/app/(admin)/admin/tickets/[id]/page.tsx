import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminTicketDetailContent } from "@/features/admin/components/admin-ticket-detail-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Support Ticket",
}

export default async function AdminTicketDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const profile = await loadSessionBootstrap()
	if (profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	const { id } = await params
	const ticketId = Number(id)

	if (!Number.isInteger(ticketId) || ticketId <= 0) {
		return (
			<div className="space-y-6">
				<PageHeader title="Support ticket" description="Ticket detail" />
				<p className="text-destructive text-sm">Invalid ticket ID.</p>
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title={`Ticket #${ticketId}`}
				description="Review ticket details and update status."
			/>
			<AdminTicketDetailContent ticketId={ticketId} />
		</div>
	)
}
