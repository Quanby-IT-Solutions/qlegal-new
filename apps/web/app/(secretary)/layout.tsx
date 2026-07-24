import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { QueryProvider } from "@/services/tanstack-query/provider"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadDashboardProfile } from "@/features/dashboard/server/load-dashboard-profile"
import { SecretaryForbidden } from "@/features/secretary/components/secretary-forbidden"
import { SecretarySidebarShell } from "@/features/secretary/components/secretary-sidebar-shell"

export default async function SecretaryLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const auth = await resolveProtectedSession()

	if (auth.kind === "unauthenticated") {
		redirect("/login?redirect=/secretary")
	}

	if (auth.kind === "recoverable") {
		return (
			<SessionRecoveryShell>
				<div className="flex min-h-screen items-center justify-center p-8">
					<p className="text-muted-foreground text-sm">Restoring secretary session...</p>
				</div>
			</SessionRecoveryShell>
		)
	}

	const mfa = await loadEmailMfaStatus()
	if (mfa?.mfaVerified === false) {
		redirect("/mfa")
	}

	const profile = await loadDashboardProfile()
	if (profile?.role !== "secretary") {
		return <SecretaryForbidden />
	}

	return (
		<QueryProvider>
			<SecretarySidebarShell
				user={{ name: auth.session.user.name, email: auth.session.user.email }}
			>
				{children}
			</SecretarySidebarShell>
		</QueryProvider>
	)
}
