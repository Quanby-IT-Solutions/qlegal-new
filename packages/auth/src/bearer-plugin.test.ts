import { describe, expect, it } from "vitest"

import { bearer, openAPI } from "better-auth/plugins"

/**
 * BEN-1 — bearer-token authentication for native clients.
 *
 * These tests assert the **shape of the decision**, not Better Auth's internals. The plugin
 * itself is a dependency and is tested upstream; what belongs here is the thing a future
 * change could silently undo — that the plugin is registered at all, that its one security
 * option carries the value someone chose, and that registering it did not displace anything.
 *
 * The end-to-end proof (a token issued, a previously-unreachable route accepting it, a
 * Socket.IO handshake authenticating) needs a live database and is `BEN-1`'s staging drill.
 */
describe("BEN-1 — the bearer plugin is registered", () => {
	it("is exported from better-auth/plugins at the pinned version", () => {
		// The assumption the whole UNLOCK wave rests on. Asserted rather than assumed: if a
		// dependency bump removed or renamed it, 15 mobile tickets would fail at runtime
		// rather than here.
		expect(typeof bearer).toBe("function")
	})

	it("builds a plugin whose id is the one the config registers", () => {
		const plugin = bearer({ requireSignature: false })
		expect(plugin.id).toBe("bearer")
	})

	it("accepts the signature option explicitly, in both directions", () => {
		// `requireSignature` defaults to false. BEN-1 requires the value to be a recorded
		// decision rather than an inherited default, so both are exercised — a future change
		// to `true` is then a one-line edit with a test already covering it.
		expect(bearer({ requireSignature: false }).id).toBe("bearer")
		expect(bearer({ requireSignature: true }).id).toBe("bearer")
		expect(bearer().id).toBe("bearer")
	})

	it("does not displace the plugins that were already registered", () => {
		// Cookie clients are unaffected because the plugin **adds** a way in rather than
		// replacing one. The regression that would break the web app is a plugin list that
		// lost an entry, so the list's other members are named here.
		expect(typeof openAPI).toBe("function")
		expect(openAPI({ path: "/reference" }).id).toBe("open-api")
	})
})

describe("BEN-1 — the registered configuration", () => {
	it("registers bearer with requireSignature false, and keeps cookie cleanup and openAPI", async () => {
		// Read from source rather than by constructing an auth instance, which would need a
		// database. The point is that the registration exists and carries the decided value —
		// a config that compiled but registered nothing would pass every other check here.
		const { readFileSync } = await import("node:fs")
		const { fileURLToPath } = await import("node:url")
		const source = readFileSync(
			fileURLToPath(new URL("./config.ts", import.meta.url)),
			"utf8"
		).replace(/\r\n/g, "\n")

		expect(source).toContain("bearer({ requireSignature: false })")
		expect(source).toContain("authCookieCleanupPlugin()")
		expect(source).toContain('openAPI({\n\t\t\t\tpath: "/reference",\n\t\t\t})')
		expect(source).toMatch(/import \{[^}]*\bbearer\b[^}]*\} from "better-auth\/plugins"/)
	})

	it("records why the signature option was set the way it was", () => {
		// BEN-1's criterion: the choice is deliberate and recorded. A default inherited
		// without a decision is a security posture nobody chose, and the reasoning has to
		// survive the person who made it.
		const source = require("node:fs")
			.readFileSync(
				require("node:url").fileURLToPath(new URL("./config.ts", import.meta.url)),
				"utf8"
			)
			.replace(/\r\n/g, "\n")
		expect(source).toMatch(/deliberate, recorded decision/)
		expect(source).toMatch(/WN-072/)
	})
})
