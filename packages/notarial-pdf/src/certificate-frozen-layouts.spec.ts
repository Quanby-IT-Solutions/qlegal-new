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
 * BEFORE v11 was introduced. The v9 rows come from 746458f; the v10 rows come
 * from 4759584 (QUA-562: 746458f moved v10's logos and SC box, and v10 is
 * frozen at what 4759584 drew, so they were re-recorded from that commit with
 * no document-page stamp and the registration frame). If one fails, a pinned
 * layout moved.
 *
 * Re-recorded when the shared QR drawer (stamp-verification.ts drawQrCode)
 * switched from one rectangle per dark module to one merged vector path in pure
 * black. Only the QR operators differ: the layout coordinates and the visible
 * QR bounds are unchanged. The first (original-document) page hash of each pair
 * is untouched, except resolved v10, whose document page carries the card QR.
 * The v6-v10 rows were checked by recording them from the parent commit first:
 * that reproduced the old hashes exactly.
 *
 * Fixture people are fake. No secrets, no storage.
 */

/** v6/v8/v9 recorded at 746458f; v10 recorded at 4759584. */
const FROZEN_GOLDEN: Record<string, string[]> = {
	"v6 jurat 1": ["595x842:b8bc2e0330a9f177", "595x842:27b66c4562f844be"],
	"v8 ack 2": ["595x842:b8bc2e0330a9f177", "595x842:0f9df12ba3964b1b"],
	"v9 jurat 1": ["595x842:b8bc2e0330a9f177", "595x842:074de8bb94d71800"],
	"v9 ack 1": ["595x842:b8bc2e0330a9f177", "595x842:ec9d1b5d1dbb7924"],
	"v10 jurat 1": ["595x842:b8bc2e0330a9f177", "595x842:c2dbeebf2ba0845d"],
	"v10 jurat 3": ["595x842:b8bc2e0330a9f177", "595x842:54135cfb6d4e5c1d"],
	"v10 ack 2": ["595x842:b8bc2e0330a9f177", "595x842:711a0f14aa1cc57a"],
	"resolved v9 jurat 1": ["595x842:b8bc2e0330a9f177", "595x842:2a26d51e54aa7d28"],
	"resolved v10 jurat 1": ["595x842:23d73b38bf40e905", "595x842:cec242ae2b266484"],
}

type FrozenCase = [string, number, "JURAT" | "ACKNOWLEDGMENT", string[], boolean]

const COMPOSED: FrozenCase[] = [
	["v6 jurat 1", 6, "JURAT", ["Grace Hopper"], false],
	["v8 ack 2", 8, "ACKNOWLEDGMENT", ["Grace Hopper", "Alan Turing"], false],
	["v9 jurat 1", 9, "JURAT", ["Grace Hopper"], false],
	["v9 ack 1", 9, "ACKNOWLEDGMENT", ["Grace Hopper"], false],
	["v10 jurat 1", 10, "JURAT", ["Grace Hopper"], false],
	["v10 jurat 3", 10, "JURAT", ["Grace Hopper", "Alan Turing", "Edsger Dijkstra"], false],
	["v10 ack 2", 10, "ACKNOWLEDGMENT", ["Grace Hopper", "Alan Turing"], false],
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
			// v10 resolves with the registration frame, as it did at 4759584.
			...(version === 10 ? {} : { pageFrame: "qsign-reference" as const }),
		})
		expect(await pageFingerprints(resolved.bytes)).toEqual(
			FROZEN_GOLDEN[`resolved v${version} jurat 1`]
		)
	})
})
