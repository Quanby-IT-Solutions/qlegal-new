/**
 * One affiant vs several: the certificate's singular, gender-neutral wording.
 *
 * `signerCount: 1` prints "the person named below" / "the same person"; any
 * other count (or none) prints the plural text byte for byte as before. Only
 * v11 (every new composition) passes the count; v7-v10 are frozen and stay
 * plural (`certificate-frozen-layouts.spec.ts` pins their bytes).
 */

import { describe, expect, it } from "vitest"

import {
	CERTIFICATE_CLAUSE_KEYS,
	certificateClause,
	certificateClauseSections,
	type ClauseSegment,
} from "@repo/qsign-contracts/jurat-layout"

import { composeAndResolve } from "./testing/certificate-fixtures.js"
import { measurePdfStyleAllPages } from "./testing/pdf-style.js"

const BASE = { date: "1st day of May, 2026", totalPages: 3, parcels: 2 }
const text = (paragraphs: ClauseSegment[][]) =>
	paragraphs.map(paragraph => paragraph.map(segment => segment.text).join(""))

/** The plural sentences as printed before the change (legal sign-off baseline). */
const PLURAL = {
	ackOpening:
		"BEFORE ME, an Electronic Notary Public in the Philippines, the persons named below appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this 1st day of May, 2026, showing the competent evidence of identity stated beside their names.",
	ackKnown:
		"They are known to me to be the same persons who executed the foregoing instrument and acknowledged that the same is their free act and voluntary deed.",
	witnessing:
		"BEFORE ME, an Electronic Notary Public in the Philippines, this 1st day of May, 2026, the persons named below appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, presented the competent evidence of identity stated beside their names, and signed the foregoing electronic document in my full view.",
	v8Opening:
		"BEFORE ME, an Electronic Notary Public in the Philippines, the following persons appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this 1st day of May, 2026:",
}
const SINGULAR = {
	ackOpening:
		"BEFORE ME, an Electronic Notary Public in the Philippines, the person named below appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this 1st day of May, 2026, showing the competent evidence of identity stated beside the name.",
	ackKnown:
		"The affiant is known to me to be the same person who executed the foregoing instrument and acknowledged that the same is their free act and voluntary deed.",
	witnessing:
		"BEFORE ME, an Electronic Notary Public in the Philippines, this 1st day of May, 2026, the person named below appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, presented the competent evidence of identity stated beside the name, and signed the foregoing electronic document in my full view.",
	v8Opening:
		"BEFORE ME, an Electronic Notary Public in the Philippines, the following person appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this 1st day of May, 2026:",
}

