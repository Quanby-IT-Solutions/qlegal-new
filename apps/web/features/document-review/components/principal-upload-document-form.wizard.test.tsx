/// <reference types="@testing-library/jest-dom" />

import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { PrincipalUploadDocumentForm } from "./principal-upload-document-form"

const directory = vi.hoisted(() => ({
	data: [] as Array<{
		id: string
		firstName: string
		lastName: string
		paymentCancellationPolicy: string | null
		isOnline: boolean
	}>,
}))

const profile = vi.hoisted(() => ({
	name: "",
}))

const createRequest = vi.hoisted(() => vi.fn(async () => ({ id: "req_1" })))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
	usePathname: () => "/document-reviews/new",
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock("nextstepjs", () => ({
	useNextStep: () => ({
		currentTour: null,
		isNextStepVisible: false,
		closeNextStep: vi.fn(),
	}),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		isLoading: false,
		data: {
			identityStatus: "verified",
			phone: "09171234567",
			name: profile.name,
			email: "client@example.com",
			role: "client",
			firmBranding: null,
		},
	}),
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useNotaryDirectoryQuery: () => ({ data: directory.data, isLoading: false }),
	useEnpOpenSlotsQuery: () => ({ data: [], isLoading: false }),
}))

vi.mock("../api/document-review.hooks", () => ({
	useCreateDocumentReviewRequestMutation: () => ({
		mutateAsync: createRequest,
		isPending: false,
	}),
}))

vi.mock("@/features/enp-document-types/api/enp-document-types.hooks", () => ({
	useEnpDocumentTypesForEnpQuery: () => ({ data: [], isLoading: false }),
}))

vi.mock("@/features/appointments/lib/convert-file-to-pdf", async () => {
	const actual = await vi.importActual("@/features/appointments/lib/convert-file-to-pdf")
	return {
		...(actual as Record<string, unknown>),
		ensureMeetingDocumentPdf: vi.fn(async (file: File) => file),
	}
})

vi.mock("@/features/appointments/lib/upload-appointment-file", () => ({
	uploadDocumentReviewFile: vi.fn(),
	uploadOpenDocumentFile: vi.fn(async () => ({ fileObjectId: "file-1" })),
}))

function dropzoneBeforeMode(): boolean {
	const dropzone = screen.getByText(/Drag and drop PDF files here/i)
	const mode = screen.getByText(/^(Select )?Mode of (Notarization|Consultation)$/)
	return Boolean(dropzone.compareDocumentPosition(mode) & Node.DOCUMENT_POSITION_FOLLOWING)
}

async function reachDocumentDetails(container: HTMLElement) {
	const continueButton = screen.getByRole("button", { name: "Continue to document details" })
	fireEvent.click(screen.getByRole("button", { name: /Remote \(REN\)/ }))
	const input = container.querySelector('input[type="file"]')
	const file = new File(["%PDF"], "deed.pdf", { type: "application/pdf" })
	fireEvent.change(input as HTMLInputElement, { target: { files: [file] } })
	await waitFor(() => expect(continueButton).toBeEnabled())
	fireEvent.click(continueButton)
	expect(await screen.findByRole("heading", { name: "Signing details" })).toBeInTheDocument()
}

