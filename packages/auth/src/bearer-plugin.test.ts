import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { bearer } from "better-auth/plugins"
import { describe, expect, it } from "vitest"

const source = readFileSync(fileURLToPath(new URL("./config.ts", import.meta.url)), "utf8").replace(
	/\r\n/g,
	"\n"
)

describe("bearer-token authentication for the mobile app", () => {
	it("builds the plugin the config registers", () => {
		expect(bearer({ requireSignature: false }).id).toBe("bearer")
	})

	it("is registered with requireSignature false, alongside the existing plugins", () => {
		expect(source).toMatch(/import \{[^}]*\bbearer\b[^}]*\} from "better-auth\/plugins"/)
		expect(source).toContain("bearer({ requireSignature: false })")
		expect(source).toContain("authCookieCleanupPlugin()")
		expect(source).toContain("emailOTP({")
		expect(source).toMatch(/deliberate, recorded decision/)
	})
})
