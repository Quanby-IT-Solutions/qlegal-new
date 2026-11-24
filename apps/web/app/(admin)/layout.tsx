import type { Route } from "next"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { operationsAdminRedirectFor } from "@/features/admin/lib/operations-admin-path"
import { BootstrapUnavailable } from "@/features/auth/components/bootstrap-unavailable"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { AdminSidebarShell } from "@/features/navigation/components/admin-sidebar-shell"
import type { SiteRole } from "@/features/navigation/nav-config"
import { ADMIN_PATHNAME_HEADER } from "@/proxy-admin-path"

function adminSiteRole(
	role: NonNullable<Awaited<ReturnType<typeof loadSessionBootstrap>>>["role"]
): SiteRole {
	switch (role) {
		case "admin":
			return "admin"
		case "super_admin":
			return "super_admin"
		case "sub_org_admin":
			return "sub_org_admin"
		case "maxwell":
			return "operations_admin"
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
		redirect("/login")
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
	const [mfa, profile] = await Promise.all([loadEmailMfaStatus(), loadSessionBootstrap()])
	if (mfa?.mfaVerified === false) {
		redirect("/mfa")
	}

	// Bootstrap null = timeout/unreachable API — never treat as Access Denied.
	if (!profile) {
		return <BootstrapUnavailable message="Restoring admin session…" />
	}

	if (
		profile.role !== "admin" &&
		profile.role !== "super_admin" &&
		profile.role !== "sub_org_admin" &&
		profile.role !== "maxwell"
	) {
		if (profile.role === "warehouse") {
			redirect("/warehouse")
		}
		if (profile.role === "accounting") {
			redirect("/accounting")
		}
		if (profile.role === "sales") {
			redirect("/sales")
		}
		return <AdminForbidden />
	}

	// T-008 review M4 (plan RB3): the proxy enforces the Operations Admin allow-list on every
	// /admin request (RSC and prefetch included). This is defense-in-depth for full page loads
	// if the proxy couldn't read the role; the pathname comes from the proxy (fails closed).
	if (profile.role === "maxwell") {
		const target = operationsAdminRedirectFor((await headers()).get(ADMIN_PATHNAME_HEADER))
		if (target) redirect(target as Route)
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
