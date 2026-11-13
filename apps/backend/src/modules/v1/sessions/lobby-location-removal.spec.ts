import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Source pins for the removal of location as a blocker. Location is still collected in the
 * background (the verify, presence and anchor endpoints stay), but no join, signing or invite
 * path may refuse a user because of it. Only the client upload check blocks.
 */
function read(rel: string) {
	return readFileSync(join(__dirname, rel), "utf8")
}

describe("location never blocks joining, signing or sending links (server)", () => {
	it("has no recent-location requirement left in the session join-token mints", () => {
		const source = read("sessions.service.ts")
		expect(source).not.toContain("assertRecentAllowedLocation")
		expect(source).not.toContain("hasRecentAllowedLocationAudit")
		expect(source).not.toContain("Location not verified")
	})

	it("does not ask for a lobby location audit when joining a commission hearing", () => {
		const source = read("../commission-hearings/commission-hearings.service.ts")
		expect(source).not.toContain("hasRecentAllowedLocationAudit")
		expect(source).not.toContain("location-verification.service")
		// Liveness is still enforced.
		expect(source).toContain("Complete today's liveness check before joining the hearing.")
	})

	it("keeps the audit-lookup helper used only to record the verified flag, never to refuse", () => {
		const source = read("session-presence.service.ts")
		expect(source).not.toContain("Verify your location before")
		expect(source).not.toContain('"location_missing"')
		expect(source).not.toContain("hasFreshEnpPresenceAnchor")
		expect(source).not.toContain("enp_location_missing")
		expect(source).not.toContain("anchorFresh")
		// Both capture endpoints stay.
		expect(source).toContain("async capturePresence(")
		expect(source).toContain("async captureEnpAnchor(")
	})

	it("has no location or anchor wording in the signing and invite errors", () => {
		for (const rel of [
			"meeting-signers.service.ts",
			"meeting-enb-signing.service.ts",
			"../ien-attestation/ien-attestation.service.ts",
			"../quicksign/quicksign.service.ts",
		]) {
			const source = read(rel)
			expect(source).not.toContain("presence check near the ENP")
			expect(source).not.toContain("location check near the ENP")
			expect(source).not.toContain("Set the ENP signing location")
			expect(source).not.toContain("hasFreshEnpPresenceAnchor")
			expect(source).not.toContain("assertFreshEnpPresenceAnchor")
		}
	})

	it("resolves registry and jurat locations only through the shared resolver", () => {
		for (const rel of [
			"../registry/lib/resolve-notarization-location.ts",
			"../../../services/doconchain/lib/resolve-doconchain-jurat-stamp-context.ts",
		]) {
			const source = read(rel)
			expect(source).toContain("resolve-party-location")
			expect(source).not.toContain('"session_location_verify"')
		}
	})
})
