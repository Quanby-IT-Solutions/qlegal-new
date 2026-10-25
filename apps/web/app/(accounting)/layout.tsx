import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { AccountingForbidden } from "@/features/accounting/components/accounting-forbidden"
import { BootstrapUnavailable } from "@/features/auth/components/bootstrap-unavailable"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { InternalPortalSidebarShell } from "@/features/navigation/components/internal-portal-sidebar-shell"
import { accountingNavItems } from "@/features/navigation/nav-config"

export default async function AccountingLayout({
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
					<p className="text-muted-foreground text-sm">Restoring accounting session…</p>
				</div>
			</SessionRecoveryShell>
		)
	}

	const session = auth.session
	const [mfa, profile] = await Promise.all([loadEmailMfaStatus(), loadSessionBootstrap()])
	if (mfa?.mfaVerified === false) {
		redirect("/mfa")
	}
	if (!profile) {
		return <BootstrapUnavailable message="Restoring accounting session…" />
	}
	if (profile.role !== "accounting") {
		return <AccountingForbidden />
	}

	return (
		<InternalPortalSidebarShell
			user={{ name: session.user.name, email: session.user.email, image: session.user.image }}
			profile={profile}
			homeHref="/accounting"
			badgeLabel="Accounting"
			mobileTitle="Accounting"
			navGroupLabel="Finance"
			navItems={accountingNavItems}
			insetClassName="bg-muted/40"
		>
			{children}
		</InternalPortalSidebarShell>
	)
}
