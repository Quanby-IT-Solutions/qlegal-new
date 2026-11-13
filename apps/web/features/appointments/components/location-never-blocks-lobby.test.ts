import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * Pins that the REN lobby and the IEN gate never wait on location: the blocking component and
 * the readiness it fed are gone, and only the silent background capture remains.
 */
function read(name: string) {
	return readFileSync(join(__dirname, name), "utf8")
}

describe("location never blocks entering a session", () => {
	it("keeps no location gate in the REN lobby", () => {
		const source = read("appointment-lobby-content.tsx")
		expect(source).not.toContain("LobbyLocationBlocker")
		expect(source).not.toContain("geoOk")
		expect(source).not.toContain("locationOk")
		expect(source).not.toContain("Location verified")
		expect(source).not.toContain("Complete the location verification")
		expect(source).toContain("BackgroundLocationCapture")
	})

	it("keeps no location gate in the IEN presence gate", () => {
		const source = read("ien-presence-gate.tsx")
		expect(source).not.toContain("LobbyLocationBlocker")
		expect(source).not.toContain("lobbyLocationVerified")
		expect(source).not.toContain("Retry presence capture")
		expect(source).toContain("BackgroundLocationCapture")
	})

	it("keeps no location gate in guest prejoin or the commission hearing lobby", () => {
		expect(read("guest-meeting-prejoin-checks.tsx")).not.toContain("Location")
		const hearing = readFileSync(
			join(__dirname, "../../commission-hearing/components/commission-hearing-lobby-content.tsx"),
			"utf8"
		)
		expect(hearing).not.toContain("LobbyLocationBlocker")
		expect(hearing).not.toContain("geoOk")
	})
})
