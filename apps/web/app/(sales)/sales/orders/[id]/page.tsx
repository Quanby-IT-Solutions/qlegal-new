import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { AdminPartnerOrderDetailContent } from "@/features/admin/components/admin-partner-order-detail-content"

export const metadata: Metadata = {
	title: "Order",
}

export default async function SalesOrderDetailPage({
	params,
}: {
	params: Promise<{ id: string }>
}) {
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
			<AdminPartnerOrderDetailContent orderId={orderId} ordersBasePath="/sales/orders" />
		</div>
	)
}
