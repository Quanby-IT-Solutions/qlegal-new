import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

import BookAppointmentsPage from "./page"

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

vi.mock("@/features/notary-directory/components/book-notarization-content", () => ({
	BookNotarizationContent: () => <div>Book notarization content</div>,
}))

describe("BookAppointmentsPage", () => {
	const loadSessionBootstrapMock = vi.mocked(loadSessionBootstrap)

	beforeEach(() => {
		loadSessionBootstrapMock.mockReset()
	})

	it("shows a retry state instead of the paused message when session bootstrap is unavailable", async () => {
		loadSessionBootstrapMock.mockResolvedValue(null)

		render(await BookAppointmentsPage())

		expect(screen.getByText("Notarization status unavailable")).toBeInTheDocument()
		expect(screen.queryByText("Notarization paused")).not.toBeInTheDocument()
	})

	it("shows the booking content when notarization is enabled", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ notarizeModuleEnabled: true })

		render(await BookAppointmentsPage())

		expect(screen.getByText("Book notarization content")).toBeInTheDocument()
		expect(screen.queryByText("Notarization status unavailable")).not.toBeInTheDocument()
	})

	it("shows the paused message when notarization is confirmed disabled", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ notarizeModuleEnabled: false })

		render(await BookAppointmentsPage())

		expect(screen.getByText("Notarization paused")).toBeInTheDocument()
		expect(screen.queryByText("Notarization status unavailable")).not.toBeInTheDocument()
	})
})
