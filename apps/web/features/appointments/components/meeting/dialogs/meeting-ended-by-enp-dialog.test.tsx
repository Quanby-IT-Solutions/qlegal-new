import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
	MEETING_ENDED_BY_ENP_COPY,
	meetingEndedByEnpDescription,
} from "@/features/appointments/lib/meeting-ended-by-enp-copy"

import { MeetingEndedByEnpDialog } from "./meeting-ended-by-enp-dialog"

describe("MeetingEndedByEnpDialog", () => {
	it("shows client acknowledgment copy and confirms with OK", async () => {
		const onConfirm = vi.fn()

		render(
			<MeetingEndedByEnpDialog open isGuestParticipant={false} onConfirm={onConfirm} />
		)

		expect(screen.getByText(MEETING_ENDED_BY_ENP_COPY.title)).toBeInTheDocument()
		expect(screen.getByText(meetingEndedByEnpDescription(false))).toBeInTheDocument()

		await userEvent.click(
			screen.getByRole("button", { name: MEETING_ENDED_BY_ENP_COPY.confirmLabel })
		)

		expect(onConfirm).toHaveBeenCalledTimes(1)
	})

	it("shows guest acknowledgment copy for invited signers and witnesses", () => {
		render(<MeetingEndedByEnpDialog open isGuestParticipant onConfirm={vi.fn()} />)

		expect(screen.getByText(MEETING_ENDED_BY_ENP_COPY.title)).toBeInTheDocument()
		expect(screen.getByText(meetingEndedByEnpDescription(true))).toBeInTheDocument()
	})
})
