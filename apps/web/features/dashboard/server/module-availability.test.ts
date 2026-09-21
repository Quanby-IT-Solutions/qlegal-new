import { describe, expect, it } from "vitest"

import { resolveModuleAvailability } from "./module-availability"

const profile = (over: Record<string, unknown> = {}) =>
	({ appointmentsModuleEnabled: true, ...over }) as never

describe("resolveModuleAvailability", () => {
	it("is enabled when the flag is explicitly true", () => {
		expect(resolveModuleAvailability(profile(), "appointmentsModuleEnabled")).toBe("enabled")
	})

	it("is paused only when the flag is explicitly false", () => {
		expect(
			resolveModuleAvailability(profile({ appointmentsModuleEnabled: false }), "appointmentsModuleEnabled")
		).toBe("paused")
	})

	it("is unknown when the profile could not be loaded at all", () => {
		// The reported bug: a backend hiccup made loadSessionBootstrap return null and
		// the page announced accreditation-pending, which is a claim about regulators.
		expect(resolveModuleAvailability(null, "appointmentsModuleEnabled")).toBe("unknown")
		expect(resolveModuleAvailability(undefined, "appointmentsModuleEnabled")).toBe("unknown")
	})

	it("is unknown when the flag itself is missing from the payload", () => {
		expect(resolveModuleAvailability(profile({ appointmentsModuleEnabled: undefined }), "appointmentsModuleEnabled")).toBe("unknown")
	})

	it("never reports paused for a truthy-but-not-true value", () => {
		expect(
			resolveModuleAvailability(profile({ appointmentsModuleEnabled: "yes" }), "appointmentsModuleEnabled")
		).toBe("unknown")
	})
})
