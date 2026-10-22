import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminPartnerOrderDetailContent } from "@/features/admin/components/admin-partner-order-detail-content"
import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { isSalesOperator } from "@/features/auth/lib/operator-portal-roles"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Order",
}

export default async function AdminOrderDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, isSalesOperator)
	if (denied) return denied

	const { id } = await params
	const orderId = Number(id)

	if (!Number.isInteger(orderId) || orderId <= 0) {
		return (
			<div className="space-y-6">
				<PageHeader title="Order" description="Order detail" />
				<p className="text-destructive text-sm">Invalid order ID.</p>
			</div>
		)
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title={`Order #${orderId}`}
				description="Review partner order details and update follow-up status."
			/>
			<AdminPartnerOrderDetailContent orderId={orderId} />
		</div>
	)
}
