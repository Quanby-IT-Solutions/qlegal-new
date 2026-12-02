/**
 * QLegal host patch (T-015b): a corrected copy's custom clause wording and act switch.
 *
 * Before the patch the act's resolve dropped `clauseOverride` on v11 (and on v7-v10, whose
 * resolve values had no slot for it) and re-printed the template, so a revision's custom
 * wording was silently lost when the copy was sealed.
 */

import { describe, expect, it } from "vitest"

import { type NotarialRenderInput } from "@repo/qsign-contracts/notarial-render"

import { certificateLayout } from "./certificate-layout.js"
import { measureClauseFit, measureClauseFitV11, measureNotaryDetailsV11 } from "./clause-fit.js"
import { clausePageCountText, substituteClauseTokens } from "./clause-tokens.js"
import { composeResolvedNotarizedPdf } from "./compose-resolved-notarized-pdf.js"
import { juratSnapshotFromNotarialRenderInput } from "./render-notarial-certificate.js"
import { composeAndResolve, PIXEL, SNAPSHOT, VERIFY } from "./testing/certificate-fixtures.js"
import { measurePdfStyleAllPages } from "./testing/pdf-style.js"

const CUSTOM =
	"BEFORE ME, an Electronic Notary Public, the persons named below acknowledged this corrected instrument of {{pages}} pages on the stated day."

const certificateText = async (bytes: Uint8Array) =>
	(await measurePdfStyleAllPages(bytes))[1]!.runs
		.map(run => run.text)
		.join(" ")
		.replace(/\s+/g, " ")

describe("clause tokens", () => {
	it("fills {{date}} and {{pages}} and leaves other text alone", () => {
		expect(clausePageCountText(2)).toBe("two (2)")
		expect(
			substituteClauseTokens("on {{date}}, {{pages}} pages {{other}}", {
				date: "1st day of May, 2026",
				totalPages: 3,
			})
		).toBe("on 1st day of May, 2026, three (3) pages {{other}}")
		expect(substituteClauseTokens("{{pages}}", {})).toBe("{{pages}}")
	})
})

describe("custom clause wording survives the act's resolve", () => {
	it.each([11, 9])("v%i: the sealed copy prints the host's wording, not the template", async v => {
		const { composed, resolved } = await composeAndResolve(
			"ACKNOWLEDGMENT",
			"DEED_OF_SALE_ACKNOWLEDGMENT",
			["Grace Hopper"],
			v,
			{ clauseOverride: CUSTOM }
		)
		// The fixture resolves with its own snapshot; give it the same wording, as the host does.
		const sealed = await composeResolvedNotarizedPdf({
			merged: composed.bytes,
			snapshot: { ...SNAPSHOT, clauseOverride: CUSTOM },
			code: "7F3KM9D2BX",
			verifyBaseUrl: VERIFY,
			certificatePages: composed.certificatePages,
			layoutVersion: v,
			signerCount: 1,
			notarialLayout: "DEED_OF_SALE_ACKNOWLEDGMENT",
			pageFrame: "qsign-reference",
			parcelCount: 1,
		})
		const printed = await certificateText(sealed.bytes)
		expect(printed).toContain("acknowledged this corrected instrument of two (2) pages")
		expect(printed).not.toContain("{{pages}}")
		expect(printed).not.toContain("free act and voluntary deed")
		// Without the override on the snapshot the template is printed, as before.
		expect(await certificateText(resolved.bytes)).toContain("free act and voluntary deed")
	})
})

describe("act switch keeps the Notarial Book entry", () => {
	it("JURAT -> ACKNOWLEDGMENT prints the same ENB entry with the new title", async () => {
		const jurat = await composeAndResolve("JURAT", "AFFIDAVIT_JURAT")
		const ack = await composeAndResolve("ACKNOWLEDGMENT", "DEED_OF_SALE_ACKNOWLEDGMENT")
		const juratText = await certificateText(jurat.resolved.bytes)
		const ackText = await certificateText(ack.resolved.bytes)
		expect(juratText).toContain("1 - 1 - 1 - 2026")
		expect(ackText).toContain("1 - 1 - 1 - 2026")
		expect(juratText).toContain("JURAT")
		expect(ackText).toContain("ACKNOWLEDGMENT")
		expect(ackText).not.toContain("SUBSCRIBED AND SWORN")
	})
})

