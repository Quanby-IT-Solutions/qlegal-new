/// <reference types="@testing-library/jest-dom" />

import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	BOOK_NOTARIZATION_TOUR,
	tourAnchors,
	UPLOAD_FORM_TOUR_STEP_INDEX,
} from "@/features/guided-tours/lib/tour-ids"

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

const tour = vi.hoisted(() => ({
	currentTour: null as string | null,
	currentStep: 0,
	isNextStepVisible: false,
}))

vi.mock("nextstepjs", () => ({
	useNextStep: () => ({
		...tour,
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

function chooseParties(name: "Single party" | "Multiple parties") {
	fireEvent.click(screen.getByRole("radio", { name }))
	fireEvent.click(screen.getByRole("button", { name: "Continue" }))
}

async function reachDocumentDetails(
	container: HTMLElement,
	parties: "Single party" | "Multiple parties" = "Single party"
) {
	chooseParties(parties)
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
		tour.currentTour = null
		tour.currentStep = 0
		tour.isNextStepVisible = false
	})

	it("opens notarization on the dropzone, disables Continue with no files, and shows both detail errors", async () => {
		directory.data = []
		const { container } = render(<PrincipalUploadDocumentForm />)

		chooseParties("Single party")
		expect(screen.getByText("2 of 3")).toBeInTheDocument()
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
		expect(screen.getByText("3 of 3")).toBeInTheDocument()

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
		expect(screen.getByText("2 of 3")).toBeInTheDocument()

		const continueButton = screen.getByRole("button", { name: "Continue to document details" })
		expect(continueButton).toHaveAttribute("type", "button")
		await user.dblClick(continueButton)

		expect(screen.getByRole("heading", { name: "Signing details" })).toBeInTheDocument()
		expect(screen.getByText("3 of 3")).toBeInTheDocument()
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
		chooseParties("Single party")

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

	it("asks single or multiple parties first and hides every other input until chosen", () => {
		const { container } = render(<PrincipalUploadDocumentForm />)

		expect(screen.getByText("1 of 3")).toBeInTheDocument()
		expect(screen.getByText("Parties")).toBeInTheDocument()
		expect(screen.getByText("How many parties sign this document?")).toBeInTheDocument()
		expect(container.querySelector('input[type="file"]')).toBeNull()
		expect(screen.queryByText(/Drag and drop PDF files here/i)).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /Remote \(REN\)/ })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled()

		fireEvent.click(screen.getByRole("radio", { name: "Multiple parties" }))
		expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled()
		fireEvent.click(screen.getByRole("button", { name: "Continue" }))

		expect(container.querySelector('input[type="file"]')).toBeTruthy()
		expect(screen.getByRole("button", { name: /Remote \(REN\)/ })).toBeInTheDocument()
	})

	it("single party keeps one signer and submits an individual structure", async () => {
		profile.name = "Ana Cruz"
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, "Single party")

		expect(screen.getByText("Single party")).toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: "Multiple parties" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /Add party/ })).not.toBeInTheDocument()
	})

	it("multiple parties lets the uploader add parties and keeps per-party statuses", async () => {
		profile.name = "Ana Cruz"
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, "Multiple parties")

		expect(screen.getByText("Multiple parties")).toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: "One principal" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Add party/ })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Remove additional party 2" })).toBeInTheDocument()

		fireEvent.click(screen.getByText("Already pre-signed"))
		expect(screen.getAllByRole("combobox", { name: /signing status/i }).length).toBe(2)
	})

	it("drops stale party data when the uploader goes back and changes the choice", async () => {
		profile.name = "Ana Cruz"
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, "Multiple parties")
		expect(screen.getByRole("button", { name: "Remove additional party 2" })).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Back" }))
		await user.click(screen.getByRole("button", { name: "Back" }))
		expect(screen.getByText("1 of 3")).toBeInTheDocument()
		expect(screen.getByRole("radio", { name: "Multiple parties" })).toBeChecked()

		fireEvent.click(screen.getByRole("radio", { name: "Single party" }))
		fireEvent.click(screen.getByRole("button", { name: "Continue" }))
		fireEvent.click(screen.getByRole("button", { name: "Continue to document details" }))

		expect(await screen.findByRole("heading", { name: "Signing details" })).toBeInTheDocument()
		expect(screen.getByText("Single party")).toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Remove additional party 2" })
		).not.toBeInTheDocument()
	})

	it("stays on the party step at the tour's party step, then moves to the request step", async () => {
		tour.currentTour = BOOK_NOTARIZATION_TOUR
		tour.isNextStepVisible = true
		tour.currentStep = UPLOAD_FORM_TOUR_STEP_INDEX
		const { container, rerender } = render(<PrincipalUploadDocumentForm />)

		expect(screen.getByText("1 of 3")).toBeInTheDocument()
		expect(document.getElementById(tourAnchors.uploadPartyStructure)).toBeInTheDocument()
		expect(document.getElementById(tourAnchors.documentUpload)).toBeNull()

		tour.currentStep = UPLOAD_FORM_TOUR_STEP_INDEX + 1
		rerender(<PrincipalUploadDocumentForm />)

		await waitFor(() => expect(screen.getByText("2 of 3")).toBeInTheDocument())
		expect(document.getElementById(tourAnchors.documentUpload)).toBeInTheDocument()
		expect(container.querySelector('input[type="file"]')).toBeTruthy()

		tour.isNextStepVisible = false
		rerender(<PrincipalUploadDocumentForm />)
		await userEvent.setup().click(screen.getByRole("button", { name: "Back" }))
		expect(screen.getByRole("radio", { name: "Single party" })).toBeChecked()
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
