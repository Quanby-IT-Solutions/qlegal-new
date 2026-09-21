import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { validateManifest } from "./notarization-parity-manifest.mjs"

const domains = [
	"review",
	"offer",
	"payment",
	"appointment",
	"session",
	"signing",
	"delivery",
	"ctc",
	"void",
	"rating",
]

function transition(domain, id = `${domain}.known`) {
	return {
		id,
		domain,
		serverStates: ["known"],
		clientState: "known",
		contractOwner: "packages/contracts/src/index.ts",
		serverOwner: "apps/backend/src/app.module.ts",
		serverPredicate: "apps/backend/src/app.module.ts#known",
		routes: ["GET /known"],
		allowedActions: ["refresh"],
		blockedActions: [],
		webOwner: "apps/web/app/layout.tsx",
		mobileOwner: "apps/mobile/lib/main.dart",
		refreshTriggers: ["manual_refresh"],
		resumeTarget: "/known",
		recovery: "Refresh from the server.",
		implementationStatus: "implemented",
		followUpTicket: null,
		platformException: null,
	}
}

function unknownTransition(domain) {
	return {
		...transition(domain, `${domain}.unknown`),
		serverStates: ["*"],
		clientState: "unavailable_refresh",
		allowedActions: ["refresh"],
		blockedActions: ["continue_as_success"],
		recovery: "Refresh; if the state remains unknown, show an unavailable state.",
	}
}

function validManifest() {
	return {
		version: 1,
		ticket: "NPF-2",
		journeyOrder: domains,
		actions: [
			{
				id: "refresh",
				contractOwner: "packages/contracts/src/index.ts",
				serverOwner: "apps/backend/src/app.module.ts",
				serverPredicate: "apps/backend/src/app.module.ts#refresh",
				routes: ["GET /known"],
				webOwner: "apps/web/app/layout.tsx",
				mobileOwner: "apps/mobile/lib/main.dart",
			},
		],
		refreshSources: [
			{
				id: "manual_refresh",
				kind: "query",
				invalidatesDomains: domains,
				resumeTarget: "/known",
				sourceOwner: "packages/contracts/src/index.ts",
			},
		],
		entryContexts: [
			{
				id: "marketplace",
				authorization: "Authenticated client with verified KYC.",
				payloadRule: "No forced ENP or document type.",
				contractOwner: "packages/contracts/src/index.ts",
				serverOwner: "apps/backend/src/app.module.ts",
				webOwner: "apps/web/app/layout.tsx",
				mobileOwner: "apps/mobile/lib/main.dart",
			},
			{
				id: "direct_enp",
				authorization: "Authenticated client with a valid ENP invitation.",
				payloadRule: "Invitation constrains the ENP target.",
				contractOwner: "packages/contracts/src/index.ts",
				serverOwner: "apps/backend/src/app.module.ts",
				webOwner: "apps/web/app/layout.tsx",
				mobileOwner: "apps/mobile/lib/main.dart",
			},
			{
				id: "firm_restricted",
				authorization: "Authenticated firm client.",
				payloadRule: "Server limits eligible ENPs to the firm.",
				contractOwner: "packages/contracts/src/index.ts",
				serverOwner: "apps/backend/src/app.module.ts",
				webOwner: "apps/web/app/layout.tsx",
				mobileOwner: "apps/mobile/lib/main.dart",
			},
		],
		transitions: domains.flatMap(domain => [transition(domain), unknownTransition(domain)]),
	}
}

function issueCodes(manifest) {
	return validateManifest(manifest).map(issue => issue.code)
}

