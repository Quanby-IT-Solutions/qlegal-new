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
	certificateValuesOf,
	clauseTextValue,
	computeCertificateDiff,
	differsFromRecord,
	missingAcknowledgments,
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

	it("SC mismatch only for a synced act-type or wording change", () => {
		const diff = computeCertificateDiff({
			base: BASE,
			certificate: cert({ "actType": "JURAT", "enp.ptrNumber": "PTR-2" }),
			records: RECORDS,
			sealCardPages: 0,
		})
		expect(scMetadataMismatch(diff, RECORDS)).toEqual(["actType"])
		expect(scMetadataMismatch(diff, { ...RECORDS, scSynced: false })).toEqual([])
		const ptrOnly = computeCertificateDiff({
			base: BASE,
			certificate: cert({ "enp.ptrNumber": "PTR-2" }),
			records: RECORDS,
			sealCardPages: 0,
		})
		expect(scMetadataMismatch(ptrOnly, RECORDS)).toEqual([])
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
