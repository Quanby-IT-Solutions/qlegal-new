import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { CertificateRegions } from "./certificate-regions"

const box = { page: 3, x: 10, y: 20, width: 100, height: 12 }
const REGIONS = {
	"actType": box,
	"clause.text": box,
	"locked.date": box,
	"enp.ptrNumber": { page: 3, x: 10, y: 60, width: 80, height: 10 },
	"enb.docNo": { page: 3, x: 10, y: 90, width: 80, height: 10 },
	"enb.pageNo": { page: 3, x: 10, y: 90, width: 80, height: 10 },
	"elsewhere": { page: 1, x: 0, y: 0, width: 10, height: 10 },
}
const FIELDS = [
	{ key: "actType", label: "Act type", tier: "record" },
	{ key: "clause.text", label: "Notarial wording", tier: "record" },
	{ key: "locked.date", label: "Date in the wording", tier: "locked" },
	{ key: "enp.ptrNumber", label: "PTR No.", tier: "editable" },
	{ key: "enb.docNo", label: "Doc. No.", tier: "locked" },
	{ key: "enb.pageNo", label: "Page No.", tier: "locked" },
]

describe("T-015b certificate page regions (a11y)", () => {
	it("are named, keyboard-reachable buttons, one per printed box, never aria-hidden", () => {
		render(<CertificateRegions page={3} scale={1} regions={REGIONS} fields={FIELDS} />)
		const buttons = screen.getAllByRole("button")
		expect(buttons).toHaveLength(3)
		expect(buttons.map(button => button.getAttribute("aria-label"))).toEqual([
			"Edit Act type, Notarial wording",
			"Edit PTR No.",
			"Doc. No., Page No. (locked). Show why",
		])
		for (const button of buttons) {
			expect(button).not.toHaveAttribute("aria-hidden")
			expect(button).not.toHaveAttribute("tabindex", "-1")
			expect(button.tagName).toBe("BUTTON")
		}
	})

	it("selecting a box opens its first editable row (Enter and Space are native)", () => {
		const onRegionClick = vi.fn()
		render(
			<CertificateRegions
				page={3}
				scale={1}
				regions={REGIONS}
				fields={FIELDS}
				onRegionClick={onRegionClick}
			/>
		)
		fireEvent.click(screen.getByRole("button", { name: "Edit Act type, Notarial wording" }))
		expect(onRegionClick).toHaveBeenLastCalledWith("actType")
		fireEvent.click(screen.getByRole("button", { name: /Doc\. No\./ }))
		expect(onRegionClick).toHaveBeenLastCalledWith("enb.docNo")
	})

	it("uses blue-700 for a selected field, slate-600 for a locked one and the dashed hint", () => {
		const { rerender } = render(
			<CertificateRegions
				page={3}
				scale={1}
				regions={REGIONS}
				fields={FIELDS}
				highlightKey="clause.text"
				hints
			/>
		)
		const wording = screen.getByRole("button", { name: "Edit Act type, Notarial wording" })
		expect(wording.className).toContain("outline-blue-700")
		expect(wording.className).not.toContain("ring-ring")
		expect(screen.getByRole("button", { name: "Edit PTR No." }).className).toContain(
			"outline-dashed"
		)
		rerender(
			<CertificateRegions
				page={3}
				scale={1}
				regions={REGIONS}
				fields={FIELDS}
				highlightKey="enb.pageNo"
			/>
		)
		const locked = screen.getByRole("button", { name: /Doc\. No\./ })
		expect(locked).toHaveAttribute("data-selected", "true")
		expect(locked.className).toContain("outline-slate-600")
		expect(screen.getByRole("button", { name: "Edit PTR No." }).className).not.toContain(
			"outline-dashed"
		)
	})
})
