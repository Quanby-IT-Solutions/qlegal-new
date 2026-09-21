import assert from "node:assert/strict"
import { mkdtemp, readFile, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"

import { buildMatrix, renderMatrix } from "./build-notarization-parity-matrix.mjs"
import { loadManifest, validateManifest } from "./notarization-parity-manifest.mjs"

function manifestFixture() {
	return {
		version: 1,
		ticket: "NPF-2",
		journeyOrder: ["review", "payment"],
		entryContexts: [],
		actions: [],
		refreshSources: [],
		transitions: [
			{
				id: "review.open",
				domain: "review",
				serverStates: ["open"],
				clientState: "finding_notary",
				contractOwner: "packages/contracts/review.ts",
				serverOwner: "apps/backend/review.ts",
				serverPredicate: "review.status === open",
				routes: ["GET /reviews"],
				allowedActions: ["refresh"],
				blockedActions: ["pay"],
				webOwner: "apps/web/review.tsx",
				mobileOwner: "apps/mobile/review.dart",
				refreshTriggers: ["review_updated"],
				resumeTarget: "/documents",
				recovery: "Refresh the request.",
				platformException: null,
			},
			{
				id: "payment.succeeded",
				domain: "payment",
				serverStates: ["succeeded"],
				clientState: "paid",
				contractOwner: "packages/contracts/payment.ts",
				serverOwner: "apps/backend/payment.ts",
				serverPredicate: "payment.status === succeeded",
				routes: ["GET /payments"],
				allowedActions: ["view_receipt"],
				blockedActions: [],
				webOwner: "apps/web/payment.tsx",
				mobileOwner: "apps/mobile/payment.dart",
				refreshTriggers: ["payment_updated"],
				resumeTarget: "/appointments",
				recovery: "Open the receipt from server state.",
				platformException: null,
			},
		],
	}
}

describe("notarization parity matrix generation", () => {
	it("renders deterministically in journey order", () => {
		const manifest = manifestFixture()

		const first = renderMatrix(manifest)
		const second = renderMatrix(manifest)

		assert.equal(first, second)
		assert.ok(first.indexOf("review.open") < first.indexOf("payment.succeeded"))
	})

	it("does not overwrite the matrix when validation fails", async () => {
		const root = await mkdtemp(join(tmpdir(), "notarization-parity-"))
		const manifestPath = join(root, "manifest.json")
		const outputPath = join(root, "matrix.md")
		await writeFile(manifestPath, JSON.stringify({ transitions: [] }))
		await writeFile(outputPath, "sentinel")

		await assert.rejects(buildMatrix({ manifestPath, outputPath }))
		assert.equal(await readFile(outputPath, "utf8"), "sentinel")
	})
})

describe("the committed notarization parity artefacts", () => {
	it("validates and regenerates byte-for-byte", async () => {
		const manifest = await loadManifest("docs/governance/notarization-parity-manifest.json")

		assert.deepEqual(validateManifest(manifest), [])
		assert.equal(
			renderMatrix(manifest),
			await readFile("docs/governance/notarization-parity-state-matrix.md", "utf8")
		)
	})

	it("gives every declared parity gap a follow-up ticket in the NPR epic", async () => {
		const manifest = await loadManifest("docs/governance/notarization-parity-manifest.json")

		const gaps = manifest.transitions.filter(row => row.implementationStatus === "gap")
		assert.ok(gaps.length > 0)
		for (const gap of gaps) assert.match(gap.followUpTicket, /^NP[RF]-\d+$/u)
	})

	it("leaves no action or refresh source unreferenced by a transition", async () => {
		const manifest = await loadManifest("docs/governance/notarization-parity-manifest.json")

		const referencedActions = new Set(
			manifest.transitions.flatMap(row => [...row.allowedActions, ...row.blockedActions])
		)
		const referencedTriggers = new Set(manifest.transitions.flatMap(row => row.refreshTriggers))

		assert.deepEqual(
			manifest.actions.map(row => row.id).filter(id => !referencedActions.has(id)),
			[]
		)
		assert.deepEqual(
			manifest.refreshSources.map(row => row.id).filter(id => !referencedTriggers.has(id)),
			[]
		)
	})
})
