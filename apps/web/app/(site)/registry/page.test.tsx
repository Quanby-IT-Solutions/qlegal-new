import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import RegistryPage from "./page"

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn().mockResolvedValue(null),
}))

vi.mock("@/features/registry/components/registry-content", () => ({
	RegistryContent: () => <div>Registry content</div>,
}))

vi.mock("@/features/guided-tours/components/start-notarial-book-tour-button", () => ({
	StartNotarialBookTourButton: () => <button type="button">Notarial Book guide</button>,
}))

describe("RegistryPage", () => {
	it("shows the Electronic Notarial Book title and month-end submission guidance", async () => {
		render(await RegistryPage())

		expect(screen.getByRole("heading", { name: "Electronic Notarial Book" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"Browse and manage your electronic notarial book entries. At the end of each month, ENPs must submit and sync their ENB with the Supreme Court within 10 days after month-end even when there are no notarization transactions."
			)
		).toBeInTheDocument()
	})
})
