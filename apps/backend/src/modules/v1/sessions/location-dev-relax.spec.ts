import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * The local location bypass, and the two guards that keep it local.
 *
 * `SESSION_DEV_RELAX_LOCATION` relaxes a compliance gate — RON requires the parties to be
 * in the jurisdiction — so the properties asserted here are the ones a later edit could
 * quietly drop, turning a developer convenience into a production hole.
 */
describe("SESSION_DEV_RELAX_LOCATION", () => {
	const service = readFileSync(
		path.join(__dirname, "location-verification.service.ts"),
		"utf8"
	)

	it("is guarded by NODE_ENV as well as the flag, everywhere it is read", () => {
		const reads = service.match(/env\.SESSION_DEV_RELAX_LOCATION/g) ?? []
		const guarded =
			service.match(
				/env\.NODE_ENV === "development" && env\.SESSION_DEV_RELAX_LOCATION === "true"/g
			) ?? []
		expect(reads.length).toBeGreaterThan(0)
		// A read that is not part of the paired guard is a bypass that a stray env var alone
		// could switch on in a deployed environment.
		expect(guarded).toHaveLength(reads.length)
	})

	it("relaxes the endpoint the lobby calls, not only the token gate", () => {
		// The gap this closed: the token mint was relaxed while `verifyLocation` still ran
		// the full battery of provider lookups whose answer was being ignored downstream.
		expect(service).toContain("LOCATION_DEV_RELAXED")
		expect(service).toContain("reason: \"in_philippines\"")
	})

	it("still asserts appointment access before relaxing anything", () => {
		// Access control is not the thing being relaxed; a developer on the wrong appointment
		// should be told so.
		const assertAt = service.indexOf("await this.assertAppointmentAccess")
		const relaxAt = service.indexOf("LOCATION_DEV_RELAXED")
		expect(assertAt).toBeGreaterThan(-1)
		expect(relaxAt).toBeGreaterThan(assertAt)
	})

	it("writes no audit row for a relaxed verification", () => {
		// A synthetic "allowed, in PH" row would be a false entry in a trail that exists to
		// be believed. The relaxed branch returns before any `emitAudit` call.
		const relaxBranch = service.slice(
			service.indexOf("LOCATION_DEV_RELAXED"),
			service.indexOf("const { latitude, longitude, accuracyMeters, appointmentId } = input")
		)
		expect(relaxBranch).not.toContain("emitAudit")
	})
})
