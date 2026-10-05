import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { BootstrapUnavailable } from "@/features/auth/components/bootstrap-unavailable"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"
import { loadEmailMfaStatus } from "@/features/auth/server/load-email-mfa-status"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"
import { SecretaryForbidden } from "@/features/secretary/components/secretary-forbidden"
import { SecretarySidebarShell } from "@/features/secretary/components/secretary-sidebar-shell"

export default async function SecretaryLayout({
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
					<p className="text-muted-foreground text-sm">Restoring secretary session...</p>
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
		return <BootstrapUnavailable message="Restoring secretary session…" />
	}
	if (profile.role !== "secretary") {
		return <SecretaryForbidden />
	}

	return (
		<SecretarySidebarShell
			user={{ name: session.user.name, email: session.user.email, image: session.user.image }}
			profile={profile}
		>
			{children}
		</SecretarySidebarShell>
	)
}
