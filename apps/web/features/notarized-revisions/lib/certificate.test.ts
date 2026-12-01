import { describe, expect, it } from "vitest"

import {
	certificateSummary,
	counterLabel,
	markClauseReviewed,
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

	it("matching the record again needs no tick (case and spacing ignored)", () => {
		const next = setCertificateValue(
			NO_OVERRIDES,
			CERT_STATE,
			field("enp.fullName"),
			"elena  cruz santos"
		)
		expect(certificateSummary(CERT_STATE, next)).toMatchObject({
			changed: ["enp.fullName"],
			unconfirmed: [],
		})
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
