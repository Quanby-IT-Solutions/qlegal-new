import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"
import { Card, CardContent } from "@/core/components/ui/card"

export const metadata: Metadata = {
	title: "Signed",
}

export default function SignedPage() {
	return (
		<div className="space-y-6">
			<PageHeader
				title="Signed"
				description="View completed and signed documents from your notarization activity."
			/>
			<Card>
				<CardContent className="text-muted-foreground py-10 text-sm">
					Signed documents will appear here.
				</CardContent>
			</Card>
		</div>
	)
}
