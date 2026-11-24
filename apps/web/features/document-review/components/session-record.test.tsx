import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import type { ParticipantsTimelineEntry } from "@repo/contracts"

import { SessionRecord } from "./session-record"

function entry(
	overrides: Partial<ParticipantsTimelineEntry> = {}
): ParticipantsTimelineEntry {
	return {
		userId: "client-1",
		email: "maya@example.com",
		partyIndex: 0,
		name: "Maya Cruz",
		role: "principal",
		mode: "remote",
		joinedAt: "2026-11-16T05:41:00.000Z",
		geolocationAt: null,
		signedAt: "2026-11-16T05:52:00.000Z",
		preSignedOn: null,
		documents: [
			{
				fileObjectId: "file-1",
				displayName: "Affidavit.pdf",
				signedAt: "2026-11-16T05:52:00.000Z",
			},
		],
		...overrides,
	}
}

describe("SessionRecord", () => {
	it("renders a stacked session record and can collapse", () => {
		render(
			<SessionRecord
				entries={[
					entry({
						userId: "enp-1",
						email: "enp@example.com",
						partyIndex: null,
						name: "Atty. Reyes",
						role: "notary",
						joinedAt: "2026-11-16T05:30:00.000Z",
						signedAt: "2026-11-16T05:58:00.000Z",
					}),
					entry(),
				]}
			/>
		)

		expect(screen.getByText("Session record")).toBeInTheDocument()
		expect(screen.getByText("Atty. Reyes")).toBeInTheDocument()
		expect(screen.getByText("ENP \u00B7 REN")).toBeInTheDocument()
		expect(screen.getByText("Maya Cruz")).toBeInTheDocument()
		expect(screen.getByText("Principal \u00B7 REN")).toBeInTheDocument()
		expect(
			screen.getByText("Joined Nov 16, 2026, 1:41 PM \u00B7 Signed 1:52 PM")
		).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: /session record/i }))
		expect(screen.queryByText("Maya Cruz")).not.toBeInTheDocument()
	})

	it("renders nothing when there are no entries", () => {
		const { container } = render(<SessionRecord entries={[]} />)
		expect(container).toBeEmptyDOMElement()
	})
})
