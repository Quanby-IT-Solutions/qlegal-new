import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { UploadModeSection } from "./upload-mode-section"

describe("UploadModeSection admission", () => {
	it("shows the shared-session line and no admission picker", () => {
		render(
			<UploadModeSection
				appointmentPurpose="notarization"
				sessionMode="remote"
				onAppointmentPurposeChange={vi.fn()}
				onSessionModeChange={vi.fn()}
			/>
		)

		expect(screen.getByText("All signers join one shared session.")).toBeVisible()
		expect(screen.queryByRole("combobox", { name: /signer admission/i })).not.toBeInTheDocument()
		expect(screen.queryByText(/queued one-at-a-time/i)).not.toBeInTheDocument()
	})

	it("keeps a consultation booking on the shared-session line", () => {
		render(
			<UploadModeSection
				appointmentPurpose="consultation"
				sessionMode="remote"
				lockedToConsultationRen
				onAppointmentPurposeChange={vi.fn()}
				onSessionModeChange={vi.fn()}
			/>
		)

		expect(screen.getByText("All signers join one shared session.")).toBeVisible()
		expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
	})
})
