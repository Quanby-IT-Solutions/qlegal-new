import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import AppointmentsPage from "./page"

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn().mockResolvedValue({ appointmentsModuleEnabled: true }),
}))

vi.mock("@/features/appointments/components/appointments-uploads-redirect", () => ({
	AppointmentsUploadsRedirect: () => null,
}))

vi.mock("@/features/appointments/components/notarization-hub-content", () => ({
	NotarizationHubContent: () => <div>Appointments content</div>,
}))

describe("AppointmentsPage", () => {
	it("describes the appointments scheduling and document-request workflow", async () => {
		render(await AppointmentsPage())

		expect(screen.getByRole("heading", { name: "Appointments" })).toBeInTheDocument()
		expect(
			screen.getByText(
				"Track notarization sessions, manage scheduled appointments, and review document upload requests."
			)
		).toBeInTheDocument()
	})
})
