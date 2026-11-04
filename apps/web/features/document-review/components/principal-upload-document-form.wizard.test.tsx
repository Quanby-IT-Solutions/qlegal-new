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

vi.mock("@/features/appointments/lib/convert-file-to-pdf", () => ({
	MEETING_DOCUMENT_ACCEPT: "application/pdf",
	MEETING_DOCUMENT_HINT_NO_TOTAL_LIMIT: "PDF only",
	meetingDocumentHintForLimitMb: () => "PDF only",
	ensureMeetingDocumentPdf: vi.fn(async (file: File) => file),
}))

vi.mock("@/features/appointments/lib/upload-appointment-file", () => ({
	uploadDocumentReviewFile: vi.fn(),
	uploadOpenDocumentFile: vi.fn(async () => ({ fileObjectId: "file-1" })),
}))

function dropzoneBeforeMode(): boolean {
	const dropzone = screen.getByText(/Drag and drop PDF files here/i)
	const mode = screen.getByText(/^(Select )?Mode of (Notarization|Consultation)$/)
	return Boolean(dropzone.compareDocumentPosition(mode) & Node.DOCUMENT_POSITION_FOLLOWING)
}

type SentParty = {
	name?: string
	firstName?: string
	middleName?: string | null
	lastName?: string
	email?: string | null
	role?: string
	signingStatus?: string
	appearanceMode?: string | null
	principalCapacity?: string | null
	signedAt?: string | null
	signedLocation?: string | null
}

type SentDocument = {
	signingDetails: {
		notarizationMode?: string | null
		mode: string
		partyStructure: string
		parties: SentParty[]
	}
}

function sentPayload() {
	return (
		createRequest.mock.calls[0] as unknown as [
			{ sessionMode?: string; documents: SentDocument[]; clientAppearanceMode?: string },
		]
	)[0]
}

async function uploadFiles(container: HTMLElement, names: string[]) {
	const input = container.querySelector('input[type="file"]') as HTMLInputElement
	const files = names.map(n => new File(["%PDF-1.4"], n, { type: "application/pdf" }))
	Object.defineProperty(input, "files", { configurable: true, value: files })
	fireEvent.change(input)
	// Upload finishes when each file chip is on screen; under full-suite load the CTA
	// briefly reads "Uploading…" so wait for chips before asserting the Next label.
	for (const name of names) {
		await screen.findByRole("button", { name: `Remove ${name}` }, { timeout: 20_000 })
	}
	const continueButton = await screen.findByRole(
		"button",
		{ name: "Next: Document details" },
		{ timeout: 20_000 }
	)
	await waitFor(() => expect(continueButton).toBeEnabled(), { timeout: 20_000 })
	return continueButton
}

async function reachDocumentDetails(container: HTMLElement, names: string[] = ["deed.pdf"]) {
	const continueButton = await uploadFiles(container, names)
	fireEvent.click(continueButton)
	await screen.findByRole("heading", { name: "Document details" }, { timeout: 20_000 })
}

function card(name: string) {
	return within(screen.getByLabelText(name, { selector: "div" }))
}

async function fillDocumentInfo(user: ReturnType<typeof userEvent.setup>, index = 0) {
	fireEvent.change(screen.getAllByLabelText("Purpose of notarization or notarial request")[index]!, {
		target: { value: "Bank requirement" },
	})
	await user.click(screen.getAllByRole("combobox", { name: "Document type" })[index]!)
	await user.click(await screen.findByRole("option", { name: "Other (free text)" }))
	fireEvent.change(screen.getAllByLabelText("Document type name")[index]!, {
		target: { value: "Deed of Sale" },
	})
}

function setAppointment() {
	fireEvent.change(screen.getByLabelText("Appointment time"), {
		target: { value: "2026-11-20T10:00" },
	})
}

function pick(scope: ReturnType<typeof within>, group: string, option: string) {
	fireEvent.click(
		within(scope.getByRole("radiogroup", { name: group })).getByRole("radio", { name: option })
	)
}

