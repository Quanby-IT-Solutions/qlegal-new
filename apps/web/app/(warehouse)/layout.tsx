import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { BootstrapUnavailable } from "@/features/auth/components/bootstrap-unavailable"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { WarehouseForbidden } from "@/features/warehouse-tokens/components/warehouse-forbidden"
import { WarehouseSidebarShell } from "@/features/warehouse-tokens/components/warehouse-sidebar-shell"
import { WarehouseThemeScope } from "@/features/warehouse-tokens/components/warehouse-theme-scope"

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
			<WarehouseThemeScope>
				<SessionRecoveryShell>
					<div className="flex min-h-screen items-center justify-center p-8">
						<p className="text-muted-foreground text-sm">Restoring warehouse session…</p>
					</div>
				</SessionRecoveryShell>
			</WarehouseThemeScope>
		)
	}

	const session = auth.session
	const [mfa, profile] = await Promise.all([loadEmailMfaStatus(), loadSessionBootstrap()])
	if (mfa?.mfaVerified === false) {
		redirect("/mfa")
	}
	if (!profile) {
		return (
			<WarehouseThemeScope>
				<BootstrapUnavailable message="Restoring warehouse session…" />
			</WarehouseThemeScope>
		)
	}
	if (profile.role !== "warehouse") {
		return (
			<WarehouseThemeScope>
				<WarehouseForbidden />
			</WarehouseThemeScope>
		)
	}

	return (
		<WarehouseThemeScope className="min-h-dvh">
			<WarehouseSidebarShell
				user={{ name: session.user.name, email: session.user.email, image: session.user.image }}
				profile={profile}
			>
				{children}
			</WarehouseSidebarShell>
		</WarehouseThemeScope>
	)
}
