/**
 * T-015b certificate details: apply (ENB never changes), records, diff, SC mismatch, and the
 * locked rows of the editor state.
 */

import "@/test-support/signing-spec-env"

import { CertificateOverridesSchema, type CertificateOverridesInput } from "@repo/contracts"
import { formatManilaSwornDate } from "@repo/notarial-pdf"

import { backdropCacheKey } from "../notarized-revisions.service"
import {
	applyCertificateOverrides,
	certificateEditorFields,
	certificateFitFindings,
	certificateValuesOf,
	clauseTextValue,
	computeCertificateDiff,
	differsFromRecord,
	missingAcknowledgments,
	needsConfirmation,
	recordMismatchWarnings,
	scMetadataMismatch,
	scRecordDiffers,
} from "./certificate-overrides"
import { BASE, RECORDS } from "./certificate-test-fixture"

function cert(fields: Record<string, string>, acknowledged: string[] = []) {
	return CertificateOverridesSchema.parse({
		v: 1,
		baseActType: "ACKNOWLEDGMENT",
		fields,
		acknowledged,
	} satisfies CertificateOverridesInput)
}

describe("T-015b applyCertificateOverrides", () => {
	it("returns the input unchanged when nothing is corrected", () => {
		expect(applyCertificateOverrides(BASE, undefined)).toBe(BASE)
		expect(applyCertificateOverrides(BASE, cert({}))).toBe(BASE)
	})

	it("switches the act and keeps the ENB block deep-equal", () => {
		const out = applyCertificateOverrides(BASE, cert({ actType: "JURAT" }))
		expect(out.actType).toBe("JURAT")
		expect(out.enb).toEqual(BASE.enb)
		expect(out.clauseText).toBeUndefined()
	})

	it("ignores enb.* keys: the Notarial Book entry can't be corrected here", () => {
		const raw = {
			v: 1,
			baseActType: "ACKNOWLEDGMENT",
			fields: { "enb.docNo": "99", "enb.book": "X" },
			acknowledged: [],
		}
		const out = applyCertificateOverrides(BASE, raw as never)
		expect(out.enb).toEqual(BASE.enb)
	})

	it("substitutes {{date}} into custom wording keyed by the effective act", () => {
		const text = "Sworn before me on {{date}} by the affiant named above, who is known to me."
		const out = applyCertificateOverrides(BASE, cert({ "actType": "JURAT", "clause.text": text }))
		const date = formatManilaSwornDate(BASE.notarizedAt)
		expect(Object.values(out.clauseText ?? {})).toEqual([text.replace("{{date}}", date)])
		expect(clauseTextValue(out)).toBe(text)
	})

	it("L-1: applies keys in printed order whatever order the JSON stored them in", () => {
		const twoStamps = {
			...BASE,
			edst: {
				...BASE.edst,
				stamps: [
					{ amount: "PHP 100.00", dsCode: "DS1" },
					{ amount: "PHP 150.00", dsCode: "DS2" },
				],
			},
		}
		const forward = applyCertificateOverrides(twoStamps, {
			...cert({}),
			fields: { "edst.stamps.0.amount": "PHP 101.00", "edst.stamps.1.dsCode": "DS9" },
		})
		const backward = applyCertificateOverrides(twoStamps, {
			...cert({}),
			fields: { "edst.stamps.1.dsCode": "DS9", "edst.stamps.0.amount": "PHP 101.00" },
		})
		expect(backward).toEqual(forward)
		expect(forward.edst.stamps).toEqual([
			{ amount: "PHP 101.00", dsCode: "DS1" },
			{ amount: "PHP 150.00", dsCode: "DS9" },
		])
		// A leading-zero index is not a stamp key, so it changes nothing.
		const padded = applyCertificateOverrides(twoStamps, {
			...cert({}),
			fields: { "edst.stamps.01.amount": "PHP 999.00" },
		})
		expect(padded.edst.stamps).toEqual(twoStamps.edst.stamps)
	})

	it("mirrors an eDST amount edit into the single stamp and corrects ENP values", () => {
		const out = applyCertificateOverrides(
			BASE,
			cert({ "edst.amount": "PHP 300.00", "enp.fullName": "Elena C. Santos" })
		)
		expect(out.edst.amount).toBe("PHP 300.00")
		expect(out.edst.stamps?.[0]?.amount).toBe("PHP 300.00")
		expect(out.enp.fullName).toBe("Elena C. Santos")
		expect(out.enb).toEqual(BASE.enb)
	})
})

