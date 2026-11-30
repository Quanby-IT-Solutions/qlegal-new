import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AppointmentGuestInviteActions } from "./appointment-guest-invite-actions"

vi.mock("./meeting/invite-guest-dialog", () => ({
	InviteGuestDialog: () => null,
}))

vi.mock("./correct-guest-invite-email-dialog", () => ({
	CorrectGuestInviteEmailDialog: () => null,
}))

const participants = vi.hoisted(() => ({ data: [] as unknown[] }))

vi.mock("@tanstack/react-query", async () => {
	const actual = await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query")
	return {
		...actual,
		// Like TanStack Query: results go through `combine` when the caller passes one.
		useQueries: ({ combine }: { combine?: (results: Array<{ data: unknown }>) => unknown }) => {
			const results = [{ data: participants.data }]
			return combine ? combine(results) : results
		},
	}
})

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		session: {
			listMeetingSignerParticipants: {
				queryOptions: () => ({ queryKey: ["listMeetingSignerParticipants"], queryFn: async () => [] }),
			},
		},
	},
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

	it("lists one invite per extra signer on a single meeting and shows invitees", () => {
		participants.data = [
			{
				userId: "guest-1",
				displayName: "Ana Cruz",
				email: "ana@example.com",
				role: "guest_signer",
				intendedSignerRole: "principal",
			},
		]
		const client1At = "2026-09-08T08:10:00.000Z"
		const client2At = "2026-09-08T10:00:00.000Z"

		render(
			<AppointmentGuestInviteActions
				appointment={{
					id: "apt_single",
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					status: "confirmed",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: client2At },
						{ role: "principal", scheduledAt: client1At },
						{ role: "principal", scheduledAt: client2At },
					],
				}}
			/>
		)

		expect(screen.getAllByRole("button", { name: "Invite Client" })).toHaveLength(1)
		expect(screen.getByText("Client 2")).toBeVisible()
		expect(screen.queryByText("Client 1")).not.toBeInTheDocument()
		expect(screen.getByText(/Ana Cruz/)).toBeVisible()
		expect(screen.getByTestId("correct-guest-invite-list-ana@example.com")).toBeVisible()
		participants.data = []
	})

	it("offers Edit email for an account-linked invite before the session", () => {
		participants.data = [
			{
				userId: "guest-ricardo",
				displayName: "Ricardo Hermogino",
				email: "ricardohermoginojr@gmail.com",
				role: "guest_signer",
				intendedSignerRole: "principal",
				pendingJoin: false,
			},
		]

		render(
			<AppointmentGuestInviteActions
				appointment={{
					id: "apt_pre_session",
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					status: "confirmed",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: "2026-09-08T08:10:00.000Z" },
						{ role: "principal", scheduledAt: "2026-09-08T08:10:00.000Z" },
						{ role: "principal", scheduledAt: "2026-09-08T10:00:00.000Z" },
					],
				}}
			/>
		)

		expect(screen.getByText(/Ricardo Hermogino/)).toBeVisible()
		expect(
			screen.getByTestId("correct-guest-invite-list-ricardohermoginojr@gmail.com")
		).toBeVisible()
		participants.data = []
	})

	it("does not offer a witness invite when only the ENP and principal sign", () => {
		const scheduledAt = "2026-10-20T03:15:00.000Z"

		render(
			<AppointmentGuestInviteActions
				appointment={{
					id: "apt_two",
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					status: "confirmed",
					signingMode: "live",
					expectedSessionSignerCount: 2,
					sessionSignerRoles: ["enp", "principal"],
					sessionSignerSlots: [
						{ role: "enp", scheduledAt },
						{ role: "principal", scheduledAt },
					],
				}}
			/>
		)

		expect(
			screen.queryByRole("button", { name: "Invite Witness / Principal" })
		).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Invite Witness" })).not.toBeInTheDocument()
		expect(screen.queryByText(/Email guests anytime/)).not.toBeInTheDocument()
	})

	it("hides the invite button when the witness email is already invited", () => {
		participants.data = [
			{
				userId: "witness-1",
				displayName: "Ana Cruz",
				email: "ana@example.com",
				role: "guest_signer",
				intendedSignerRole: "witness",
				pendingJoin: true,
			},
		]
		const scheduledAt = "2026-10-20T03:15:00.000Z"

		render(
			<AppointmentGuestInviteActions
				appointment={{
					id: "apt_witness",
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					status: "confirmed",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt },
						{ role: "principal", scheduledAt },
						{ role: "witness", scheduledAt },
						{ role: "witness", scheduledAt: "2026-10-20T05:15:00.000Z" },
					],
				}}
			/>
		)

		expect(screen.getAllByRole("button", { name: "Invite Witness" })).toHaveLength(1)
		expect(screen.getAllByText("ana@example.com").length).toBeGreaterThan(0)
		expect(screen.getByTestId("correct-guest-invite-ana@example.com")).toBeVisible()
		participants.data = []
	})
})
