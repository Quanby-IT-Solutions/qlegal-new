import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The sign-in's own MFA code, wired end to end.
 *
 * Reported from staging: signing in with email and password sent no code at all — the
 * first email arrived only after "Resend code" was pressed, a minute into a cooldown that
 * had nothing to count down from. The session hook marks `mfaRequiredAt` and returns, the
 * MFA screen deliberately does not auto-request (`54fb757be`), and the OAuth callback was
 * the only caller that ever asked for a code. The password path had nobody.
 *
 * Asserted at source level because the two halves live in different packages and neither
 * can be exercised without booting Better Auth: what matters is that the hook raises the
 * event and the backend answers it with the service that actually sends mail.
 */
describe("MFA challenge delivery is wired from sign-in", () => {
	const authConfig = readFileSync(join(__dirname, "../../../packages/auth/src/config.ts"), "utf8")
	const bootstrap = readFileSync(join(__dirname, "bootstrap.ts"), "utf8")

	it("raises the challenge from the session hook that requires MFA", () => {
		const hook = authConfig.slice(
			authConfig.indexOf("if (await isEmailMfaRequiredForUser(session.userId))"),
			authConfig.indexOf("// MFA disabled for this user")
		)

		expect(hook).toContain("mfaRequiredAt: now")
		expect(hook).toContain("notifyMfaChallengeRequired(session.userId, session.id)")
	})

	it("never lets the send break the sign-in it belongs to", () => {
		const notifier = authConfig.slice(
			authConfig.indexOf("export async function notifyMfaChallengeRequired"),
			authConfig.indexOf("* Notify when the user has completed auth")
		)

		// A code that fails to send leaves a working "Resend"; a sign-in that fails because
		// of it leaves the user with nothing.
		expect(notifier).toContain("catch")
		expect(authConfig).toContain("void notifyMfaChallengeRequired(")
	})

	it("answers it with the service that sends the code", () => {
		const handler = bootstrap.slice(
			bootstrap.indexOf("onMfaChallengeRequired:"),
			bootstrap.indexOf("onPasswordResetEmail:")
		)

		expect(handler).toContain("emailMfa.requestOtp({ requestIp: null, sessionId, userId })")
		// Implicit — no `resend` — so a code already live is reused rather than doubled.
		expect(handler).not.toContain("resend: true")
	})
})
