import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

import AppointmentsPage from "./page"

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

vi.mock("@/features/appointments/components/appointments-uploads-redirect", () => ({
	AppointmentsUploadsRedirect: () => null,
}))

vi.mock("@/features/appointments/components/notarization-hub-content", () => ({
	NotarizationHubContent: () => <div>Appointments content</div>,
}))

describe("AppointmentsPage", () => {
	const loadSessionBootstrapMock = vi.mocked(loadSessionBootstrap)

	beforeEach(() => {
		loadSessionBootstrapMock.mockReset()
	})

	it("describes the appointments scheduling and document-request workflow", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ appointmentsModuleEnabled: true })

		render(await AppointmentsPage())

		expect(screen.getByRole("heading", { name: "Appointments" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"Manage your notarization schedule in one place. View upcoming sessions, track appointments, and manage document upload requests with ease."
			)
		).toBeInTheDocument()
	})

	it("shows a retry state instead of the paused message when session bootstrap is unavailable", async () => {
		loadSessionBootstrapMock.mockResolvedValue(null)

		render(await AppointmentsPage())

		expect(screen.getByText("Appointments status unavailable")).toBeInTheDocument()
		expect(screen.queryByText("Appointments paused")).not.toBeInTheDocument()
	})

	it("shows the paused message when appointments are confirmed disabled", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ appointmentsModuleEnabled: false })

		render(await AppointmentsPage())

		expect(screen.getByText("Appointments paused")).toBeInTheDocument()
		expect(screen.queryByText("Appointments status unavailable")).not.toBeInTheDocument()
	})
})
