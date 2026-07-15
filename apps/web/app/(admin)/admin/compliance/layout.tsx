import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"

export default async function AdminComplianceLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const profile = await loadDashboardProfile()

	if (profile?.role !== "admin" && profile?.role !== "super_admin") {
		return <AdminForbidden />
	}

	return children
}