describe("certificate wording by signer count", () => {
	describe.each(CERTIFICATE_CLAUSE_KEYS)("%s", clause => {
		it.each([2, 3, 6, 0])("%i signers: the plural text, unchanged", signerCount => {
			expect(certificateClause(clause, { ...BASE, signerCount })).toEqual(
				certificateClause(clause, BASE)
			)
			expect(certificateClauseSections(clause, { ...BASE, signerCount })).toEqual(
				certificateClauseSections(clause, BASE)
			)
		})
	})

	it("plural sentences are byte-identical to the previous wording", () => {
		for (const clause of ["ACKNOWLEDGMENT", "ACKNOWLEDGMENT_LAND"] as const) {
			const [opening, known] = text(certificateClause(clause, BASE).paragraphs)
			expect(opening).toBe(PLURAL.ackOpening)
			expect(known!.startsWith(PLURAL.ackKnown)).toBe(true)
			const sections = certificateClauseSections(clause, BASE)
			expect(text(sections.opening)).toEqual([PLURAL.v8Opening])
			expect(text(sections.closing)[0]!.startsWith(PLURAL.ackKnown)).toBe(true)
		}
		expect(text(certificateClause("SIGNATURE_WITNESSING", BASE).paragraphs)[0]).toBe(
			PLURAL.witnessing
		)
	})

	it("one signer: acknowledgment (plain and land) in the singular", () => {
		for (const clause of ["ACKNOWLEDGMENT", "ACKNOWLEDGMENT_LAND"] as const) {
			const one = { ...BASE, signerCount: 1 }
			const [opening, known, inWitness] = text(certificateClause(clause, one).paragraphs)
			const [, pluralKnown, pluralWitness] = text(certificateClause(clause, BASE).paragraphs)
			expect(opening).toBe(SINGULAR.ackOpening)
			expect(known!.startsWith(SINGULAR.ackKnown)).toBe(true)
			// The rest of the paragraph (pages, parties, seal, parcels) is unchanged.
			expect(known!.slice(SINGULAR.ackKnown.length)).toBe(
				pluralKnown!.slice(PLURAL.ackKnown.length)
			)
			expect(inWitness).toBe(pluralWitness)
			const sections = certificateClauseSections(clause, one)
			expect(text(sections.opening)).toEqual([SINGULAR.v8Opening])
			expect(text(sections.closing)[0]!.startsWith(SINGULAR.ackKnown)).toBe(true)
		}
	})

	it("one signer: signature witnessing and the shared v8+ opening in the singular", () => {
		const one = { ...BASE, signerCount: 1 }
		expect(text(certificateClause("SIGNATURE_WITNESSING", one).paragraphs)[0]).toBe(
			SINGULAR.witnessing
		)
		for (const clause of ["OATH_AFFIRMATION", "SIGNATURE_WITNESSING"] as const) {
			const sections = certificateClauseSections(clause, one)
			expect(text(sections.opening)).toEqual([SINGULAR.v8Opening])
			// Their closings already say "The affiant": unchanged.
			expect(sections.closing).toEqual(certificateClauseSections(clause, BASE).closing)
		}
	})

	it.each(["JURAT", "COPY_CERTIFICATION"] as const)(
		"one signer: %s is already singular and does not change",
		clause => {
			const one = { ...BASE, signerCount: 1 }
			expect(certificateClause(clause, one)).toEqual(certificateClause(clause, BASE))
			expect(certificateClauseSections(clause, one)).toEqual(
				certificateClauseSections(clause, BASE)
			)
		}
	)

	it("one signer: oath (v7) is already singular and does not change", () => {
		expect(certificateClause("OATH_AFFIRMATION", { ...BASE, signerCount: 1 })).toEqual(
			certificateClause("OATH_AFFIRMATION", BASE)
		)
	})
})

describe("v11 certificate render by signer count (composed and sealed)", () => {
	const pageText = async (bytes: Uint8Array) =>
		(await measurePdfStyleAllPages(bytes))[1]!.runs
			.map(run => run.text)
			.join(" ")
			.replace(/\s+/g, " ")

	it.each([
		["ACKNOWLEDGMENT", "DEED_OF_SALE_ACKNOWLEDGMENT"],
		["SIGNATURE_WITNESSING", "SIGNATURE_WITNESSING"],
	] as const)("%s: one signer singular, two signers plural", async (clause, key) => {
		const one = await composeAndResolve(clause, key, ["Grace Hopper"])
		const two = await composeAndResolve(clause, key, ["Grace Hopper", "Alan Turing"])
		for (const bytes of [one.composed.bytes, one.resolved.bytes]) {
			const printed = await pageText(bytes)
			expect(printed).toContain("the following person appeared")
			expect(printed).not.toContain("the following persons appeared")
			if (clause === "ACKNOWLEDGMENT") {
				expect(printed).toContain("The affiant is known to me to be the same person who")
				expect(printed).not.toContain("They are known to me")
			}
		}
		for (const bytes of [two.composed.bytes, two.resolved.bytes]) {
			const printed = await pageText(bytes)
			expect(printed).toContain("the following persons appeared")
			if (clause === "ACKNOWLEDGMENT") {
				expect(printed).toContain("They are known to me to be the same persons who")
				expect(printed).not.toContain("The affiant is known to me")
			}
		}
	})

	it("a frozen v9 acknowledgment keeps the plural wording for one signer", async () => {
		const { resolved } = await composeAndResolve(
			"ACKNOWLEDGMENT",
			"DEED_OF_SALE_ACKNOWLEDGMENT",
			["Grace Hopper"],
			9
		)
		const printed = await pageText(resolved.bytes)
		expect(printed).toContain("following persons appeared")
		expect(printed).not.toContain("following person appeared")
	})
})
