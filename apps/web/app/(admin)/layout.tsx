import { redirect } from "next/navigation"

import { EMAIL_MFA_TEMPORARILY_DISABLED } from "@repo/auth/mfa-gate"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { AdminSidebarShell } from "@/features/navigation/components/admin-sidebar-shell"
import type { SiteRole } from "@/features/navigation/nav-config"

function adminSiteRole(
	role: NonNullable<Awaited<ReturnType<typeof loadDashboardProfile>>>["role"]
): SiteRole {
	switch (role) {
		case "admin":
			return "admin"
		case "super_admin":
			return "super_admin"
		case "sub_org_admin":
			return "sub_org_admin"
		default:
			return "admin"
	}
}

export default async function AdminLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const auth = await resolveProtectedSession()

	if (auth.kind === "unauthenticated") {
		redirect("/admin/signin")
	}

	if (auth.kind === "recoverable") {
		return (
			<SessionRecoveryShell>
				<div className="flex min-h-screen items-center justify-center p-8">
					<p className="text-muted-foreground text-sm">Restoring admin session…</p>
				</div>
			</SessionRecoveryShell>
		)
	}

	const session = auth.session
	if (!EMAIL_MFA_TEMPORARILY_DISABLED) {
		const mfa = await loadEmailMfaStatus()
		if (mfa?.mfaVerified === false) {
			redirect("/mfa")
		}
	}

	const profile = await loadDashboardProfile()

	if (
		profile?.role !== "admin" &&
		profile?.role !== "super_admin" &&
		profile?.role !== "sub_org_admin"
	) {
		return <AdminForbidden />
	}

	return (
		<AdminSidebarShell
			user={{ name: session.user.name, email: session.user.email, image: session.user.image }}
			profile={profile}
			role={profile ? adminSiteRole(profile.role) : null}
		>
			{children}
		</AdminSidebarShell>
	)
}
