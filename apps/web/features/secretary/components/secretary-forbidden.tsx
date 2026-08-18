import type { Route } from "next"
import Link from "next/link"

import { Button } from "@/core/components/ui/button"
import { homeHrefForRole } from "@/features/auth/lib/admin-role"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export async function SecretaryForbidden() {
	const profile = await loadDashboardProfile()
	const href = homeHrefForRole(profile?.role) as Route

	return (
		<div className="flex min-h-screen items-center justify-center p-8">
			<div className="max-w-md space-y-4 text-center">
				<div className="space-y-2">
					<h1 className="text-2xl font-semibold">Secretary access required</h1>
					<p className="text-muted-foreground text-sm">
						This console is only available to secretary accounts assigned by an administrator.
					</p>
				</div>
				<Button nativeButton={false} render={<Link href={href} />}>
					Go to your dashboard
				</Button>
			</div>
		</div>
	)
}
