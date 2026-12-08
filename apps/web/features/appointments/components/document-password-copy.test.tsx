import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { DocumentPasswordCopy } from "./document-password-copy"

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

afterEach(cleanup)

describe("DocumentPasswordCopy", () => {
	it("row variant: flat row with the password and a Copy button", () => {
		render(<DocumentPasswordCopy password="QX7-4492" variant="row" />)
		const row = screen.getByTestId("document-password-row")
		expect(row).toHaveTextContent("Document password")
		expect(row).toHaveTextContent("QX7-4492")
		expect(screen.getByRole("button", { name: /copy/i })).toBeInTheDocument()
	})

	it("default variant is unchanged (no row)", () => {
		render(<DocumentPasswordCopy password="QX7-4492" />)
		expect(screen.queryByTestId("document-password-row")).not.toBeInTheDocument()
		expect(screen.getByText("QX7-4492")).toBeInTheDocument()
	})

	it("renders nothing without a password", () => {
		const { container } = render(<DocumentPasswordCopy password={null} variant="row" />)
		expect(container).toBeEmptyDOMElement()
	})
})
