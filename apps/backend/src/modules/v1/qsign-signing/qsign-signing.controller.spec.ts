import { readFileSync } from "node:fs"
import { join } from "node:path"

import { v1 } from "@/config/api-versions.config"

/**
 * QUA-713: the signer email correction is an authenticated, authorized API, and
 * the invite secret it returns must not leak into a log line.
 */
describe("QsignSigningController reassignSignerEmail (QUA-713)", () => {
	const source = readFileSync(join(__dirname, "qsign-signing.controller.ts"), "utf8")
	const method =
		source.slice(
			source.indexOf("@Implement(v1.qsignSigning.reassignSignerEmail)"),
			source.indexOf("@Implement(v1.qsignSigning.getSavedSignatures)")
		) || ""

	it("implements the contract procedure on the qsign-signing surface", () => {
		expect(v1.qsignSigning.reassignSignerEmail).toBeDefined()
		expect(method).toContain("implement(v1.qsignSigning.reassignSignerEmail).handler")
		expect(method).toContain("this.qsignSigningService.reassignSignerEmail(")
	})

	it("derives the actor from the session, so an unauthenticated call is refused first", () => {
		// resolveUserId raises UNAUTHORIZED when there is neither a qlegal context
		// nor a better-auth session, which is the 401 the AC asks for.
		expect(method).toContain("resolveUserId(context, session, req)")
		expect(source).toContain('throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })')
	})

	it("never takes the actor from the request body", () => {
		// An actorUserId read off `input` would let any caller impersonate the ENP.
		expect(method).not.toMatch(/input\.(actorUserId|userId|enpUserId)/)
	})

	it("returns the invite link, and the reply itself carries no bare token field", () => {
		expect(method).toContain("inviteUrl: signerInviteUrl(")
		// The secret only ever appears as an argument to the URL builder, never as a
		// key of the object handed back to the caller.
		const reply = method.slice(method.indexOf("return {"))
		const builderArgs = reply.slice(reply.indexOf("signerInviteUrl("))
		expect(reply.replace(builderArgs, "")).not.toContain("inviteToken")
	})

	it("never logs, and reads the raw token exactly once, to build the link", () => {
		expect(method).not.toMatch(/console\.|logger\.|\.log\(|\.warn\(|\.debug\(/)
		expect(method.match(/result\.inviteToken/g) ?? []).toHaveLength(1)
		expect(method).toContain("inviteToken: result.inviteToken")
	})
})
