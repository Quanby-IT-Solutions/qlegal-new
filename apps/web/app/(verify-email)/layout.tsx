import { resolveProtectedSession } from "@/services/better-auth/auth-server"
import { SessionRecoveryShell } from "@/features/auth/components/session-recovery-shell"

/**
 * Email verification can run with or without a session: signup issues a
 * verification-pending cookie, but Better Auth also blocks later sign-in until
 * the OTP is used. Guests with a pending address still need this page.
 */
export default async function VerifyEmailLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	const auth = await resolveProtectedSession()

	if (auth.kind === "recoverable") {
		return (
			<div className="min-h-dvh">
				<SessionRecoveryShell>{children}</SessionRecoveryShell>
			</div>
		)
	}

	return <div className="min-h-dvh">{children}</div>
}