describe("PrincipalUploadDocumentForm wizard", () => {
	beforeEach(() => {
		profile.name = ""
		directory.data = []
		createRequest.mockClear()
	})

	it("opens notarization on the dropzone, disables Continue with no files, and shows both detail errors", async () => {
		directory.data = []
		const { container } = render(<PrincipalUploadDocumentForm />)

		expect(screen.getByText("1 of 2")).toBeInTheDocument()
		expect(screen.getByText("Upload & notarization mode")).toBeInTheDocument()
		expect(screen.getByText("Document details")).toBeInTheDocument()
		expect(dropzoneBeforeMode()).toBe(true)
		expect(document.body.textContent).not.toMatch(/available notary/)
		expect(screen.getByText("You and the notary are in different locations.")).toBeInTheDocument()
		expect(screen.getByText("You and the notary are in the same location.")).toBeInTheDocument()
		expect(
			screen.getByText(
				"You, the notary and the other signers may each be in the same location or in different locations."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText(/Any document type and notarial act can be uploaded already signed/i)
		).toBeInTheDocument()
		expect(screen.queryByRole("checkbox", { name: /record/i })).not.toBeInTheDocument()

		const continueButton = screen.getByRole("button", { name: "Continue to document details" })
		expect(continueButton).toBeDisabled()

		fireEvent.click(screen.getByRole("button", { name: /Remote \(REN\)/ }))
		expect(continueButton).toBeDisabled()

		const input = container.querySelector('input[type="file"]')
		expect(input).toBeTruthy()
		const file = new File(["%PDF"], "deed.pdf", { type: "application/pdf" })
		fireEvent.change(input as HTMLInputElement, { target: { files: [file] } })

		await waitFor(() => expect(continueButton).toBeEnabled())
		fireEvent.click(continueButton)

		expect(await screen.findByRole("heading", { name: "Signing details" })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Notarization details" })).toBeInTheDocument()
		expect(screen.getByText("Preferred notarization appointment")).toBeInTheDocument()
		expect(screen.getByText("2 of 2")).toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Submit request" }))

		expect(await screen.findByText(/deed\.pdf: Party 1: enter the party name/i)).toBeInTheDocument()
		expect(
			screen.getByText(/deed\.pdf: Enter why you need this document notarized/i)
		).toBeInTheDocument()
		expect(screen.getByText(/deed\.pdf: Select a document type/i)).toBeInTheDocument()
		expect(screen.getAllByText(/Choose a preferred appointment time/i).length).toBeGreaterThan(0)
		expect(screen.queryByText("Continue to document details")).not.toBeInTheDocument()
	})

	it("returns to document details instead of submitting after Back", async () => {
		profile.name = "Ana Cruz"
		Element.prototype.scrollIntoView = vi.fn()
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)

		fireEvent.change(screen.getByLabelText("Purpose of notarization"), {
			target: { value: "Bank requirement" },
		})
		await user.click(screen.getByRole("combobox", { name: "Document type" }))
		await user.click(await screen.findByRole("option", { name: "Other (free text)" }))
		fireEvent.change(screen.getByLabelText("Document type name"), {
			target: { value: "Deed of Assignment" },
		})
		fireEvent.change(screen.getByLabelText("Appointment time"), {
			target: { value: "2026-11-01T10:00" },
		})

		await user.click(screen.getByRole("button", { name: "Back" }))
		expect(screen.getByText("1 of 2")).toBeInTheDocument()

		const continueButton = screen.getByRole("button", { name: "Continue to document details" })
		expect(continueButton).toHaveAttribute("type", "button")
		await user.dblClick(continueButton)

		expect(screen.getByRole("heading", { name: "Signing details" })).toBeInTheDocument()
		expect(screen.getByText("2 of 2")).toBeInTheDocument()
		expect(createRequest).not.toHaveBeenCalled()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		expect(createRequest).toHaveBeenCalledWith(
			expect.objectContaining({
				documents: [
					expect.objectContaining({
						documentType: "Deed of Assignment",
						phDocumentType: "other",
						documentTypeOther: "Deed of Assignment",
					}),
				],
			})
		)
	})

	it("shows mode cards without a purpose card when the tab already chose notarization", () => {
		render(<PrincipalUploadDocumentForm lockedPurpose="notarization" />)

		expect(document.body.textContent).not.toMatch(/available notary/)
		expect(screen.queryByRole("button", { name: "Notarization" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Consultation" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Remote \(REN\)/ })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /In-person \(IEN\)/ })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /^Hybrid/ })).toBeInTheDocument()
		expect(screen.queryByRole("checkbox", { name: /record/i })).not.toBeInTheDocument()
	})

	it("shows a locked ENP's saved policy on the consultation step", () => {
		directory.data = [
			{
				id: "enp_1",
				firstName: "Maria",
				lastName: "Santos",
				paymentCancellationPolicy: "Cancel 48 hours ahead for a courtesy reschedule.",
				isOnline: true,
			},
		]

		render(
			<PrincipalUploadDocumentForm
				lockConsultationRen
				lockedEnp={{ id: "enp_1", displayName: "Atty. Maria Santos", source: "directory" }}
			/>
		)

		expect(
			screen.getByText("Atty. Maria Santos's payment & cancellation policy")
		).toBeInTheDocument()
		expect(screen.getByText("Cancel 48 hours ahead for a courtesy reschedule.")).toBeInTheDocument()
		expect(
			screen.queryByText(/at least four \(4\) hours before your scheduled appointment/i)
		).not.toBeInTheDocument()
	})

	it("prefers a policy carried on the locked ENP over the directory row", () => {
		directory.data = [
			{
				id: "enp_1",
				firstName: "Maria",
				lastName: "Santos",
				paymentCancellationPolicy: "From the directory.",
				isOnline: true,
			},
		]

		render(
			<PrincipalUploadDocumentForm
				lockConsultationRen
				lockedEnp={{
					id: "enp_1",
					displayName: "Atty. Maria Santos",
					source: "invite",
					paymentCancellationPolicy: "From the invite.",
				}}
			/>
		)

		expect(screen.getByText("From the invite.")).toBeInTheDocument()
		expect(screen.queryByText("From the directory.")).not.toBeInTheDocument()
	})

	it("keeps consultations on a single request step", () => {
		directory.data = []
		render(<PrincipalUploadDocumentForm lockConsultationRen />)

		expect(screen.queryByText(/of 2/)).not.toBeInTheDocument()
		expect(screen.getByText("Request details")).toBeInTheDocument()
		expect(screen.queryByText("Document details")).not.toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Continue to document details" })
		).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
		expect(dropzoneBeforeMode()).toBe(true)
		expect(screen.queryByRole("heading", { name: "Signing details" })).not.toBeInTheDocument()
	})
})
