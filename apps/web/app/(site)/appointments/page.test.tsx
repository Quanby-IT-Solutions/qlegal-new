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
		loadSessionBootstrapMock.mockResolvedValue({ appointmentsModuleEnabled: true } as never)
	})

	it("describes the appointments scheduling and document-request workflow", async () => {
		render(await AppointmentsPage())

		expect(screen.getByRole("heading", { name: "Appointments" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"Manage your notarization and consultation schedule in one place. View upcoming sessions, track appointments, and manage requests with ease."
			)
		).toBeInTheDocument()
	})

	it("shows the maintenance page when appointments are disabled", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ appointmentsModuleEnabled: false } as never)

		render(await AppointmentsPage())

		expect(
			screen.getByRole("heading", { name: "Appointments are temporarily unavailable" })
		).toBeInTheDocument()
		expect(screen.queryByText("Appointments content")).not.toBeInTheDocument()
	})
})
