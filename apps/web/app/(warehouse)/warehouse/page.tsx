import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { WarehouseSupplyContent } from "@/features/warehouse-tokens/components/warehouse-supply-content"

export const metadata: Metadata = {
	title: {
		absolute: "Token Warehouse | Quanby Legal",
	},
}

export default function WarehousePage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Token supply"
				description="Stock the warehouse inventory, then supply tokens to NotarioPH by QLegal."
			/>
			<WarehouseSupplyContent />
		</div>
	)
}
