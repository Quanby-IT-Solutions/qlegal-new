import { denyUnlessBootstrapRole } from "@/features/auth/lib/deny-unless-bootstrap-role"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export default async function AdminComplianceLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const profile = await loadSessionBootstrap()
	const denied = denyUnlessBootstrapRole(profile, ["admin", "super_admin"])
	if (denied) return denied

	return children
}
