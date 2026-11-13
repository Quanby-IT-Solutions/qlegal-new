import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Source pins for the lobby location removal: guest-invite joins and commission hearing joins no
 * longer require a recent allowed lobby location audit. Party joins (REN lobby), presence capture
 * and the ENP anchor still do, pending the owner's answer on the data they feed (see the ops doc).
 */
function read(rel: string) {
	return readFileSync(join(__dirname, rel), "utf8")
}

function methodBody(source: string, startMarker: string, endMarker: string) {
	const start = source.indexOf(startMarker)
	const end = source.indexOf(endMarker, start + 1)
	expect(start).toBeGreaterThan(-1)
	expect(end).toBeGreaterThan(start)
	return source.slice(start, end)
}

describe("lobby location removal (server)", () => {
	it("does not ask for a lobby location audit when a guest invitee joins", () => {
		const body = methodBody(
			read("sessions.service.ts"),
			"async issueGuestJoinToken(",
			"private async assertRecentAllowedLocation("
		)
		expect(body).not.toContain("assertRecentAllowedLocation")
		expect(body).not.toContain("hasRecentAllowedLocationAudit")
	})

	it("does not ask for a lobby location audit when joining a commission hearing", () => {
		const source = read("../commission-hearings/commission-hearings.service.ts")
		expect(source).not.toContain("hasRecentAllowedLocationAudit")
		expect(source).not.toContain("location-verification.service")
		// Liveness is still enforced.
		expect(source).toContain("Complete today's liveness check before joining the hearing.")
	})
})
