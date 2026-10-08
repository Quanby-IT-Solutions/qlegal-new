import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * A new session is never bound to a guessed platform.
 *
 * Better Auth recovers the endpoint context for database hooks from an AsyncLocalStorage and
 * swallows failure — `createWithHooks` does `getCurrentAuthContext().catch(() => null)` — so
 * `session.create.before` can run with no headers even when the sign-in request carried
 * `x-qlegal-platform-id`. With the plain resolver that silently meant `qlegal`, so a
 * NotarioPH user got a qlegal-scoped session; `SessionContextService` then rejected the
 * platform on every following request and the client bounced back to the login screen
 * holding a perfectly valid token.
 *
 * Asserted against the source because reaching the hook needs a full Better Auth instance
 * and a live adapter; the ordering here is the whole fix and is what a refactor would undo.
 */
describe("session create platform fallback", () => {
	const source = readFileSync(join(__dirname, "config.ts"), "utf8")
	const hookStart = source.indexOf("\t\t\tsession: {\n\t\t\t\tcreate: {")
	const hook = source.slice(hookStart, source.indexOf("after:", hookStart))

	it("has the session create hook", () => {
		expect(hookStart).toBeGreaterThan(-1)
		expect(hook).toContain("before: async (session, context)")
	})

	it("asks for the request's platform without accepting a default", () => {
		expect(hook).toContain("resolvePlatformIdFromHeadersOrNull(readRequestHeaders(context ?? {}))")
		// The defaulting resolver must not be what decides a *new* session's platform.
		expect(hook).not.toMatch(/const platformId =\s*resolvePlatformIdFromHeaders\(/)
	})

	it("falls back to the signing-in user's own platform before any default", () => {
		const userFallback = hook.indexOf("platformIdForAuthUser(db, session.userId)")
		const defaultFallback = hook.indexOf("DEFAULT_PLATFORM_ID")
		expect(userFallback).toBeGreaterThan(-1)
		expect(defaultFallback).toBeGreaterThan(-1)
		// Order matters: the user's real platform wins over the default.
		expect(userFallback).toBeLessThan(defaultFallback)
	})

	it("still stamps the session and re-points it at the platform user", () => {
		expect(hook).toContain("platformId,")
		expect(hook).toContain("userId: await ensurePlatformUserForAuthSession(db, globalProfileStore, {")
	})

	it("reads the fallback platform from the user row", () => {
		expect(source).toContain("async function platformIdForAuthUser(")
		expect(source).toMatch(
			/platformIdForAuthUser\([\s\S]*?select\(\{ platformId: users\.platformId \}\)[\s\S]*?where\(eq\(users\.id, userId\)\)/
		)
	})
})
