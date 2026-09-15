import { Suspense } from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { PageHeader } from "@/core/components/page-header"
import { isAdminRole } from "@/features/auth/lib/admin-role"
import { EnbAccessPageContent } from "@/features/enb-access/components/enb-access-page-content"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "ENB Access",
}

export default async function EnbAccessPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
	const bootstrap = await loadSessionBootstrap()
	if (isAdminRole(bootstrap?.role)) {
		const params = await searchParams
		const qs = new URLSearchParams()
		for (const [key, value] of Object.entries(params)) {
			if (typeof value === "string") qs.set(key, value)
			else if (Array.isArray(value)) {
				for (const item of value) qs.append(key, item)
			}
		}
		const query = qs.toString()
		redirect(query ? `/admin/enb-access?${query}` : "/admin/enb-access")
	}

	return (
		<div className="space-y-6">
			<PageHeader
				title="Electronic Notarial Book access"
				description="Review inspect, copy, and certified true copy requests, or submit a virtual ENB access request through the ENF."
			/>
			<Suspense fallback={<p className="text-muted-foreground text-sm">Loading…</p>}>
				<EnbAccessPageContent />
			</Suspense>
		</div>
	)
}
