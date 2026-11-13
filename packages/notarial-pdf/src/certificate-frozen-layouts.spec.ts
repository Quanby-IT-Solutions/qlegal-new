import { describe, expect, it } from "vitest"

import { composeResolvedNotarizedPdf } from "./compose-resolved-notarized-pdf.js"
import {
	composeFrozen,
	pageFingerprints,
	SNAPSHOT,
	VERIFY,
} from "./testing/certificate-fixtures.js"

/**
 * v10 and older certificate layouts are FROZEN.
 *
 * In-flight documents carry their layout version, and the overlay whites out
 * boxes at that version's coordinates on bytes that are already hashed. These
 * golden hashes pin the DRAWN output (every page's decoded content stream,
 * plus its size) of v6, v8, v9 and v10 so that adding v11 cannot change a
 * single operator of a pinned document. They were recorded from the commit
 * BEFORE v11 was introduced (746458f). If one fails, a pinned layout moved.
 *
 * Fixture people are fake. No secrets, no storage.
 */

/** Recorded at 746458f, before v11 existed. */
const FROZEN_GOLDEN: Record<string, string[]> = {
	"v6 jurat 1": ["595x842:b8bc2e0330a9f177", "595x842:6e4b64e1b9f2e489"],
	"v8 ack 2": ["595x842:b8bc2e0330a9f177", "595x842:3ae763e2df976ac5"],
	"v9 jurat 1": ["595x842:b8bc2e0330a9f177", "595x842:7b3cc17c9a9c22eb"],
	"v9 ack 1": ["595x842:b8bc2e0330a9f177", "595x842:e06bd429b33973ba"],
	"v10 jurat 1": ["595x842:088b43dae186f15c", "595x842:a287ce917dfc446d"],
	"v10 jurat 3": ["595x842:7277a02d0ae27832", "595x842:d1486c345538f2bd"],
	"v10 ack 2": ["595x842:71ff17085b887b6f", "595x842:0846713fb0b49ab2"],
	"resolved v9 jurat 1": ["595x842:b8bc2e0330a9f177", "595x842:1e741c68fd2d1eec"],
	"resolved v10 jurat 1": ["595x842:b8bc2e0330a9f177", "595x842:a2958388608236fd"],
}

type FrozenCase = [string, number, "JURAT" | "ACKNOWLEDGMENT", string[], boolean]

const COMPOSED: FrozenCase[] = [
	["v6 jurat 1", 6, "JURAT", ["Grace Hopper"], false],
	["v8 ack 2", 8, "ACKNOWLEDGMENT", ["Grace Hopper", "Alan Turing"], false],
	["v9 jurat 1", 9, "JURAT", ["Grace Hopper"], false],
	["v9 ack 1", 9, "ACKNOWLEDGMENT", ["Grace Hopper"], false],
	["v10 jurat 1", 10, "JURAT", ["Grace Hopper"], true],
	["v10 jurat 3", 10, "JURAT", ["Grace Hopper", "Alan Turing", "Edsger Dijkstra"], true],
	["v10 ack 2", 10, "ACKNOWLEDGMENT", ["Grace Hopper", "Alan Turing"], true],
]

describe("frozen certificate layouts (v6, v8, v9, v10 render byte-for-byte as before v11)", () => {
	it.each(COMPOSED)(
		"%s composes to the recorded operators",
		async (name, version, clause, signers, frame) => {
			const { bytes } = await composeFrozen(version, clause, signers, frame)
			expect(await pageFingerprints(bytes)).toEqual(FROZEN_GOLDEN[name])
		}
	)

	it.each([9, 10])("v%i resolves (the act overlay) to the recorded operators", async version => {
		const { bytes, certificatePages, layout } = await composeFrozen(
			version,
			"JURAT",
			["Grace Hopper"],
			false
		)
		const resolved = await composeResolvedNotarizedPdf({
			merged: bytes,
			snapshot: SNAPSHOT,
			code: "7F3KM9D2BX",
			verifyBaseUrl: VERIFY,
			certificatePages,
			layoutVersion: layout.version,
			signerCount: 1,
			notarialLayout: "AFFIDAVIT_JURAT",
			pageFrame: "qsign-reference",
		})
		expect(await pageFingerprints(resolved.bytes)).toEqual(
			FROZEN_GOLDEN[`resolved v${version} jurat 1`]
		)
	})
})