describe("juratSnapshotFromNotarialRenderInput carries the custom wording", () => {
	const input = (overrides: Partial<NotarialRenderInput>): NotarialRenderInput =>
		({
			enp: {
				fullName: "Elena Cruz Santos",
				rollNumber: "ENP-88421",
				commissionNumber: "HOST-77",
				commissionValidUntil: "2028-12-31",
				ptrNumber: "PTR-1",
				ptrDate: "2026-01-15",
				ptrPlace: "Cebu City",
				ibpNumber: "IBP-1",
				ibpDate: "2026-01-15",
				ibpChapter: "Cebu",
				email: "elena@notario.example",
				businessAddress: "1 Host Street, Cebu",
				mcleComplianceNumber: "MCLE-1",
				mcleComplianceDate: "2026-01-15",
				ulasCompliance: null,
				signatureImage: null,
			},
			enb: { docNo: 14, pageNo: 3, book: "11", series: "2026" },
			edst: { status: "EXEMPT" },
			affiants: [],
			actType: "JURAT",
			verifyUrl: "https://verify.example.test/doc",
			qrPayload: "https://verify.example.test/doc",
			sealImage: PIXEL,
			notarizedAt: new Date("2026-04-15T02:00:00Z"),
			mode: "IEN",
			...overrides,
		}) as NotarialRenderInput

	it("sets clauseOverride for the effective act's key", () => {
		expect(
			juratSnapshotFromNotarialRenderInput(
				input({ actType: "OATH", clauseText: { oath: "Custom oath wording." } })
			).clauseOverride
		).toBe("Custom oath wording.")
		// Wording stored under another act's key is not printed.
		expect(
			juratSnapshotFromNotarialRenderInput(
				input({ actType: "JURAT", clauseText: { oath: "Custom oath wording." } })
			).clauseOverride
		).toBeUndefined()
	})

	it("leaves CTC unchanged (its custom wording path is a separate fix)", () => {
		expect(
			juratSnapshotFromNotarialRenderInput(
				input({ actType: "COPY_CERTIFICATION", clauseText: { copyCertification: "CTC text." } })
			).clauseOverride
		).toBeUndefined()
	})
})

describe("fit measurement (v7-v10)", () => {
	it("v9: a short clause prints at the v7 clause size", async () => {
		const layout = certificateLayout(9, 1, "ACKNOWLEDGMENT")
		const fit = await measureClauseFit("Acknowledged before me on {{date}}.", layout, 9)
		expect(fit).toEqual({ size: 10, fits: true, lines: 1 })
	})

	it("v9: an over-long clause drops below 9 pt, then overflows the painter's 6 pt floor", async () => {
		const layout = certificateLayout(9, 1, "ACKNOWLEDGMENT")
		const long = await measureClauseFit("word ".repeat(120).trim(), layout, 9)
		expect(long!.size).toBeLessThan(9)
		const huge = await measureClauseFit("lengthy ".repeat(600).trim(), layout, 9)
		expect(huge!.fits).toBe(false)
		expect(huge!.size).toBeLessThan(6)
	})

	it("every v7-v10 clause layout measures; one without a clause rect answers null", async () => {
		for (const version of [7, 8, 9, 10]) {
			const layout = certificateLayout(version, 1, "ACKNOWLEDGMENT")
			expect((await measureClauseFit("word", layout, version))?.fits).toBe(true)
		}
		// v9/v10 jurats keep v5's fixed sentence (no clause rect), as do v1-v6.
		expect(await measureClauseFit("word", certificateLayout(9, 1, "JURAT"), 9)).toBeNull()
		expect(await measureClauseFit("word", certificateLayout(6, 1), 6)).toBeNull()
	})
})

describe("fit measurement (v11)", () => {
	const layout = certificateLayout(11, 1, "JURAT")

	it("a short clause prints at full size", async () => {
		const fit = await measureClauseFitV11("SUBSCRIBED AND SWORN to before me on {{date}}.", layout)
		expect(fit.fits).toBe(true)
		expect(fit.size).toBeGreaterThanOrEqual(10)
	})

	it("an over-long clause shrinks and eventually does not fit", async () => {
		const long = await measureClauseFitV11("word ".repeat(300).trim(), layout)
		expect(long.size).toBeLessThan(9)
		const huge = await measureClauseFitV11("lengthy ".repeat(1500).trim(), layout)
		expect(huge.fits).toBe(false)
	})

	it("notary details: short values do not overflow; a very long address is cut", async () => {
		const short = await measureNotaryDetailsV11(["FAKE-01", "1 Fixture Street"], layout)
		expect(short.overflowLines).toBe(0)
		expect(short.truncatedRows).toEqual([])
		const values = Array.from({ length: 9 }, () => "")
		values[4] = "Unit 1, Very Long Building Name, ".repeat(10)
		const long = await measureNotaryDetailsV11(values, layout)
		expect(long.extraLines).toBeGreaterThan(0)
		expect(long.truncatedRows).toEqual([4])
	})
})
