import { PDFDocument } from "pdf-lib"

import { createBrandedLetter } from "./ctc-letterhead"
import { hex, pageContent, pageImageCount } from "./ctc-letterhead.test-utils"

describe("branded CTC letterhead (RON-140)", () => {
	it("draws both logos on every page and a footer", async () => {
		const letter = await createBrandedLetter("Test letter")
		for (let i = 0; i < 120; i++) letter.write(`Line ${i} of a long letter body.`)
		const pdf = await PDFDocument.load(await letter.finish())
		expect(pdf.getPageCount()).toBeGreaterThan(1)
		for (let i = 0; i < pdf.getPageCount(); i++) {
			expect(pageImageCount(pdf, i)).toBeGreaterThanOrEqual(2)
			expect(pageContent(pdf, i)).toContain(hex(`Page ${i + 1} of ${pdf.getPageCount()}`))
		}
		expect(pdf.getTitle()).toBe("Test letter")
	})

	it("draws real checkboxes, not [X] text", async () => {
		const render = async (checked: boolean) => {
			const letter = await createBrandedLetter("Checks")
			letter.checkbox(checked, "Item")
			return pageContent(await PDFDocument.load(await letter.finish()), 0)
		}
		const checked = await render(true)
		const unchecked = await render(false)
		for (const content of [checked, unchecked]) {
			expect(content).toContain(hex("Item"))
			expect(content).not.toContain(hex("[X]"))
			expect(content).not.toContain(hex("[ ]"))
		}
		// The tick is two extra stroked lines inside the box.
		expect(checked.length).toBeGreaterThan(unchecked.length)
	})
})
