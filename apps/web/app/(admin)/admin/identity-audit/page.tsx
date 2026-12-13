import { Suspense } from "react"
import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { Skeleton } from "@/core/components/ui/skeleton"
import { AdminIdentityAuditContent } from "@/features/admin/components/admin-identity-audit-content"

export const metadata: Metadata = {
	title: "KYC",
}

export default function AdminIdentityAuditPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="KYC"
				description="Review pending KYC cases. After approving or declining a case in HyperVerge, sync it here to update the user."
			/>
			<Suspense
				fallback={
					<div className="space-y-2" aria-busy="true" aria-label="Loading KYC">
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
						<Skeleton className="h-10 w-full" />
					</div>
				}
			>
				<AdminIdentityAuditContent />
			</Suspense>
		</div>
	)
}
