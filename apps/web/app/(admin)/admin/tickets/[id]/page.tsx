import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminTicketDetailContent } from "@/features/admin/components/admin-ticket-detail-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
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
	const denied = denyUnlessBootstrapRole(profile, "super_admin")
	if (denied) return denied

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

	return <AdminTicketDetailContent ticketId={ticketId} />
}
