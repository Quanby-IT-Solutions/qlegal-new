import { redirect } from "next/navigation"

import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { RememberSignupChannel } from "@/features/auth/components/remember-signup-channel"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"

/**
 * Layout for in-flight auth steps (MFA, email verification). Renders a
 * full-page shell without the site navigation so users cannot bypass the
 * step by clicking around. Unauthenticated visitors are sent to /login.
 */
export default async function AuthStepLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const auth = await resolveProtectedSession()

	// Kept as /login: this runs on the server, which cannot read the remembered channel in the
	// browser. The client session-recovery path below it is channel-aware.
	if (auth.kind === "unauthenticated") {
		redirect("/login")
	}

	if (auth.kind === "recoverable") {
		return (
			<div className="min-h-dvh">
				<RememberSignupChannel />
				<SessionRecoveryShell>{children}</SessionRecoveryShell>
			</div>
		)
	}

	return (
		<div className="min-h-dvh">
			<RememberSignupChannel />
			{children}
		</div>
	)
}
