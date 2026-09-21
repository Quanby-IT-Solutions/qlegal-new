import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { loadManifest } from "./notarization-parity-manifest.mjs"
import { checkDrift, summarise } from "./notarization-parity-drift.mjs"

const MANIFEST = "docs/governance/notarization-parity-manifest.json"
const TODAY = "2026-09-22"

function codes(manifest) {
	return checkDrift(manifest, { today: TODAY }).map(issue => issue.code)
}

describe("notarization parity drift check", () => {
	it("passes on the committed manifest", async () => {
		const manifest = await loadManifest(MANIFEST)

		assert.deepEqual(checkDrift(manifest, { today: TODAY }), [])
	})

	it("catches a transition one client no longer owns", async () => {
		const manifest = await loadManifest(MANIFEST)
		manifest.transitions[0].mobileOwner = ""

		// The validator already refuses this as malformed, which is the point: the gate
		// reports the structural failure rather than silently passing a half-owned row.
		assert.ok(codes(manifest).includes("MISSING_MOBILE_OWNER"))
	})

	it("catches an action one client cannot offer", async () => {
		const manifest = await loadManifest(MANIFEST)
		const allowed = manifest.transitions.find(row => row.allowedActions.length > 0)
		const action = manifest.actions.find(row => row.id === allowed.allowedActions[0])
		// Structurally valid — the validator only requires the field to be non-empty on
		// actions it can see — but a whitespace owner is nobody.
		action.webOwner = "   "

		const found = codes(manifest)
		assert.ok(
			found.includes("ONE_SIDED_ACTION_ALLOWED") || found.includes("MISSING_ACTION_WEB_OWNER"),
			`expected a one-sided action failure, got ${JSON.stringify(found)}`
		)
	})

	it("fails an exception whose expiry has passed", async () => {
		const manifest = await loadManifest(MANIFEST)
		manifest.transitions[0].platformException = {
			surface: "mobile",
			reason: "Waiting on the native picker",
			expiresOn: "2026-01-01",
		}

		assert.ok(codes(manifest).includes("EXPIRED_PLATFORM_EXCEPTION"))
	})

	it("accepts an exception that is still in date", async () => {
		const manifest = await loadManifest(MANIFEST)
		manifest.transitions[0].platformException = {
			surface: "mobile",
			reason: "Waiting on the native picker",
			expiresOn: "2027-01-01",
		}

		assert.deepEqual(checkDrift(manifest, { today: TODAY }), [])
	})

	it("fails an exception nobody gave a reason for", async () => {
		const manifest = await loadManifest(MANIFEST)
		manifest.transitions[0].platformException = {
			surface: "mobile",
			reason: "  ",
			expiresOn: "2027-01-01",
		}

		assert.ok(codes(manifest).includes("UNREVIEWED_PLATFORM_EXCEPTION"))
	})

	it("fails a gap whose follow-up is a note rather than a ticket", async () => {
		const manifest = await loadManifest(MANIFEST)
		const gap = manifest.transitions.find(row => row.implementationStatus === "gap")
		gap.followUpTicket = "later"

		assert.ok(codes(manifest).includes("GAP_WITHOUT_TICKET"))
	})

	it("counts what it covered, so a passing run still says something", async () => {
		const census = summarise(await loadManifest(MANIFEST))

		assert.equal(census.transitions, census.implemented + census.gaps)
		assert.ok(census.actions > 0)
		assert.ok(census.refreshSources > 0)
		for (const [ticket] of census.openTickets) assert.match(ticket, /^NP[QRF]-\d+$/u)
	})
})
