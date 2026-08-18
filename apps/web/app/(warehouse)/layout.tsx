import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { WarehouseForbidden } from "@/features/warehouse-tokens/components/warehouse-forbidden"
import { WarehouseSidebarShell } from "@/features/warehouse-tokens/components/warehouse-sidebar-shell"

export default async function WarehouseLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const auth = await resolveProtectedSession()

	if (auth.kind === "unauthenticated") {
		redirect("/warehouse/signin")
	}

	if (auth.kind === "recoverable") {
		return (
			<SessionRecoveryShell>
				<div className="flex min-h-screen items-center justify-center p-8">
					<p className="text-muted-foreground text-sm">Restoring warehouse session…</p>
				</div>
			</SessionRecoveryShell>
		)
	}

	const session = auth.session
	const mfa = await loadEmailMfaStatus()
	if (mfa?.mfaVerified === false) {
		redirect("/mfa")
	}

	const profile = await loadDashboardProfile()
	if (profile?.role !== "warehouse") {
		return <WarehouseForbidden />
	}

	return (
		<WarehouseSidebarShell
			user={{ name: session.user.name, email: session.user.email, image: session.user.image }}
			profile={profile}
		>
			{children}
		</WarehouseSidebarShell>
	)
}
