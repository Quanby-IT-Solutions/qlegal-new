import { ORPCError } from "@orpc/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CorrectSignerEmailDialog } from "./correct-signer-email-dialog"
import type { RosterSigner } from "../lib/signer-email-correction"

const toastSuccess = vi.hoisted(() => vi.fn())
const reassignSignerEmail = vi.hoisted(() => vi.fn())

vi.mock("sonner", () => ({
	toast: Object.assign(vi.fn(), {
		success: toastSuccess,
		error: vi.fn(),
		info: vi.fn(),
		warning: vi.fn(),
	}),
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		session: {
			listMeetingDocumentSigners: { key: () => ["signers"] },
			listMeetingDocumentSignerAssignments: { key: () => ["assignments"] },
		},
	},
	orpcClient: {
		qsignSigning: {
			reassignSignerEmail: (...args: unknown[]) => reassignSignerEmail(...args),
		},
	},
}))

const signer: RosterSigner = {
	userId: "user-ada",
	email: "principal1@example.com",
	displayName: "Ada Lovelace",
	sequence: 1,
	role: "principal",
	signedAt: null,
	status: "current",
	quicksignSignerId: "slot-1",
} as RosterSigner

function renderDialog(onOpenChange = vi.fn()) {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return {
		onOpenChange,
		...render(
			<QueryClientProvider client={client}>
				<CorrectSignerEmailDialog
					open
					onOpenChange={onOpenChange}
					signer={signer}
					quicksignProjectId="project-1"
					meeting={{ meetingId: "appt-1", documentId: "file-1" }}
				/>
			</QueryClientProvider>
		),
	}
}

describe("CorrectSignerEmailDialog (QUA-716)", () => {
	beforeEach(() => {
		toastSuccess.mockReset()
		reassignSignerEmail.mockReset()
	})

	afterEach(() => cleanup())

	it("spells out the consequences before the ENP confirms", () => {
		renderDialog()
		const copy = screen.getByTestId("correct-signer-email-consequences").textContent ?? ""
		expect(copy).toContain("loses access to this signing session immediately")
		expect(copy).toContain("new invitation")
		expect(screen.getByText(/principal1@example\.com/)).toBeTruthy()
	})

	it("keeps submit disabled until a different, plausible address is typed", async () => {
		const user = userEvent.setup()
		renderDialog()
		const submit = screen.getByRole("button", { name: /correct email and resend invite/i })
		const field = screen.getByLabelText(/new email address/i)
		expect((submit as HTMLButtonElement).disabled).toBe(true)

		await user.type(field, "nope")
		expect((submit as HTMLButtonElement).disabled).toBe(true)

		await user.clear(field)
		await user.type(field, signer.email)
		expect((submit as HTMLButtonElement).disabled).toBe(true)
		expect(screen.getByText(/already this signer's address/i)).toBeTruthy()

		await user.clear(field)
		await user.type(field, "principal@example.com")
		expect((submit as HTMLButtonElement).disabled).toBe(false)
	})

	it("sends the correction, confirms the new invite and closes", async () => {
		const user = userEvent.setup()
		reassignSignerEmail.mockResolvedValue({
			recipientId: "slot-1",
			oldEmail: signer.email,
			newEmail: "principal@example.com",
			accessGeneration: 2,
			inviteUrl: "https://app.example/quicksign?inviteToken=x",
			noticesSent: true,
		})
		const { onOpenChange } = renderDialog()

		await user.type(screen.getByLabelText(/new email address/i), "principal@example.com")
		await user.type(screen.getByLabelText(/reason/i), "Mistyped at intake")
		await user.click(screen.getByRole("button", { name: /correct email and resend invite/i }))

		await waitFor(() =>
			expect(reassignSignerEmail).toHaveBeenCalledWith({
				quicksignProjectId: "project-1",
				recipientId: "slot-1",
				newEmail: "principal@example.com",
				reason: "Mistyped at intake",
			})
		)
		await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
		expect(toastSuccess.mock.calls[0]?.[0]).toContain("principal@example.com")
	})

	it("says so when the correction lands but the invitation could not be sent", async () => {
		const user = userEvent.setup()
		reassignSignerEmail.mockResolvedValue({
			recipientId: "slot-1",
			oldEmail: signer.email,
			newEmail: "principal@example.com",
			accessGeneration: 2,
			inviteUrl: "https://app.example/quicksign?inviteToken=x",
			noticesSent: false,
		})
		renderDialog()

		await user.type(screen.getByLabelText(/new email address/i), "principal@example.com")
		await user.click(screen.getByRole("button", { name: /correct email and resend invite/i }))

		await waitFor(() => expect(toastSuccess).toHaveBeenCalled())
		expect(toastSuccess.mock.calls[0]?.[0]).toContain("could not be sent")
	})

	it("shows the refusal in place when they sign while the dialog is open", async () => {
		const user = userEvent.setup()
		reassignSignerEmail.mockRejectedValue(
			new ORPCError("CONFLICT", {
				status: 409,
				message: "This signer has already signed, so their email can no longer be corrected.",
			})
		)
		const { onOpenChange } = renderDialog()

		await user.type(screen.getByLabelText(/new email address/i), "principal@example.com")
		await user.click(screen.getByRole("button", { name: /correct email and resend invite/i }))

		await waitFor(() =>
			expect(screen.getByTestId("correct-signer-email-error").textContent).toContain(
				"already signed"
			)
		)
		// The dialog stays open and the old address is untouched.
		expect(onOpenChange).not.toHaveBeenCalledWith(false)
		expect(screen.getByText(/principal1@example\.com/)).toBeTruthy()
	})
})
