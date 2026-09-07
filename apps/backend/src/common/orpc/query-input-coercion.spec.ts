import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * `WN-224` — typed inputs on GET routes.
 *
 * A GET carries its input as text. `awaitDoconchainSync: z.boolean()` therefore arrived as
 * the string `"true"`, failed input validation and answered 400 before the handler ran — so
 * the meeting card never learned that plotting was finished and offered `Plot Signature
 * Fields` forever, against a database that had recorded it correctly.
 */
describe("oRPC query input coercion", () => {
	const module = readFileSync(path.join(__dirname, "orpc.module.ts"), "utf8")

	it("registers the coercion plugin", () => {
		expect(module).toContain("plugins: [new ZodSmartCoercionPlugin()]")
	})

	it("imports the Zod 4 build, which is the one this workspace's schemas need", () => {
		// The package root is the Zod 3 build. It registers, inspects every request and
		// coerces nothing — silently, which is the whole trap: the 400s look unchanged and
		// the plugin looks installed.
		expect(module).toContain('from "@orpc/zod/zod4"')
		expect(module).not.toMatch(/from "@orpc\/zod"/)
	})

	it("keeps the response interceptor alongside it", () => {
		// The plugin is added to the same config object; dropping the interceptor here would
		// silently stop audit persistence.
		expect(module).toContain("sendResponseInterceptors: [persistAuditedOrpcResponse]")
	})
})
