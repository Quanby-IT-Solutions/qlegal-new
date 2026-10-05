import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export default async function AdminComplianceLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const profile = await loadSessionBootstrap()

	if (profile?.role !== "admin" && profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return children
}
