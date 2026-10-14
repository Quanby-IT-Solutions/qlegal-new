import type { Metadata } from "next"

import { brand } from "@/core/brand/brand"
import { PageHeader } from "@/core/components/page-header"
import { WarehouseSupplyContent } from "@/features/warehouse-tokens/components/warehouse-supply-content"

export const metadata: Metadata = {
	title: {
		absolute: `Token Warehouse | ${brand.operator}`,
	},
}

export default function WarehousePage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Token supply"
				description={`Stock the warehouse inventory, then supply tokens to ${brand.name}.`}
			/>
			<WarehouseSupplyContent />
		</div>
	)
}