describe("PrincipalUploadDocumentForm wizard", () => {
	beforeEach(() => {
		profile.name = "Ana Cruz"
		directory.data = []
		createRequest.mockClear()
		tour.currentTour = null
		tour.currentStep = 0
		tour.isNextStepVisible = false
		Element.prototype.scrollIntoView = vi.fn()
		let uploadCount = 0
		vi.mocked(uploadOpenDocumentFile).mockImplementation(
			async () => ({ fileObjectId: `file-${++uploadCount}` }) as never
		)
	})

	it(
		"Step 1 is upload only and needs a file to continue",
		async () => {
			const { container } = render(<PrincipalUploadDocumentForm />)

			expect(screen.getByText("1 of 2")).toBeInTheDocument()
			expect(screen.getByText("Upload documents")).toBeInTheDocument()
			expect(screen.getByText(/Drag and drop PDF files here/i)).toBeInTheDocument()
			expect(screen.queryByText("How many parties sign this document?")).not.toBeInTheDocument()
			expect(
				screen.queryByRole("radiogroup", { name: "Who signs this document?" })
			).not.toBeInTheDocument()
			expect(screen.queryByLabelText("Purpose of notarization or notarial request")).not.toBeInTheDocument()
			expect(screen.queryByText("Preferred notarization appointment")).not.toBeInTheDocument()
			expect(screen.queryByRole("button", { name: "Back to upload" })).not.toBeInTheDocument()
			expect(screen.getByRole("button", { name: "Next: Document details" })).toBeDisabled()

			await reachDocumentDetails(container)
			expect(screen.getByText("2 of 2")).toBeInTheDocument()
			expect(screen.getByText("Preferred notarization appointment")).toBeInTheDocument()
			expect(
				screen.getByRole("radiogroup", { name: "Who signs this document?" })
			).toBeInTheDocument()
			expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
		},
		60_000
	)

	it(
		"shows inline errors and submits a single pre-signed party with the uploader as client",
		async () => {
			const user = userEvent.setup()
			const { container } = render(<PrincipalUploadDocumentForm />)
			await reachDocumentDetails(container)

			await user.click(screen.getByRole("button", { name: "Submit request" }))
			expect(
				await screen.findByText(/deed\.pdf: Choose who signs this document/i)
			).toBeInTheDocument()
			expect(createRequest).not.toHaveBeenCalled()

			const doc = card("deed.pdf")
			pick(doc, "Who signs this document?", "Only me (single party)")
			expect(doc.queryByRole("radio", { name: "Hybrid" })).not.toBeInTheDocument()
			const you = within(doc.getByRole("group", { name: "Your details" }))
			expect(you.getByLabelText("Name")).toHaveValue("Ana Cruz")
			expect(you.getByLabelText("Name")).toHaveAttribute("readonly")
			expect(you.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument()
			pick(doc, "How will you meet the notary?", "In person (IEN)")
			pick(you, "Who are you signing for?", "Myself (individual)")
			pick(you, "Have you already signed this document?", "Yes, already signed (pre-signed)")
			expect(you.getByLabelText("Date signed")).toBeInTheDocument()
			fireEvent.change(you.getByLabelText("Date signed"), { target: { value: "2026-10-30" } })
			fireEvent.change(you.getByLabelText("Place signed"), {
				target: { value: "Quezon City" },
			})
			await fillDocumentInfo(user)
			setAppointment()

			await user.click(screen.getByRole("button", { name: "Submit request" }))
			await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
			const payload = sentPayload()
			expect(payload.sessionMode).toBe("in_person")
			const details = payload.documents[0]!.signingDetails
			expect(details.partyStructure).toBe("individual")
			expect(details.mode).toBe("pre_signed")
			expect(details.notarizationMode).toBe("in_person")
			expect(details.parties).toHaveLength(1)
			expect(details.parties[0]).toMatchObject({
				principalCapacity: "individual",
				signingStatus: "pre_signed",
				signedLocation: "Quezon City",
			})
		},
		60_000
	)

	it("multiple parties: hides capacity for witnesses, needs a method per signer under hybrid and keeps spaces in names", async () => {
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)
		const doc = card("deed.pdf")
		pick(doc, "Who signs this document?", "Me and others (multiple parties)")
		pick(doc, "How will you meet the notary?", "Hybrid")

		const you = within(doc.getByRole("group", { name: "Your details" }))
		pick(you, "Who are you signing for?", "Myself (individual)")
		pick(you, "Have you already signed this document?", "No, not yet (for signature)")
		expect(you.queryByLabelText("Date signed")).not.toBeInTheDocument()
		pick(you, "How will this signer join?", "Online (REN)")
		expect(
			you.queryByRole("radiogroup", { name: "Who are you signing for?" })
		).not.toBeInTheDocument()
		expect(you.getByText("Myself (individual, locked)")).toBeInTheDocument()
		expect(you.getByText("Principal (locked)")).toBeInTheDocument()
		expect(you.getByText(/always sign as a party to the document/)).toBeInTheDocument()
		expect(you.getByText(/only allows signing in your own name/)).toBeInTheDocument()
		expect(doc.getAllByText("Join by video call from anywhere.").length).toBeGreaterThan(0)

		const two = within(doc.getByRole("group", { name: "Signer 2" }))
		fireEvent.change(two.getByLabelText("First name"), { target: { value: "Maria Clara" } })
		fireEvent.change(two.getByLabelText("Middle name (optional)"), {
			target: { value: "de la" },
		})
		fireEvent.change(two.getByLabelText("Last name"), { target: { value: "Dela Cruz" } })
		fireEvent.change(two.getByLabelText("Email"), { target: { value: "maria@example.com" } })
		pick(two, "What is this person's role?", "Witness")
		expect(
			two.queryByRole("radiogroup", { name: "Who is this person signing for?" })
		).not.toBeInTheDocument()
		pick(two, "Has this person already signed the document?", "No, not yet (for signature)")
		await fillDocumentInfo(user)
		setAppointment()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		expect(
			await screen.findByText(/deed\.pdf: Signer 2: Choose how this signer will join/i)
		).toBeInTheDocument()
		expect(createRequest).not.toHaveBeenCalled()

		pick(two, "How will this signer join?", "In person (IEN)")
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const payload = sentPayload()
		expect(payload.sessionMode).toBe("hybrid")
		const details = payload.documents[0]!.signingDetails
		expect(details.partyStructure).toBe("multiple")
		expect(details.mode).toBe("live")
		expect(details.parties.map(p => p.appearanceMode)).toEqual(["remote", "in_person"])
		expect(details.parties.map(p => p.signingStatus)).toEqual(["to_sign", "to_sign"])
		expect(details.parties[0]!.principalCapacity).toBe("individual")
		expect(details.parties[1]).toMatchObject({
			firstName: "Maria Clara",
			lastName: "Dela Cruz",
			role: "witness",
		})
		expect(details.parties[1]!.name).toContain("Maria Clara")
		expect(details.parties[1]!.name).toContain("Dela Cruz")
	}, 60000)

	it("keeps each document's details separate and sends the request mode as hybrid when they differ", async () => {
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		const one = card("one.pdf")
		const two = card("two.pdf")

		pick(one, "Who signs this document?", "Only me (single party)")
		pick(one, "How will you meet the notary?", "Online (REN)")
		expect(two.queryByRole("group", { name: "Your details" })).not.toBeInTheDocument()
		pick(two, "Who signs this document?", "Only me (single party)")
		pick(two, "How will you meet the notary?", "In person (IEN)")
		expect(
			within(one.getByRole("radiogroup", { name: "How will you meet the notary?" })).getByRole(
				"radio",
				{
					name: "Online (REN)",
				}
			)
		).toHaveAttribute("aria-checked", "true")

		const youOne = within(one.getByRole("group", { name: "Your details" }))
		expect(
			youOne.queryByRole("radiogroup", { name: "Who are you signing for?" })
		).not.toBeInTheDocument()
		expect(youOne.getByText("Myself (individual, locked)")).toBeInTheDocument()
		pick(youOne, "Have you already signed this document?", "No, not yet (for signature)")
		const youTwo = within(two.getByRole("group", { name: "Your details" }))
		pick(youTwo, "Who are you signing for?", "Someone else (representative)")
		pick(youTwo, "Have you already signed this document?", "No, not yet (for signature)")
		await fillDocumentInfo(user, 0)
		await fillDocumentInfo(user, 1)
		setAppointment()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const payload = sentPayload()
		expect(payload.sessionMode).toBe("hybrid")
		expect(payload.documents.map(d => d.signingDetails.notarizationMode)).toEqual([
			"remote",
			"in_person",
		])
		expect(payload.documents.map(d => d.signingDetails.parties[0]!.principalCapacity)).toEqual([
			"individual",
			"representative",
		])
		expect(payload.documents.map(d => d.signingDetails.parties[0]!.signingStatus)).toEqual([
			"to_sign",
			"to_sign",
		])
	}, 60000)

	it("gives each document its own signer list with the uploader on every one", async () => {
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		const one = card("one.pdf")
		const two = card("two.pdf")
		pick(one, "Who signs this document?", "Me and others (multiple parties)")
		pick(two, "Who signs this document?", "Me and others (multiple parties)")
		pick(one, "How will you meet the notary?", "Online (REN)")
		pick(two, "How will you meet the notary?", "In person (IEN)")

		// The uploader is pre-filled on both documents.
		for (const scope of [one, two]) {
			const you = within(scope.getByRole("group", { name: "Your details" }))
			expect(you.getByLabelText("Name")).toHaveValue("Ana Cruz")
			if (scope === two) pick(you, "Who are you signing for?", "Myself (individual)")
			pick(you, "Have you already signed this document?", "No, not yet (for signature)")
		}

		function fillSigner(
			scope: ReturnType<typeof within>,
			label: string,
			first: string,
			last: string,
			email: string
		) {
			const signer = within(scope.getByRole("group", { name: label }))
			fireEvent.change(signer.getByLabelText("First name"), { target: { value: first } })
			fireEvent.change(signer.getByLabelText("Last name"), { target: { value: last } })
			fireEvent.change(signer.getByLabelText("Email"), { target: { value: email } })
			pick(signer, "What is this person's role?", "Witness")
			pick(signer, "Has this person already signed the document?", "No, not yet (for signature)")
		}

		fillSigner(one, "Signer 2", "Ben", "Reyes", "ben@example.com")
		// Adding signers on doc two leaves doc one alone.
		await user.click(two.getByRole("button", { name: "Add another signer" }))
		await user.click(two.getByRole("button", { name: "Add another signer" }))
		expect(two.getAllByRole("group")).toHaveLength(4)
		expect(one.getAllByRole("group")).toHaveLength(2)
		fillSigner(two, "Signer 2", "Carla", "Santos", "carla@example.com")
		fillSigner(two, "Signer 3", "Dan", "Lim", "dan@example.com")
		fillSigner(two, "Signer 4", "Eva", "Tan", "eva@example.com")

		// Removing a signer on doc two leaves doc one alone.
		await user.click(two.getByRole("button", { name: "Remove signer 4" }))
		expect(two.getAllByRole("group")).toHaveLength(3)
		expect(one.getAllByRole("group")).toHaveLength(2)
		expect(
			within(one.getByRole("group", { name: "Signer 2" })).getByLabelText("First name")
		).toHaveValue("Ben")

		await fillDocumentInfo(user, 0)
		await fillDocumentInfo(user, 1)
		setAppointment()
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))

		const [docOne, docTwo] = sentPayload().documents
		const names = (doc: SentDocument | undefined) =>
			doc!.signingDetails.parties.map(party => party.name)
		expect(names(docOne)).toEqual(["Ana Cruz", "Ben Reyes"])
		expect(names(docTwo)).toEqual(["Ana Cruz", "Carla Santos", "Dan Lim"])
		expect(docOne!.signingDetails.parties.map(party => party.email)).toEqual([
			null,
			"ben@example.com",
		])
		expect(docTwo!.signingDetails.parties.map(party => party.email)).toEqual([
			null,
			"carla@example.com",
			"dan@example.com",
		])
	}, 60000)

	it("returns to Step 1 on Back and keeps the remaining document's details", async () => {
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["a.pdf", "b.pdf"])
		const purposes = screen.getAllByLabelText("Purpose of notarization or notarial request")
		fireEvent.change(purposes[0]!, { target: { value: "Purpose A" } })
		fireEvent.change(purposes[1]!, { target: { value: "Purpose B" } })
		pick(card("b.pdf"), "Who signs this document?", "Me and others (multiple parties)")

		await user.click(screen.getByRole("button", { name: "Back to upload" }))
		expect(screen.getByText("1 of 2")).toBeInTheDocument()
		expect(screen.queryByLabelText("Purpose of notarization or notarial request")).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Remove a.pdf" }))
		const continueButton = await screen.findByRole(
			"button",
			{ name: "Next: Document details" },
			{ timeout: 10000 }
		)
		await waitFor(() => expect(continueButton).toBeEnabled(), { timeout: 10000 })
		await user.click(continueButton)
		await screen.findByRole("heading", { name: "Document details" }, { timeout: 10000 })

		const after = screen.getAllByLabelText("Purpose of notarization or notarial request") as HTMLInputElement[]
		expect(after.map(el => el.value)).toEqual(["Purpose B"])
		expect(
			within(card("b.pdf").getByRole("radiogroup", { name: "Who signs this document?" })).getByRole(
				"radio",
				{
					name: "Me and others (multiple parties)",
				}
			)
		).toHaveAttribute("aria-checked", "true")
		expect(createRequest).not.toHaveBeenCalled()
	}, 60000)

	it("locks every document to REN when the request is REN-only", async () => {
		const { container } = render(<PrincipalUploadDocumentForm lockNotarizationRen />)
		await reachDocumentDetails(container)
		const doc = card("deed.pdf")
		pick(doc, "Who signs this document?", "Only me (single party)")
		expect(
			doc.queryByRole("radiogroup", { name: "How will you meet the notary?" })
		).not.toBeInTheDocument()
		expect(doc.getByText("Online (REN) (locked)")).toBeInTheDocument()
		expect(doc.getByText(/every document uses the same mode/)).toBeInTheDocument()
	})

	it("hides the service cards when the tab already chose notarization", async () => {
		const { container } = render(<PrincipalUploadDocumentForm lockedPurpose="notarization" />)
		await reachDocumentDetails(container)
		expect(screen.queryByRole("button", { name: "Consultation" })).not.toBeInTheDocument()
		expect(document.body.textContent).not.toMatch(/available notary/)
	})

	it("stays on the upload step at the tour's upload step and shows details at the details step", async () => {
		tour.currentTour = BOOK_NOTARIZATION_TOUR
		tour.isNextStepVisible = true
		tour.currentStep = UPLOAD_FORM_TOUR_STEP_INDEX
		const { rerender } = render(<PrincipalUploadDocumentForm />)
		expect(document.getElementById(tourAnchors.documentUpload)).toBeInTheDocument()
		expect(document.getElementById(tourAnchors.documentDetails)).toBeNull()

		tour.currentStep = UPLOAD_DETAILS_TOUR_STEP_INDEX
		rerender(<PrincipalUploadDocumentForm />)
		await waitFor(() => expect(screen.getByText("2 of 2")).toBeInTheDocument())
		expect(document.getElementById(tourAnchors.documentDetails)).toBeInTheDocument()
		expect(document.getElementById(tourAnchors.documentUpload)).toBeNull()
		expect(document.getElementById(tourAnchors.submitUpload)).toBeInTheDocument()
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
		expect(screen.queryByRole("button", { name: "Next: Document details" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
		expect(dropzoneBeforeMode()).toBe(true)
		expect(screen.queryByRole("heading", { name: "Signing details" })).not.toBeInTheDocument()
	})

	it("asks for a professional before any consultation fields — consultations are direct-only", () => {
		directory.data = []
		render(<PrincipalUploadDocumentForm lockedPurpose="consultation" />)

		expect(screen.getByText(/booked directly with a lawyer or ENP/i)).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /browse professionals/i })).toBeInTheDocument()
		// The booking fields wait for the pick; an unassigned request would land in the shared
		// pool no lawyer can browse, so the submit stays refused until a professional is chosen.
		expect(screen.queryByLabelText("Description (optional)")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled()
	})

	it("shows the consultation fields once a professional is locked", () => {
		directory.data = []
		render(
			<PrincipalUploadDocumentForm
				lockConsultationRen
				lockedEnp={{ id: "enp_1", displayName: "Atty. Maria Santos", source: "directory" }}
			/>
		)

		expect(screen.queryByText(/booked directly with a lawyer or ENP/i)).not.toBeInTheDocument()
		expect(screen.getByLabelText("Description (optional)")).toBeInTheDocument()
	})
})
