import type { Metadata } from "next"
import type { Route } from "next"
import Link from "next/link"

import { PageHeader } from "@/core/components/page-header"
import { Button } from "@/core/components/ui/button"
import { AdminPostpaidWaiveRequestsCard } from "@/features/admin/components/admin-postpaid-waive-requests-card"

export const metadata: Metadata = {
	title: "ENP waive history",
}

type Props = {
	params: Promise<{ userId: string }>
}

export default async function AdminEnpWaiveHistoryPage({ params }: Props) {
	const { userId: rawUserId } = await params
	const userId = decodeURIComponent(rawUserId)

	return (
		<div className="space-y-6">
			<div className="space-y-2">
				<Button asChild variant="ghost" size="sm" className="-ml-2 w-fit">
					<Link href={"/admin/postpaid-statements?tab=waive" as Route}>Back to waive requests</Link>
				</Button>
				<PageHeader
					title="ENP waive history"
					description="Monitor this attorney’s waive requests by status and the month they were approved or rejected."
				/>
			</div>
			<AdminPostpaidWaiveRequestsCard lockedUserId={userId} />
		</div>
	)
}
