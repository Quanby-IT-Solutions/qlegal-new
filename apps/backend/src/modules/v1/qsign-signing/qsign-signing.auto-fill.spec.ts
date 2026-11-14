import { NOTARY_CERTIFICATE_PURPOSE } from "./qsign-notary-certificate-field"
import { autoFillFieldIds, type AutoFillRow } from "./qsign-signing.auto-fill"

function row(id: string, overrides: Partial<AutoFillRow> = {}): AutoFillRow {
	return {
		id,
		type: "signature",
		purpose: null,
		signedAt: null,
		signatureValue: null,
		...overrides,
	}
}

const signed = { signedAt: new Date("2026-01-01T00:00:00.000Z"), signatureValue: "Ada" }

describe("autoFillFieldIds", () => {
	it("fills every other unsigned signature field of the signer on the first signature", () => {
		const own = [row("sig-1"), row("sig-2"), row("sig-3")]
		expect(autoFillFieldIds({ target: own[1]!, own, callerIsNotary: false })).toEqual([
			"sig-2",
			"sig-1",
			"sig-3",
		])
	})

	it("keeps signatures and initials apart", () => {
		const own = [
			row("sig-1"),
			row("sig-2"),
			row("ini-1", { type: "initials" }),
			row("ini-2", { type: "initials" }),
		]
		expect(autoFillFieldIds({ target: own[0]!, own, callerIsNotary: false })).toEqual([
			"sig-1",
			"sig-2",
		])
		expect(autoFillFieldIds({ target: own[2]!, own, callerIsNotary: false })).toEqual([
			"ini-1",
			"ini-2",
		])
	})

	it("fills initials the first time even after signatures are already in", () => {
		const own = [
			row("sig-1", signed),
			row("ini-1", { type: "initials" }),
			row("ini-2", { type: "initials" }),
		]
		expect(autoFillFieldIds({ target: own[1]!, own, callerIsNotary: false })).toEqual([
			"ini-1",
			"ini-2",
		])
	})

	it("signs only the one field once the signer already has a mark of that type (redo)", () => {
		const own = [row("sig-1"), row("sig-2", signed), row("sig-3", signed)]
		expect(autoFillFieldIds({ target: own[0]!, own, callerIsNotary: false })).toEqual(["sig-1"])
	})

	it("skips fields that are already signed", () => {
		const own = [row("sig-1"), row("sig-2"), row("ini-1", { type: "initials", ...signed })]
		expect(autoFillFieldIds({ target: own[0]!, own, callerIsNotary: false })).toEqual([
			"sig-1",
			"sig-2",
		])
	})

	it("never auto-fills date or text fields", () => {
		const own = [row("date-1", { type: "date" }), row("date-2", { type: "date" })]
		expect(autoFillFieldIds({ target: own[0]!, own, callerIsNotary: false })).toEqual(["date-1"])
	})

	it("ENP: the first signature also fills their notary certificate field", () => {
		const own = [
			row("enp-sig-1"),
			row("enp-sig-2"),
			row("cert", { purpose: NOTARY_CERTIFICATE_PURPOSE }),
		]
		expect(autoFillFieldIds({ target: own[0]!, own, callerIsNotary: true })).toEqual([
			"enp-sig-1",
			"enp-sig-2",
			"cert",
		])
	})

	it("ENP: signing the certificate first fills their other signature fields", () => {
		const own = [row("cert", { purpose: NOTARY_CERTIFICATE_PURPOSE }), row("enp-sig-1")]
		expect(autoFillFieldIds({ target: own[0]!, own, callerIsNotary: true })).toEqual([
			"cert",
			"enp-sig-1",
		])
	})

	it("ENP: initials never fill the certificate field", () => {
		const own = [
			row("ini-1", { type: "initials" }),
			row("cert", { purpose: NOTARY_CERTIFICATE_PURPOSE }),
		]
		expect(autoFillFieldIds({ target: own[0]!, own, callerIsNotary: true })).toEqual(["ini-1"])
	})

	it("ENP: a redo of one field after the certificate is signed changes only that field", () => {
		const own = [row("enp-sig-1"), row("cert", { purpose: NOTARY_CERTIFICATE_PURPOSE, ...signed })]
		expect(autoFillFieldIds({ target: own[0]!, own, callerIsNotary: true })).toEqual(["enp-sig-1"])
	})

	it("non-ENP: a certificate field never fills, even if it were handed in", () => {
		const own = [row("sig-1"), row("sig-2"), row("cert", { purpose: NOTARY_CERTIFICATE_PURPOSE })]
		expect(autoFillFieldIds({ target: own[0]!, own, callerIsNotary: false })).toEqual([
			"sig-1",
			"sig-2",
		])
	})
})
