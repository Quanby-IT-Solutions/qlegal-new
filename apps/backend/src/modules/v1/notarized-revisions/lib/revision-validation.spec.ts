import type { NotarizedRevisionPage } from "@repo/contracts"

import {
	enbNameMismatchWarnings,
	normalizedPersonName,
	validateRevisionOverrides,
} from "./revision-validation"

const PAGES: NotarizedRevisionPage[] = [
	{
		page: 1,
		visualWidth: 612,
		visualHeight: 792,
		rotation: 0,
		isCertificate: false,
		sealCardDefault: { x: 400, y: 700, width: 180, height: 60 },
		sealCardMovable: true,
	},
	{
		page: 2,
		visualWidth: 612,
		visualHeight: 792,
		rotation: 0,
		isCertificate: true,
		sealCardDefault: null,
		sealCardMovable: false,
	},
]

const OVERLAY = {
	id: "7f1c1f43-58c4-4f5f-9b6e-111111111111",
	page: 1,
	x: 20,
	y: 20,
	width: 200,
	height: 40,
	text: "Initialled by the ENP",
	fontSize: 10,
}

function overrides(partial: Record<string, unknown> = {}) {
	return { affiants: [], sealCards: {}, textOverlays: [], ...partial } as never
}

async function codeOf(promise: Promise<unknown>) {
	try {
		await promise
	} catch (error) {
		const e = error as { code?: string; data?: { code?: string }; message?: string }
		return { status: e.code, code: e.data?.code, message: e.message }
	}
	return null
}

const run = (o: unknown, mode: "save" | "publish" = "save") =>
	validateRevisionOverrides({ overrides: o as never, pages: PAGES, affiantCount: 2, mode })

describe("T-015 revision validation", () => {
	it("accepts a seal card inside the page (with rounding slack) and a fitting text box", async () => {
		await expect(
			run(
				overrides({ sealCards: { "1": { x: -0.4, y: 792 - 60 + 0.4 } }, textOverlays: [OVERLAY] })
			)
		).resolves.toEqual([])
	})

	it("refuses a seal card off the page, on the certificate, or on a missing page", async () => {
		expect((await codeOf(run(overrides({ sealCards: { "1": { x: 500, y: 0 } } }))))?.status).toBe(
			"BAD_REQUEST"
		)
		expect((await codeOf(run(overrides({ sealCards: { "2": { x: 0, y: 0 } } }))))?.message).toMatch(
			/certificate/
		)
		expect((await codeOf(run(overrides({ sealCards: { "9": { x: 0, y: 0 } } }))))?.status).toBe(
			"BAD_REQUEST"
		)
	})

	it("refuses text boxes on the certificate or outside the page, and duplicate ids", async () => {
		expect(
			(await codeOf(run(overrides({ textOverlays: [{ ...OVERLAY, page: 2 }] }))))?.message
		).toMatch(/certificate/)
		expect((await codeOf(run(overrides({ textOverlays: [{ ...OVERLAY, x: 500 }] }))))?.status).toBe(
			"BAD_REQUEST"
		)
		expect((await codeOf(run(overrides({ textOverlays: [OVERLAY, OVERLAY] }))))?.message).toMatch(
			/same id/
		)
	})

	it("refuses characters Helvetica cannot print", async () => {
		const result = await codeOf(
			run(overrides({ textOverlays: [{ ...OVERLAY, text: "Signed ✓ 日本" }] }))
		)
		expect(result?.code).toBe("UNSUPPORTED_CHARACTERS")
		const affiant = await codeOf(run(overrides({ affiants: [{ index: 0, fullName: "名前" }] })))
		expect(affiant?.code).toBe("UNSUPPORTED_CHARACTERS")
	})

	it("Latin accents are fine (WinAnsi)", async () => {
		await expect(
			run(overrides({ affiants: [{ index: 0, fullName: "José Peña" }] }))
		).resolves.toEqual([])
	})

	it("overflow is a warning on save and 422 TEXT_OVERFLOW on publish", async () => {
		const long = {
			...OVERLAY,
			width: 40,
			height: 14,
			text: "A long sentence that cannot fit in a tiny box",
		}
		const warnings = await run(overrides({ textOverlays: [long] }))
		expect(warnings).toEqual([
			expect.objectContaining({ code: "TEXT_OVERFLOW", overlayId: long.id }),
		])
		const publish = await codeOf(run(overrides({ textOverlays: [long] }), "publish"))
		expect(publish).toEqual(
			expect.objectContaining({ status: "UNPROCESSABLE_CONTENT", code: "TEXT_OVERFLOW" })
		)
	})

	it("refuses unknown or repeated signer rows (no adding signers)", async () => {
		expect(
			(await codeOf(run(overrides({ affiants: [{ index: 2, fullName: "X" }] }))))?.message
		).toMatch(/does not exist/)
		expect(
			(await codeOf(run(overrides({ affiants: [{ index: 0 }, { index: 0 }] }))))?.message
		).toMatch(/twice/)
	})

	it("warns when a corrected name no longer matches the ENB entry", () => {
		expect(normalizedPersonName("  José   PEÑA ")).toBe("jose pena")
		const warnings = enbNameMismatchWarnings({
			correctedNames: [
				{ index: 0, fullName: "Jose Pena" },
				{ index: 1, fullName: "Rosa M. Villanueva" },
			],
			enbPartyNames: ["José Peña", "Rosa Villanueva"],
		})
		expect(warnings).toEqual([
			expect.objectContaining({ code: "ENB_NAME_MISMATCH", affiantIndex: 1 }),
		])
		expect(
			enbNameMismatchWarnings({ correctedNames: [{ index: 0, fullName: "X" }], enbPartyNames: [] })
		).toEqual([])
	})
})
