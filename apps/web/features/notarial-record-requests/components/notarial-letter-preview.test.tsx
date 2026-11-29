import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
	buildInspectionRequestLetter,
	buildReproductionRequestLetter,
	type NotarialLetterDocument,
} from "@repo/contracts"

import { CTC_LETTERHEAD_LOGOS } from "@/features/legal-templates/components/copy-request-verification-form-dialog"

import { NotarialLetterPreview } from "./notarial-letter-preview"

function blockTexts(doc: NotarialLetterDocument): string[] {
	return doc.blocks.flatMap(block => {
		switch (block.type) {
			case "rows":
				return block.rows.map(r => `${r.label}: ${r.value}`)
			case "numbered":
				return block.items
			case "lines":
				return block.lines.filter(Boolean)
			case "signature":
				return [block.name, ...block.lines]
			default:
				return [block.text]
		}
	})
}

describe("Inspection / Reproduction letter preview (RON-148)", () => {
	const inspection = buildInspectionRequestLetter({
		dateOfRequest: "November 29, 2026",
		enpName: "Atty. Ana Santos",
		requester: { fullName: "Juan Dela Cruz", email: "juan@example.com" },
		record: { enbEntryNo: "2026-11-0001", mode: "ren" },
		nature: ["virtual_inspection"],
		purposes: ["verification"],
	})
	const reproduction = buildReproductionRequestLetter({
		dateOfRequest: "November 29, 2026",
		requestingPartyName: "Juan Dela Cruz",
		requestTypes: ["notarized_document_copy"],
		purposes: ["personal_records"],
	})

	it("shows the branded letterhead (NotarioPH left, Quanby Legal right)", () => {
		render(<NotarialLetterPreview document={inspection} />)
		const logos = screen.getByTestId("ctc-letterhead").querySelectorAll("img")
		expect([...logos].map(img => img.getAttribute("src"))).toEqual([
			CTC_LETTERHEAD_LOGOS.notario,
			CTC_LETTERHEAD_LOGOS.quanby,
		])
	})

	it.each([
		["inspection", inspection],
		["reproduction", reproduction],
	])("renders every line of the %s model the signed PDF uses", (_name, doc) => {
		const { container } = render(<NotarialLetterPreview document={doc} />)
		const text = container.textContent ?? ""
		for (const line of blockTexts(doc)) expect(text).toContain(line)
	})

	it("draws checkboxes as boxes, ticked only for chosen options", () => {
		const { container } = render(<NotarialLetterPreview document={inspection} />)
		const checked = container.querySelectorAll('[data-checked="true"]')
		expect(checked.length).toBeGreaterThanOrEqual(3) // mode, nature, purpose
		expect(container.textContent).not.toContain("[X]")
	})

	it("renders semibold template markup as bold text, never the literal tag", () => {
		const doc: NotarialLetterDocument = {
			title: "T",
			subject: "S",
			blocks: [{ type: "para", text: 'Intro <text weight="semibold">Important</text> rest' }],
		}
		const { container } = render(<NotarialLetterPreview document={doc} />)
		expect(container.textContent).not.toContain("<text")
		const bold = [...container.querySelectorAll("p.font-bold")].map(p => p.textContent)
		expect(bold).toContain("Important")
	})
})
