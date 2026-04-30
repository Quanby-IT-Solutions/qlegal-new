import type { Metadata } from "next"

import { PageHeader } from "@/core/components/page-header"

export const metadata: Metadata = {
	title: "Users",
}

export default function AdminUsersPage() {
	return (
		<div className="space-y-6">
			<PageHeader title="Users" description="Manage platform users and roles." />
			<div className="text-muted-foreground rounded-lg border border-dashed p-12 text-center text-sm">
				User management coming soon.
			</div>
		</div>
	)
}
