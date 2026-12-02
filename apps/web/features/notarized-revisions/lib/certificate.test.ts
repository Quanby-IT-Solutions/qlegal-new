import { describe, expect, it } from "vitest"

import {
	certificateSummary,
	counterLabel,
	differsFromRecord,
	isBlockingFinding,
	markClauseReviewed,
	needsConfirmation,
	publishBlockedCopy,
	restoreAllCertificate,
	setAcknowledged,
	setCertificateValue,
	switchActType,
} from "./certificate"
import { CERT_STATE, NO_OVERRIDES } from "./certificate-fixture"

const field = (key: string) => CERT_STATE.fields.find(item => item.key === key)!

describe("T-015b certificate helpers", () => {
	it("typing the current value back drops the override; nothing changed reads as such", () => {
		const changed = setCertificateValue(NO_OVERRIDES, CERT_STATE, field("enp.ptrNumber"), "PTR-2")
		expect(changed.certificate?.fields).toEqual({ "enp.ptrNumber": "PTR-2" })
		const back = setCertificateValue(changed, CERT_STATE, field("enp.ptrNumber"), "PTR-1")
		expect(back.certificate).toBeUndefined()
		expect(counterLabel(certificateSummary(CERT_STATE, back))).toBe("No certificate changes.")
	})

	it("a record-backed change needs its tick; editing again clears the tick", () => {
		let next = setCertificateValue(
			NO_OVERRIDES,
			CERT_STATE,
			field("enp.fullName"),
			"Elena C. Santos"
		)
		expect(certificateSummary(CERT_STATE, next).unconfirmed).toEqual(["enp.fullName"])
		expect(publishBlockedCopy(certificateSummary(CERT_STATE, next))).toBe(
			"Confirm 1 detail in Certificate details."
		)
		next = setAcknowledged(next, CERT_STATE, ["enp.fullName"], true)
		expect(certificateSummary(CERT_STATE, next).unconfirmed).toEqual([])
		expect(counterLabel(certificateSummary(CERT_STATE, next))).toBe("1 change")
		next = setCertificateValue(next, CERT_STATE, field("enp.fullName"), "Elena C Santos")
		expect(next.certificate?.acknowledged).toEqual([])
	})

	it("L-5: an ENP identity change needs its tick even when it matches the profile", () => {
		const next = setCertificateValue(
			NO_OVERRIDES,
			CERT_STATE,
			field("enp.fullName"),
			"elena  cruz santos"
		)
		expect(certificateSummary(CERT_STATE, next)).toMatchObject({
			changed: ["enp.fullName"],
			unconfirmed: ["enp.fullName"],
		})
		// The row still says it matches (case and spacing ignored).
		expect(differsFromRecord(CERT_STATE, field("enp.fullName"), "elena  cruz santos")).toBe(false)
	})

	it("L-5: an act switch needs its tick with no Notarial Book act, or back to the record's act", () => {
		const bare = { ...CERT_STATE, registryActType: null }
		expect(needsConfirmation(bare, field("actType"), "JURAT")).toBe(true)
		const jurat = switchActType(NO_OVERRIDES, bare, field("clause.text"), "JURAT", false)
		expect(certificateSummary(bare, jurat).unconfirmed).toEqual(["actType"])
		expect(needsConfirmation(CERT_STATE, field("actType"), "ACKNOWLEDGMENT")).toBe(true)
		// Other record-backed rows only when they differ from their record.
		expect(needsConfirmation(CERT_STATE, field("edst.status"), "PAID")).toBe(false)
		expect(needsConfirmation(CERT_STATE, field("edst.status"), "EXEMPT")).toBe(true)
	})

	it("gap (b): blocking fit findings block Publish; advisory ones never do", () => {
		const custom = setCertificateValue(
			NO_OVERRIDES,
			CERT_STATE,
			field("clause.text"),
			"BEFORE ME, on {{date}}, the persons named below appeared, all {{pages}}."
		)
		const reviewed = markClauseReviewed(custom, CERT_STATE)
		const advisory = {
			code: "TEXT_OVERFLOW" as const,
			fieldKey: "clause.text",
			message: "Text will print small (9.5 pt).",
			blocking: false,
		}
		const refusal = {
			code: "CERTIFICATE_UNRENDERABLE" as const,
			fieldKey: "clause.text",
			message: "Too long to fit.",
			blocking: true,
		}
		expect(isBlockingFinding(advisory)).toBe(false)
		expect(isBlockingFinding(refusal)).toBe(true)
		// A server without the flag: CERTIFICATE_UNRENDERABLE blocks, TEXT_OVERFLOW does not.
		expect(isBlockingFinding({ code: "CERTIFICATE_UNRENDERABLE" })).toBe(true)
		expect(isBlockingFinding({ code: "TEXT_OVERFLOW" })).toBe(false)
		const withAdvisory = certificateSummary(CERT_STATE, reviewed, [advisory])
		expect(withAdvisory.cantPrint).toEqual([])
		const withRefusal = certificateSummary(CERT_STATE, reviewed, [advisory, refusal])
		expect(withRefusal.cantPrint).toEqual(["clause.text"])
		expect(publishBlockedCopy(withRefusal)).toBe(
			"Fix 1 detail that can't be printed in Certificate details."
		)
	})

	it("an act switch with standard wording; keeping custom wording needs a review", () => {
		const standard = switchActType(NO_OVERRIDES, CERT_STATE, field("clause.text"), "JURAT", false)
		expect(standard.certificate?.fields).toEqual({ actType: "JURAT" })
		expect(certificateSummary(CERT_STATE, standard).unconfirmed).toEqual(["actType"])

		const custom = setCertificateValue(
			NO_OVERRIDES,
			CERT_STATE,
			field("clause.text"),
			"BEFORE ME, on {{date}}, the persons named below appeared, all {{pages}}."
		)
		expect(custom.certificate?.clauseForAct).toBe("ACKNOWLEDGMENT")
		const kept = switchActType(custom, CERT_STATE, field("clause.text"), "OATH", true)
		expect(kept.certificate?.fields.actType).toBe("OATH")
		expect(kept.certificate?.clauseForAct).toBe("ACKNOWLEDGMENT")
		expect(certificateSummary(CERT_STATE, kept).clauseMismatch).toBe(true)
		const reviewed = markClauseReviewed(kept, CERT_STATE)
		expect(certificateSummary(CERT_STATE, reviewed).clauseMismatch).toBe(false)

		const reset = switchActType(custom, CERT_STATE, field("clause.text"), "OATH", false)
		expect(reset.certificate?.fields).toEqual({ actType: "OATH" })
	})

	it("never writes an ENB key and restores everything at once", () => {
		const next = setCertificateValue(NO_OVERRIDES, CERT_STATE, field("enp.ptrNumber"), "PTR-9")
		expect(Object.keys(next.certificate?.fields ?? {}).some(key => key.startsWith("enb."))).toBe(
			false
		)
		expect(restoreAllCertificate(next).certificate).toBeUndefined()
	})
})
