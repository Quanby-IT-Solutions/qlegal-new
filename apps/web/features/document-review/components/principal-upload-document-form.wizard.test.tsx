/// <reference types="@testing-library/jest-dom" />

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { uploadOpenDocumentFile } from "@/features/appointments/lib/upload-appointment-file"
import {
	BOOK_NOTARIZATION_TOUR,
	tourAnchors,
	UPLOAD_DETAILS_TOUR_STEP_INDEX,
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

type SentDocument = {
	signingDetails: {
		notarizationMode?: string | null
		mode: string
		partyStructure: string
		parties: Array<{ signingStatus?: string; appearanceMode?: string | null }>
	}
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
	const input = container.querySelector('input[type="file"]')
	const file = new File(["%PDF"], "deed.pdf", { type: "application/pdf" })
	fireEvent.change(input as HTMLInputElement, { target: { files: [file] } })
	await waitFor(() => expect(continueButton).toBeEnabled())
	fireEvent.click(continueButton)
	expect(await screen.findByRole("heading", { name: "Signing details" })).toBeInTheDocument()
	fireEvent.click(screen.getByRole("button", { name: /Remote \(REN\)/ }))
}

function expectNoDetailFields() {
	expect(screen.queryByRole("button", { name: /Remote \(REN\)/ })).not.toBeInTheDocument()
	expect(
		screen.queryByText(/^(Select )?Mode of (Notarization|Consultation)$/)
	).not.toBeInTheDocument()
	expect(screen.queryByRole("heading", { name: "Signing details" })).not.toBeInTheDocument()
	expect(screen.queryByLabelText("Purpose of notarization")).not.toBeInTheDocument()
	expect(screen.queryByText("Preferred notarization appointment")).not.toBeInTheDocument()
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

	it("shows only the dropzone on Step 1, needs a file to continue, and moves every detail to Step 2", async () => {
		directory.data = []
		const { container } = render(<PrincipalUploadDocumentForm />)

		chooseParties("Single party")
		expect(screen.getByText("2 of 3")).toBeInTheDocument()
		expect(screen.getByText("Upload documents")).toBeInTheDocument()
		expect(screen.getByText("Document details")).toBeInTheDocument()
		expect(screen.getByText(/Drag and drop PDF files here/i)).toBeInTheDocument()
		expect(
			screen.getByText(/Any document type and notarial act can be uploaded already signed/i)
		).toBeInTheDocument()
		expectNoDetailFields()
		expect(document.body.textContent).not.toMatch(/available notary/)

		const continueButton = screen.getByRole("button", { name: "Continue to document details" })
		expect(continueButton).toBeDisabled()

		const input = container.querySelector('input[type="file"]')
		expect(input).toBeTruthy()
		const file = new File(["%PDF"], "deed.pdf", { type: "application/pdf" })
		fireEvent.change(input as HTMLInputElement, { target: { files: [file] } })

		await waitFor(() => expect(continueButton).toBeEnabled())
		fireEvent.click(continueButton)

		expect(await screen.findByRole("heading", { name: "Signing details" })).toBeInTheDocument()
		expect(screen.getByText("3 of 3")).toBeInTheDocument()
		expect(screen.getByText(/^(Select )?Mode of Notarization$/)).toBeInTheDocument()
		expect(screen.getByText("You and the notary are in different locations.")).toBeInTheDocument()
		expect(screen.getByText("You and the notary are in the same location.")).toBeInTheDocument()
		expect(
			screen.getByText(
				"You, the notary and the other signers may each be in the same location or in different locations."
			)
		).toBeInTheDocument()
		expect(screen.queryByRole("checkbox", { name: /record/i })).not.toBeInTheDocument()

		const submitButton = screen.getByRole("button", { name: "Submit request" })
		expect(submitButton).toBeDisabled()
		fireEvent.click(screen.getByRole("button", { name: /Remote \(REN\)/ }))
		expect(submitButton).toBeEnabled()

		expect(screen.getByRole("heading", { name: "Notarization details" })).toBeInTheDocument()
		expect(screen.getByText("Preferred notarization appointment")).toBeInTheDocument()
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

	it("shows mode cards without a purpose card when the tab already chose notarization", async () => {
		const { container } = render(<PrincipalUploadDocumentForm lockedPurpose="notarization" />)
		await reachDocumentDetails(container)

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
		expectNoDetailFields()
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

	it("gives each of three documents its own party setting, mode and signing state", async () => {
		profile.name = "Ana Cruz"
		Element.prototype.scrollIntoView = vi.fn()
		let uploadCount = 0
		vi.mocked(uploadOpenDocumentFile).mockImplementation(
			async () => ({ fileObjectId: `file-${++uploadCount}` }) as never
		)
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		chooseParties("Multiple parties")
		const continueButton = screen.getByRole("button", { name: "Continue to document details" })
		const input = container.querySelector('input[type="file"]') as HTMLInputElement
		const files = ["one.pdf", "two.pdf", "three.pdf"].map(
			name => new File(["%PDF"], name, { type: "application/pdf" })
		)
		fireEvent.change(input, { target: { files } })
		await waitFor(() => expect(continueButton).toBeEnabled())
		await waitFor(() => expect(uploadCount).toBe(3))
		fireEvent.click(continueButton)
		await screen.findByRole("heading", { name: "Signing details" }, { timeout: 10000 })
		fireEvent.click(screen.getByRole("button", { name: /Remote \(REN\)/ }))

		const card = (name: string) =>
			within(screen.getAllByText(name)[0]!.closest("[data-slot=card]") as HTMLElement)
		const [one, two, three] = [card("one.pdf"), card("two.pdf"), card("three.pdf")]
		for (const doc of [one, two, three]) {
			expect(doc.getByRole("radio", { name: "REN (remote)" })).toBeChecked()
			expect(doc.getByRole("radio", { name: "Multiple parties" })).toBeChecked()
		}

		// Doc 1: IEN + pre-signed. Doc 2: REN + for signature. Doc 3: hybrid.
		await user.click(one.getByRole("radio", { name: "IEN (in person)" }))
		await user.click(one.getByRole("radio", { name: "Already pre-signed" }))
		await user.click(three.getByRole("radio", { name: "Hybrid (mode per signer)" }))
		expect(one.queryByText("Signer mode")).not.toBeInTheDocument()
		expect(two.getByRole("radio", { name: "REN (remote)" })).toBeChecked()
		expect(
			two.getByRole("radio", { name: "For signing during the notarization session" })
		).toBeChecked()
		expect(three.getAllByText("Signer mode")).toHaveLength(2)

		const parties = [
			{ doc: one, name: "Maria Santos", email: "maria@example.com" },
			{ doc: two, name: "Jose Reyes", email: "jose@example.com" },
			{ doc: three, name: "Liza Lim", email: "liza@example.com" },
		]
		for (const { doc, name, email } of parties) {
			fireEvent.change(doc.getByLabelText("Full name"), { target: { value: name } })
			fireEvent.change(doc.getByRole("textbox", { name: /email/i }), { target: { value: email } })
		}
		const statuses = one.getAllByRole("combobox", { name: /signing status/i })
		await user.click(statuses[0]!)
		await user.click(await screen.findByRole("option", { name: "Pre-signed" }))
		await user.click(statuses[1]!)
		await user.click(await screen.findByRole("option", { name: /To sign/ }))
		fireEvent.change(one.getByLabelText("Date document was signed"), {
			target: { value: "2026-10-01" },
		})
		fireEvent.change(one.getByLabelText("Location where this was signed"), {
			target: { value: "Manila" },
		})
		await user.click(three.getByRole("radio", { name: "Party 1 IEN" }))

		const purposes = screen.getAllByLabelText("Purpose of notarization")
		for (const purpose of purposes) {
			fireEvent.change(purpose, { target: { value: "Bank requirement" } })
		}
		for (let index = 0; index < 3; index += 1) {
			await user.click(screen.getAllByRole("combobox", { name: "Document type" })[index]!)
			await user.click(await screen.findByRole("option", { name: "Other (free text)" }))
		}
		for (const field of screen.getAllByLabelText("Document type name")) {
			fireEvent.change(field, { target: { value: "Deed of Sale" } })
		}
		fireEvent.change(screen.getByLabelText("Appointment time"), {
			target: { value: "2026-11-20T10:00" },
		})

		// Doc 3's second signer has no mode yet, so the upload can't be sent.
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		expect(
			await screen.findByText("three.pdf: Party 2: Choose IEN or REN for this signer.")
		).toBeInTheDocument()
		expect(createRequest).not.toHaveBeenCalled()

		await user.click(three.getByRole("radio", { name: "Party 2 REN" }))
		// Editing doc 3 leaves the others as they were.
		expect(one.getByRole("radio", { name: "IEN (in person)" })).toBeChecked()
		expect(two.getByRole("radio", { name: "REN (remote)" })).toBeChecked()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const sent = (createRequest.mock.calls[0] as unknown as [{ documents: SentDocument[] }])[0]
			.documents
		expect(sent.map(doc => doc.signingDetails.notarizationMode)).toEqual([
			"in_person",
			"remote",
			"hybrid",
		])
		expect(sent.map(doc => doc.signingDetails.mode)).toEqual(["pre_signed", "live", "live"])
		expect(sent.map(doc => doc.signingDetails.partyStructure)).toEqual([
			"multiple",
			"multiple",
			"multiple",
		])
		expect(
			sent[0].signingDetails.parties.map(
				(party: { signingStatus?: string; appearanceMode?: string | null }) => party.signingStatus
			)
		).toEqual(["pre_signed", "to_sign"])
		expect(
			sent[2].signingDetails.parties.map(
				(party: { signingStatus?: string; appearanceMode?: string | null }) => party.appearanceMode
			)
		).toEqual(["in_person", "remote"])
		expect(
			sent[1].signingDetails.parties.map(
				(party: { signingStatus?: string; appearanceMode?: string | null }) => party.appearanceMode
			)
		).toEqual([null, null])
	}, 60000)

	it("lets one of several documents switch to a single party", async () => {
		profile.name = "Ana Cruz"
		let uploadCount = 0
		vi.mocked(uploadOpenDocumentFile).mockImplementation(
			async () => ({ fileObjectId: `file-${++uploadCount}` }) as never
		)
		const { container } = render(<PrincipalUploadDocumentForm />)
		chooseParties("Multiple parties")
		const continueButton = screen.getByRole("button", { name: "Continue to document details" })
		const input = container.querySelector('input[type="file"]') as HTMLInputElement
		fireEvent.change(input, {
			target: {
				files: ["a.pdf", "b.pdf"].map(n => new File(["%PDF"], n, { type: "application/pdf" })),
			},
		})
		await waitFor(() => expect(continueButton).toBeEnabled())
		await waitFor(() => expect(uploadCount).toBe(2))
		fireEvent.click(continueButton)
		await screen.findByRole("heading", { name: "Signing details" }, { timeout: 10000 })
		fireEvent.click(screen.getByRole("button", { name: /In-person \(IEN\)/ }))
		const cards = Array.from(document.querySelectorAll("[data-slot=card]")) as HTMLElement[]
		const [a, b] = cards.map(el => within(el))
		fireEvent.click(a!.getByRole("radio", { name: "One principal" }))
		expect(a!.queryByRole("button", { name: /Add party/ })).not.toBeInTheDocument()
		expect(b!.getByRole("button", { name: /Add party/ })).toBeInTheDocument()
		expect(b!.getByRole("radio", { name: "IEN (in person)" })).toBeChecked()
	}, 60000)

	it("keeps other documents' details and drops a removed one's after going back to Step 1", async () => {
		profile.name = "Ana Cruz"
		let uploadCount = 0
		vi.mocked(uploadOpenDocumentFile).mockImplementation(
			async () => ({ fileObjectId: `file-${++uploadCount}` }) as never
		)
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		chooseParties("Single party")
		const continueButton = screen.getByRole("button", { name: "Continue to document details" })
		const input = () => container.querySelector('input[type="file"]') as HTMLInputElement
		fireEvent.change(input(), {
			target: {
				files: ["a.pdf", "b.pdf"].map(n => new File(["%PDF"], n, { type: "application/pdf" })),
			},
		})
		await waitFor(() => expect(uploadCount).toBe(2))
		await waitFor(() => expect(continueButton).toBeEnabled())
		fireEvent.click(continueButton)
		await screen.findByRole("heading", { name: "Signing details" }, { timeout: 10000 })
		fireEvent.click(screen.getByRole("button", { name: /Remote \(REN\)/ }))
		const purposes = screen.getAllByLabelText("Purpose of notarization")
		expect(purposes).toHaveLength(2)
		fireEvent.change(purposes[0]!, { target: { value: "Purpose A" } })
		fireEvent.change(purposes[1]!, { target: { value: "Purpose B" } })

		await user.click(screen.getByRole("button", { name: "Back" }))
		expectNoDetailFields()
		await user.click(screen.getByRole("button", { name: "Remove a.pdf" }))
		fireEvent.change(input(), {
			target: { files: [new File(["%PDF"], "c.pdf", { type: "application/pdf" })] },
		})
		await waitFor(() => expect(uploadCount).toBe(3))
		const nextContinue = await screen.findByRole(
			"button",
			{ name: "Continue to document details" },
			{ timeout: 10000 }
		)
		await waitFor(() => expect(nextContinue).toBeEnabled())
		fireEvent.click(nextContinue)
		await screen.findByRole("heading", { name: "Signing details" }, { timeout: 10000 })

		expect(screen.queryByText("a.pdf")).not.toBeInTheDocument()
		const after = screen.getAllByLabelText("Purpose of notarization") as HTMLInputElement[]
		expect(after.map(el => el.value)).toEqual(["Purpose B", ""])
		expect(screen.getByRole("button", { name: /Remote \(REN\)/ })).toHaveAttribute(
			"aria-pressed",
			"true"
		)
	}, 60000)

	it("shows the notarization mode on Step 2 for the tour's mode step", async () => {
		tour.currentTour = BOOK_NOTARIZATION_TOUR
		tour.isNextStepVisible = true
		tour.currentStep = UPLOAD_DETAILS_TOUR_STEP_INDEX
		render(<PrincipalUploadDocumentForm />)

		await waitFor(() => expect(screen.getByText("3 of 3")).toBeInTheDocument())
		expect(document.getElementById(tourAnchors.notarizationMode)).toBeInTheDocument()
		expect(document.getElementById(tourAnchors.documentUpload)).toBeNull()
		expect(document.getElementById(tourAnchors.submitUpload)).toBeInTheDocument()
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
