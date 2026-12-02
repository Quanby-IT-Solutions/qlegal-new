import {
	certificateLayout,
	landBlankFieldBoxes,
	landMarginSignatureFieldBoxes,
} from "@repo/notarial-pdf"

import {
	LAND_BLANK_LABELS,
	LAND_MARGIN_SIGNATURE_LABEL,
	landBlankPlacementKey,
	landMarginPlacementKey,
	planLandCertificateFields,
	type LandMarginSigner,
} from "./qsign-land-certificate-fields"

/** Contract Affecting Land: what the editor's first open places, and what it never places twice. */
describe("planLandCertificateFields", () => {
	const layout = certificateLayout(11, 2, "ACKNOWLEDGMENT_LAND")
	const notary = { quicksignSignerId: "notary-1", signerUserId: null }
	const principals: LandMarginSigner[] = [
		{ quicksignSignerId: "signer-1", signerUserId: null, role: "principal" },
		{ quicksignSignerId: "signer-2", signerUserId: null, role: "principal" },
	]
	const witnesses: LandMarginSigner[] = [
		{ quicksignSignerId: "signer-w", signerUserId: null, role: "witness" },
	]
	const marginSigners = [...principals, ...witnesses]

	async function plan(
		placed: string[] = [],
		who = notary as typeof notary | null,
		parties = marginSigners
	) {
		return planLandCertificateFields({
			page: 3,
			blanks: await landBlankFieldBoxes(layout),
			notary: who,
			marginSigners: parties,
			marginBoxes: landMarginSignatureFieldBoxes(layout, parties.length),
			placed: new Set(placed),
		})
	}

	it("the four blanks for the ENP, then a rotated margin signature per principal, then each witness", async () => {
		const fields = await plan()
		expect(fields.map(field => field.key)).toEqual([
			"land:pages_text",
			"land:pages_number",
			"land:parcels_text",
			"land:parcels_number",
			"land:margin:signer-1",
			"land:margin:signer-2",
			"land:margin:signer-w",
		])
		for (const field of fields.slice(0, 4)) {
			expect(field).toMatchObject({ role: "notary", type: "text", page: 3, rotation: 0 })
			expect(field.quicksignSignerId).toBe("notary-1")
		}
		expect(fields[1]!.label).toBe(LAND_BLANK_LABELS.pages_number)
		expect(fields.slice(4).map(field => field.role)).toEqual(["principal", "principal", "witness"])
		for (const field of fields.slice(4)) {
			expect(field).toMatchObject({
				type: "signature",
				rotation: 270,
				label: LAND_MARGIN_SIGNATURE_LABEL,
			})
		}
		// Principals sit above the witness: the first box is higher on the page (smaller y).
		expect(fields[4]!.y).toBeLessThan(fields[6]!.y)
	})

	it("skips every key already placed, so nothing comes back once moved or removed", async () => {
		const placed = [
			landBlankPlacementKey("pages_text"),
			landBlankPlacementKey("parcels_number"),
			landMarginPlacementKey(principals[0]!),
			landMarginPlacementKey(witnesses[0]!),
		]
		expect((await plan(placed)).map(field => field.key)).toEqual([
			"land:pages_number",
			"land:parcels_text",
			"land:margin:signer-2",
		])
		const all = (await plan()).map(field => field.key)
		expect(await plan(all)).toEqual([])
	})

	it("no text fields without the ENP's signer, and none for another act's layout", async () => {
		expect((await plan([], null)).every(field => field.type === "signature")).toBe(true)
		const plain = certificateLayout(11, 2, "ACKNOWLEDGMENT")
		expect(
			planLandCertificateFields({
				page: 3,
				blanks: await landBlankFieldBoxes(plain),
				notary,
				marginSigners,
				marginBoxes: landMarginSignatureFieldBoxes(plain, marginSigners.length),
				placed: new Set(),
			})
		).toEqual([])
	})
})