describe("T-015b records, diff and SC mismatch", () => {
	it("an act in another SC category differs from the record; wording only when custom", () => {
		expect(differsFromRecord("actType", "JURAT", RECORDS)).toBe(true)
		expect(differsFromRecord("actType", "ACKNOWLEDGMENT", RECORDS)).toBe(false)
		expect(differsFromRecord("clause.text", "", RECORDS)).toBe(false)
		expect(differsFromRecord("enp.fullName", "elena cruz santos", RECORDS)).toBe(false)
		expect(differsFromRecord("enp.fullName", "Elena C. Santos", RECORDS)).toBe(true)
	})

	it("a record-tier change needs its confirm tick", () => {
		expect(missingAcknowledgments(cert({ actType: "JURAT" }), RECORDS)).toEqual(["actType"])
		expect(missingAcknowledgments(cert({ actType: "JURAT" }, ["actType"]), RECORDS)).toEqual([])
	})

	it("L-5: an act switch and C1-C3 always need the tick, with no ENB act or ENP profile", () => {
		const bare = { ...RECORDS, registryActType: null, enpProfile: null }
		const identity = cert({
			"actType": "JURAT",
			"enp.fullName": "Elena C. Santos",
			"enp.rollNumber": "ENP-88412",
			"enp.commissionNumber": "HOST-78",
		})
		expect(missingAcknowledgments(identity, bare)).toEqual([
			"actType",
			"enp.fullName",
			"enp.rollNumber",
			"enp.commissionNumber",
		])
		// Even a value that matches the record still needs it (techlead decision).
		expect(needsConfirmation("enp.rollNumber", "ENP-88421", RECORDS)).toBe(true)
		expect(differsFromRecord("enp.rollNumber", "ENP-88421", RECORDS)).toBe(false)
		// Other record-tier details still only when they differ from their record.
		expect(needsConfirmation("edst.reference", "BIR-1", RECORDS)).toBe(false)
		expect(missingAcknowledgments(cert({ "edst.reference": "BIR-2" }), bare)).toEqual([
			"edst.reference",
		])
	})

	it("the diff lists names in printed order with title/template/page-count system rows", () => {
		const { certificate, system } = computeCertificateDiff({
			base: BASE,
			certificate: cert({ "enp.fullName": "Elena C. Santos", "actType": "JURAT" }, ["actType"]),
			records: RECORDS,
			sealCardPages: 2,
		})
		expect(certificate.map(entry => entry.key)).toEqual(["actType", "enp.fullName"])
		expect(certificate[0]).toMatchObject({
			before: "ACKNOWLEDGMENT",
			after: "JURAT",
			acknowledged: true,
		})
		expect(certificate[1]).toMatchObject({ sealCardPages: 2, acknowledged: false })
		expect(system).toEqual([
			{ field: "certificate.title", before: "ACKNOWLEDGMENT", after: "JURAT" },
			{ field: "certificate.clauseTemplate", before: "ACKNOWLEDGMENT", after: "JURAT" },
			{ field: "certificate.pageCountLine", before: "present", after: "absent" },
		])
		expect(JSON.stringify(system)).not.toMatch(/enb|docNo|book/i)
	})

	it("SC mismatch only for a synced act-type or wording change, from the effective copy", () => {
		const jurat = applyCertificateOverrides(
			BASE,
			cert({ "actType": "JURAT", "enp.ptrNumber": "PTR-2" })
		)
		expect(scMetadataMismatch(jurat, RECORDS)).toEqual(["actType"])
		expect(scMetadataMismatch(jurat, { ...RECORDS, scSynced: false })).toEqual([])
		const ptrOnly = applyCertificateOverrides(BASE, cert({ "enp.ptrNumber": "PTR-2" }))
		expect(scMetadataMismatch(ptrOnly, RECORDS)).toEqual([])
	})

	it("L-4: wording kept from an earlier correction still counts (not read from this diff)", () => {
		const text = "Acknowledged before me on {{date}} by the person named, who is known to me."
		// v2 of the document already printed custom wording; this correction only fixes the PTR.
		const corrected = applyCertificateOverrides(BASE, cert({ "clause.text": text }))
		const effective = applyCertificateOverrides(corrected, {
			...cert({ "enp.ptrNumber": "PTR-2" }),
		})
		const diff = computeCertificateDiff({
			base: corrected,
			certificate: cert({ "enp.ptrNumber": "PTR-2" }),
			records: RECORDS,
			sealCardPages: 0,
		})
		expect(diff.certificate.map(entry => entry.key)).toEqual(["enp.ptrNumber"])
		expect(scMetadataMismatch(effective, RECORDS)).toEqual(["clause.text"])
		// An act switched back to the record's act no longer differs.
		const back = applyCertificateOverrides(
			{ ...BASE, actType: "JURAT" },
			{
				...cert({ actType: "ACKNOWLEDGMENT" }),
				baseActType: "JURAT",
			}
		)
		expect(scMetadataMismatch(back, RECORDS)).toEqual([])
	})

	it("derives SC record differs from the current copy (no migration)", () => {
		const jurat = applyCertificateOverrides(BASE, cert({ actType: "JURAT" }))
		expect(
			scRecordDiffers({ current: jurat, registryActType: "Acknowledgment", scSynced: true })
		).toEqual({
			recordActType: "Acknowledgment",
			copyActType: "Jurat",
			actTypeDiffers: true,
			clauseCustom: false,
		})
		expect(
			scRecordDiffers({ current: BASE, registryActType: "Acknowledgment", scSynced: true })
		).toBeNull()
		expect(
			scRecordDiffers({ current: jurat, registryActType: "Acknowledgment", scSynced: false })
		).toBeNull()
	})

	it("warns RECORD_MISMATCH for a changed record-tier value", () => {
		const certificate = cert({ actType: "JURAT" })
		const warnings = recordMismatchWarnings({
			certificate,
			effective: applyCertificateOverrides(BASE, certificate),
			records: RECORDS,
		})
		expect(warnings).toEqual(
			expect.arrayContaining([
				expect.objectContaining({ code: "RECORD_MISMATCH", fieldKey: "actType" }),
			])
		)
	})
})

