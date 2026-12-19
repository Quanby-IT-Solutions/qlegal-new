import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { CollapsibleDocumentPreview } from "./collapsible-document-preview"

afterEach(cleanup)

describe("CollapsibleDocumentPreview", () => {
	it("starts collapsed with aria-expanded=false and does not mount the preview body", () => {
		render(
			<CollapsibleDocumentPreview displayName="invoices.ph_Industry_Compliance_Executive_Guide-2.pdf">
				<div data-testid="preview-body">PDF</div>
			</CollapsibleDocumentPreview>
		)

		const toggle = screen.getByRole("button", { name: /Expand preview/ })
		expect(toggle).toHaveAttribute("aria-expanded", "false")
		expect(toggle).toHaveTextContent("Document preview")
		expect(toggle).toHaveTextContent("invoices.ph_Industry_Compliance_Executive_Guide-2.pdf")
		expect(screen.queryByTestId("preview-body")).not.toBeInTheDocument()
		const bodyId = toggle.getAttribute("aria-controls")
		expect(bodyId).toBeTruthy()
		expect(document.getElementById(bodyId!)).toHaveAttribute("hidden")
	})

	it("expands and collapses on click and keeps aria-expanded in sync", () => {
		render(
			<CollapsibleDocumentPreview displayName="affidavit.pdf">
				<div data-testid="preview-body">PDF</div>
			</CollapsibleDocumentPreview>
		)

		fireEvent.click(screen.getByRole("button", { name: /Expand preview/ }))
		const collapse = screen.getByRole("button", { name: /Collapse preview/ })
		expect(collapse).toHaveAttribute("aria-expanded", "true")
		expect(screen.getByTestId("preview-body")).toBeInTheDocument()
		expect(document.getElementById(collapse.getAttribute("aria-controls")!)).not.toHaveAttribute(
			"hidden"
		)

		fireEvent.click(collapse)
		const expand = screen.getByRole("button", { name: /Expand preview/ })
		expect(expand).toHaveAttribute("aria-expanded", "false")
		expect(screen.queryByTestId("preview-body")).not.toBeInTheDocument()
	})

	it("is a native button so Enter and Space toggle it from the keyboard", () => {
		render(
			<CollapsibleDocumentPreview displayName="affidavit.pdf">
				<div data-testid="preview-body">PDF</div>
			</CollapsibleDocumentPreview>
		)
		const toggle = screen.getByRole("button", { name: /Expand preview/ })
		expect(toggle.tagName).toBe("BUTTON")
		expect(toggle).toHaveAttribute("type", "button")
		expect(toggle).not.toHaveAttribute("tabindex", "-1")
	})

	it("keeps the expanded choice and swaps the body when a different file is selected", () => {
		const { rerender } = render(
			<CollapsibleDocumentPreview displayName="affidavit.pdf">
				<div data-testid="preview-body">affidavit</div>
			</CollapsibleDocumentPreview>
		)

		fireEvent.click(screen.getByRole("button", { name: /Expand preview/ }))
		rerender(
			<CollapsibleDocumentPreview displayName="deed.pdf">
				<div data-testid="preview-body">deed</div>
			</CollapsibleDocumentPreview>
		)

		expect(screen.getByRole("button", { name: /Collapse preview/ })).toHaveAttribute(
			"aria-expanded",
			"true"
		)
		expect(screen.getByTestId("preview-body")).toHaveTextContent("deed")
		expect(screen.getByRole("button", { name: /Collapse preview/ })).toHaveTextContent("deed.pdf")
	})

	it("keeps the collapsed choice when a different file is selected while collapsed", () => {
		const { rerender } = render(
			<CollapsibleDocumentPreview displayName="affidavit.pdf">
				<div data-testid="preview-body">affidavit</div>
			</CollapsibleDocumentPreview>
		)
		rerender(
			<CollapsibleDocumentPreview displayName="deed.pdf">
				<div data-testid="preview-body">deed</div>
			</CollapsibleDocumentPreview>
		)
		expect(screen.getByRole("button", { name: /Expand preview/ })).toHaveAttribute(
			"aria-expanded",
			"false"
		)
		expect(screen.queryByTestId("preview-body")).not.toBeInTheDocument()
	})
})
