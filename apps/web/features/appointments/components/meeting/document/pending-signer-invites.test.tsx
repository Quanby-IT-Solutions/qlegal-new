import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

import { AssignedSignerList } from "./assigned-signer-list"

/**
 * The gap the first cut of QUA-716 left: a mistyped address usually belongs to
 * no account, so it never reaches the meeting roster — and that is exactly the
 * row the ENP has to correct. These pin that it is reachable.
 */

vi.mock("@/features/qsign-signing/components/correct-signer-email-dialog", () => ({
	CorrectSignerEmailDialog: () => null,
}))

type Roster = ListMeetingDocumentSignersResult["signers"]
type Invites = NonNullable<ListMeetingDocumentSignersResult["unlinkedSigners"]>

const joinedSigner = {
	userId: "user-grace",
	email: "witness@example.com",
	displayName: "Grace Hopper",
	sequence: 2,
	role: "witness",
	signedAt: null,
	status: "waiting",
	quicksignSignerId: "slot-witness",
} as Roster[number]

const mistypedInvite: Invites[number] = {
	quicksignSignerId: "slot-wrong",
	email: "principa1@example.com",
	displayName: "Ada Lovelace",
	role: "principal",
	sequence: 1,
}

const correction = {
	canCorrect: true,
	quicksignProjectId: "project-1",
	notarizationStatus: "pending_signatures" as const,
}

describe("pending signer invites on the roster", () => {
	afterEach(() => cleanup())

	it("shows an invited address that no account has joined from, with the correction action", () => {
		render(
			<AssignedSignerList
				signers={[joinedSigner]}
				correction={correction}
				pendingInvites={[mistypedInvite]}
				meeting={{ meetingId: "appt-1", documentId: "file-1" }}
			/>
		)
		expect(screen.getByTestId("pending-signer-invites").textContent).toContain(
			"principa1@example.com"
		)
		expect(screen.getByTestId("correct-signer-email-slot-wrong")).toBeTruthy()
	})

	it("renders the list even when the typo is the only invited party", () => {
		// No roster rows at all: before this, the whole list was hidden and the
		// ENP had no way to reach the control.
		render(
			<AssignedSignerList
				signers={[]}
				correction={correction}
				pendingInvites={[mistypedInvite]}
				meeting={{ meetingId: "appt-1", documentId: "file-1" }}
			/>
		)
		expect(screen.getByTestId("correct-signer-email-slot-wrong")).toBeTruthy()
	})

	it("offers nothing to a viewer who may not correct, and stays silent with no invites", () => {
		const { container } = render(
			<AssignedSignerList signers={[joinedSigner]} pendingInvites={[mistypedInvite]} />
		)
		expect(screen.queryByTestId("pending-signer-invites")).toBeNull()
		expect(container.textContent).not.toContain("principa1@example.com")

		cleanup()
		const empty = render(<AssignedSignerList signers={[]} correction={correction} />)
		expect(empty.container.firstChild).toBeNull()
	})
})