describe("T-015b fit findings (MED-1, gap b)", () => {
	const fit = (fields: Record<string, string>, layoutVersion: number, base = BASE) => {
		const certificate = { ...cert(fields), baseActType: base.actType }
		return certificateFitFindings({
			effective: applyCertificateOverrides(base, certificate),
			certificate,
			layoutVersion,
		})
	}
	const words = (n: number) => `Acknowledged before me on {{date}}. ${"word ".repeat(n).trim()}`

	it("v9: wording that overflows the clause box refuses with CERTIFICATE_UNRENDERABLE", async () => {
		// 1,500 characters (the maximum) of wording: past the painter's 6 pt floor on v9.
		const text = words(300).slice(0, 1500)
		const findings = await fit({ "clause.text": text }, 9)
		expect(findings).toEqual([
			{
				blocking: true,
				warning: expect.objectContaining({
					code: "CERTIFICATE_UNRENDERABLE",
					fieldKey: "clause.text",
					blocking: true,
				}),
			},
		])
	})

	it("v7-v10: below 9 pt refuses; between 9 and 10 pt is advisory; short wording is clean", async () => {
		for (const version of [7, 8, 9, 10]) {
			const refused = await fit({ "clause.text": words(230) }, version)
			expect(refused[0]).toMatchObject({
				blocking: true,
				warning: { code: "CERTIFICATE_UNRENDERABLE", blocking: true },
			})
			expect(await fit({ "clause.text": words(5) }, version)).toEqual([])
		}
		// Somewhere between the two the wording prints at 9-9.5 pt: advisory, never blocking.
		let small: Awaited<ReturnType<typeof fit>> = []
		for (let n = 40; n <= 120 && small.length === 0; n++) {
			small = await fit({ "clause.text": words(n) }, 9)
		}
		expect(small).toEqual([
			{
				blocking: false,
				warning: expect.objectContaining({ code: "TEXT_OVERFLOW", blocking: false }),
			},
		])
		expect(small[0]!.warning.message).toMatch(/print small/)
	})

	it("v9 jurat: no clause rect, so custom wording can't print and is refused", async () => {
		const jurat = { ...BASE, actType: "JURAT" as const }
		const findings = await fit(
			{ "clause.text": "Sworn before me on {{date}} by the affiant." },
			9,
			jurat
		)
		expect(findings[0]).toMatchObject({
			blocking: true,
			warning: { code: "CERTIFICATE_UNRENDERABLE", fieldKey: "clause.text" },
		})
	})

	it("v11 (L-2): Box C wrapped past its spare lines blocks on the changed detail", async () => {
		const long = "Unit 1, A Long Building Name, Street, Barangay, City"
		const findings = await fit(
			{
				"enp.businessAddress": long,
				"enp.email": `${"a".repeat(60)}@notario.example`,
				"enp.ptrPlace": long,
				"enp.ibpChapter": long,
				"enp.ulasCompliance": long,
			},
			11
		)
		expect(findings.length).toBeGreaterThan(0)
		expect(findings.every(item => item.blocking && item.warning.blocking === true)).toBe(true)
		expect(findings[0]!.warning.code).toBe("TEXT_OVERFLOW")
	})
})

describe("T-015b editor fields", () => {
	const fields = certificateEditorFields({
		base: BASE,
		original: BASE,
		records: RECORDS,
		layoutVersion: 11,
		sealCardPages: 1,
		baseCode: "QS-AAAA-BBBB",
		notarialRegistryId: null,
	})

	it("shows every ENB number as a locked row, never editable", () => {
		for (const key of ["enb.docNo", "enb.pageNo", "enb.book", "enb.series"]) {
			expect(fields.find(field => field.key === key)).toMatchObject({
				tier: "locked",
				section: "enb",
			})
		}
		expect(fields.filter(field => field.key.startsWith("enb.") && field.tier !== "locked")).toEqual(
			[]
		)
	})

	it("lists the editable and record tiers from the spec", () => {
		expect(fields.find(field => field.key === "actType")?.tier).toBe("record")
		expect(fields.find(field => field.key === "enp.ptrNumber")?.tier).toBe("editable")
		expect(JSON.stringify(fields)).not.toMatch(/maxwell/i)
	})
})

describe("T-015b backdrop cache key", () => {
	it("changes with the certificate details and is unchanged without them", () => {
		const plain = backdropCacheKey("a1", false, [])
		expect(backdropCacheKey("a1", false, [], {})).toBe(plain)
		expect(backdropCacheKey("a1", false, [], { actType: "JURAT" })).not.toBe(plain)
		expect(backdropCacheKey("a1", false, [], { actType: "JURAT" })).not.toBe(
			backdropCacheKey("a1", false, [], { actType: "OATH" })
		)
	})
})
