import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AppointmentGuestInviteActions } from "./appointment-guest-invite-actions"

vi.mock("./meeting/invite-guest-dialog", () => ({
	InviteGuestDialog: () => null,
}))

describe("AppointmentGuestInviteActions", () => {
	it("skips the primary client invite on split signer meetings", () => {
		const clientAt = "2026-09-08T08:10:00.000Z"
		const witnessAt = "2026-09-10T09:00:00.000Z"

		render(
			<AppointmentGuestInviteActions
				appointment={{
					id: "apt_parent",
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					status: "confirmed",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: clientAt },
						{ role: "principal", scheduledAt: clientAt },
						{ role: "witness", scheduledAt: witnessAt },
					],
				}}
				childAppointmentIds={["apt_child_client", "apt_child_witness"]}
			/>
		)

		expect(screen.queryByRole("button", { name: "Invite Client" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Invite Witness" })).toBeVisible()
		expect(screen.getByText(/Witness 1/)).toBeVisible()
	})
})