describe("notarization parity manifest validation", () => {
	it("accepts multiple routes that produce one client outcome", () => {
		const manifest = validManifest()
		manifest.transitions[0].routes = ["GET /first", "POST /second"]

		assert.deepEqual(validateManifest(manifest), [])
	})

	it("rejects duplicate transition identifiers", () => {
		const manifest = validManifest()
		manifest.transitions[1].id = manifest.transitions[0].id

		assert.ok(issueCodes(manifest).includes("DUPLICATE_TRANSITION_ID"))
	})

	it("rejects empty server predicates", () => {
		const manifest = validManifest()
		manifest.transitions[0].serverPredicate = ""

		assert.ok(issueCodes(manifest).includes("EMPTY_SERVER_PREDICATE"))
	})

	it("rejects transitions without both client owners", () => {
		const manifest = validManifest()
		manifest.transitions[0].webOwner = ""
		manifest.transitions[1].mobileOwner = ""

		const codes = issueCodes(manifest)
		assert.ok(codes.includes("MISSING_WEB_OWNER"))
		assert.ok(codes.includes("MISSING_MOBILE_OWNER"))
	})

	it("rejects allowed actions without an owner definition", () => {
		const manifest = validManifest()
		manifest.transitions[0].allowedActions = ["missing_action"]

		assert.ok(issueCodes(manifest).includes("UNKNOWN_ACTION_OWNER"))
	})

	it("requires every action to name its server predicate and all four owners", () => {
		const manifest = validManifest()
		manifest.actions[0].serverPredicate = ""
		manifest.actions[0].contractOwner = ""
		manifest.actions[0].serverOwner = ""
		manifest.actions[0].webOwner = ""
		manifest.actions[0].mobileOwner = ""

		const codes = issueCodes(manifest)
		assert.ok(codes.includes("EMPTY_ACTION_SERVER_PREDICATE"))
		assert.ok(codes.includes("MISSING_ACTION_CONTRACT_OWNER"))
		assert.ok(codes.includes("MISSING_ACTION_SERVER_OWNER"))
		assert.ok(codes.includes("MISSING_ACTION_WEB_OWNER"))
		assert.ok(codes.includes("MISSING_ACTION_MOBILE_OWNER"))
	})

	it("requires marketplace, direct ENP, and firm-restricted entry contexts", () => {
		const manifest = validManifest()
		manifest.entryContexts = manifest.entryContexts.filter(row => row.id === "marketplace")

		const codes = issueCodes(manifest)
		assert.ok(codes.includes("MISSING_DIRECT_ENP_ENTRY_CONTEXT"))
		assert.ok(codes.includes("MISSING_FIRM_RESTRICTED_ENTRY_CONTEXT"))
	})

	it("rejects malformed platform exceptions", () => {
		const manifest = validManifest()
		manifest.transitions[0].platformException = {
			surface: "desktop",
			reason: "Temporary difference.",
			expiresOn: "22-09-2026",
		}

		const codes = issueCodes(manifest)
		assert.ok(codes.includes("INVALID_EXCEPTION_SURFACE"))
		assert.ok(codes.includes("INVALID_EXCEPTION_DATE"))
	})

	it("requires every declared implementation gap to name its follow-up ticket", () => {
		const manifest = validManifest()
		manifest.transitions[0].implementationStatus = "gap"
		manifest.transitions[0].followUpTicket = null

		assert.ok(issueCodes(manifest).includes("MISSING_GAP_FOLLOW_UP_TICKET"))
	})

	it("requires an honest unknown-state fallback for every domain", () => {
		const manifest = validManifest()
		manifest.transitions = manifest.transitions.filter(row => row.id !== "session.unknown")
		manifest.transitions.find(row => row.id === "payment.unknown").clientState = "succeeded"

		const codes = issueCodes(manifest)
		assert.ok(codes.includes("MISSING_UNKNOWN_FALLBACK"))
		assert.ok(codes.includes("UNKNOWN_FALLBACK_MAPS_TO_SUCCESS"))
	})

	it("rejects refresh sources without resume targets", () => {
		const manifest = validManifest()
		manifest.refreshSources[0].resumeTarget = ""
		manifest.refreshSources[0].invalidatesDomains = []

		const codes = issueCodes(manifest)
		assert.ok(codes.includes("MISSING_REFRESH_RESUME_TARGET"))
		assert.ok(codes.includes("MISSING_REFRESH_INVALIDATION"))
	})
})
