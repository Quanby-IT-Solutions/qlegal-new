import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { NotarizedDocumentCard } from "./notarized-document-card"

const state = vi.hoisted(() => ({ query: { isSuccess: true, data: [] as unknown[] } }))
vi.mock("@/features/signed/api/signed.hooks", () => ({
	useSignedDocumentsQuery: () => state.query,
}))

describe("NotarizedDocumentCard", () => {
	it("links to the notarized document once the sealed file is listed", () => {
		state.query = { isSuccess: true, data: [{ appointmentId: "apt-1" }] }
		render(<NotarizedDocumentCard appointmentId="apt-1" enabled />)
		const link = screen.getByRole("link", { name: /view notarized document/i })
		expect(link.getAttribute("href")).toContain("apt-1")
	})

	it("shows neutral copy while the sealed file is not listed", () => {
		state.query = { isSuccess: true, data: [{ appointmentId: "other" }] }
		render(<NotarizedDocumentCard appointmentId="apt-1" enabled />)
		expect(screen.queryByRole("link")).not.toBeInTheDocument()
		expect(screen.getByText(/isn't available yet/i)).toBeInTheDocument()
	})

	it("renders nothing when disabled", () => {
		const { container } = render(<NotarizedDocumentCard appointmentId="apt-1" enabled={false} />)
		expect(container).toBeEmptyDOMElement()
	})
})
