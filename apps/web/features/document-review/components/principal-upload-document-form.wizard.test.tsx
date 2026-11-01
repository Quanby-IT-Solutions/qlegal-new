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
	fireEvent.change(input, {
		target: { files: names.map(n => new File(["%PDF"], n, { type: "application/pdf" })) },
	})
	const continueButton = await screen.findByRole(
		"button",
		{ name: "Continue to document details" },
		{ timeout: 10000 }
	)
	await waitFor(() => expect(continueButton).toBeEnabled(), { timeout: 10000 })
	return continueButton
}

async function reachDocumentDetails(container: HTMLElement, names: string[] = ["deed.pdf"]) {
	const continueButton = await uploadFiles(container, names)
	fireEvent.click(continueButton)
	await screen.findByRole("heading", { name: "Document details" }, { timeout: 10000 })
}

function card(name: string) {
	return within(screen.getByLabelText(name, { selector: "div" }))
}

async function fillDocumentInfo(user: ReturnType<typeof userEvent.setup>, index = 0) {
	fireEvent.change(screen.getAllByLabelText("Purpose of notarization")[index]!, {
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

	it("Step 1 is upload only and needs a file to continue", async () => {
		const { container } = render(<PrincipalUploadDocumentForm />)

		expect(screen.getByText("1 of 2")).toBeInTheDocument()
		expect(screen.getByText("Upload documents")).toBeInTheDocument()
		expect(screen.getByText(/Drag and drop PDF files here/i)).toBeInTheDocument()
		expect(screen.queryByText("How many parties sign this document?")).not.toBeInTheDocument()
		expect(screen.queryByRole("radiogroup", { name: "Party type" })).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Purpose of notarization")).not.toBeInTheDocument()
		expect(screen.queryByText("Preferred notarization appointment")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Continue to document details" })).toBeDisabled()

		await reachDocumentDetails(container)
		expect(screen.getByText("2 of 2")).toBeInTheDocument()
		expect(screen.getByText("Preferred notarization appointment")).toBeInTheDocument()
		expect(screen.getByRole("radiogroup", { name: "Party type" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
	})

	it("shows inline errors and submits a single pre-signed party with the uploader as client", async () => {
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		expect(
			await screen.findByText(/deed\.pdf: Choose single party or multiple parties/i)
		).toBeInTheDocument()
		expect(createRequest).not.toHaveBeenCalled()

		const doc = card("deed.pdf")
		pick(doc, "Party type", "Single party")
		expect(doc.queryByRole("radio", { name: "Hybrid" })).not.toBeInTheDocument()
		const you = within(doc.getByRole("group", { name: "Your details" }))
		expect(you.getByLabelText("Name")).toHaveValue("Ana Cruz")
		expect(you.getByLabelText("Name")).toHaveAttribute("readonly")
		expect(you.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument()
		pick(doc, "Notarization mode", "In-person (IEN)")
		pick(you, "Capacity", "Individual")
		pick(you, "Signing type", "Pre-signed")
		expect(you.getByLabelText("Date signed")).toBeInTheDocument()
		fireEvent.change(you.getByLabelText("Date signed"), { target: { value: "2026-10-30" } })
		fireEvent.change(you.getByLabelText("Location signed"), {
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
	}, 60000)

	it("multiple parties: hides capacity for witnesses, needs a method per signer under hybrid and keeps spaces in names", async () => {
		const user = userEvent.setup()
		const { container } = render(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)
		const doc = card("deed.pdf")
		pick(doc, "Party type", "Multiple parties")
		pick(doc, "Notarization mode", "Hybrid")

		const you = within(doc.getByRole("group", { name: "Your details" }))
		pick(you, "Capacity", "Individual")
		pick(you, "Signing type", "For signature")
		expect(you.queryByLabelText("Date signed")).not.toBeInTheDocument()
		pick(you, "Signing method", "Remote (REN)")
		expect(you.queryByRole("radiogroup", { name: "Capacity" })).not.toBeInTheDocument()
		expect(you.getByText("Capacity: Individual (required for REN)")).toBeInTheDocument()

		const two = within(doc.getByRole("group", { name: "Signer 2" }))
		fireEvent.change(two.getByLabelText("First name"), { target: { value: "Maria Clara" } })
		fireEvent.change(two.getByLabelText("Middle name (optional)"), {
			target: { value: "de la" },
		})
		fireEvent.change(two.getByLabelText("Last name"), { target: { value: "Dela Cruz" } })
		fireEvent.change(two.getByLabelText("Email"), { target: { value: "maria@example.com" } })
		pick(two, "Role", "Witness")
		expect(two.queryByRole("radiogroup", { name: "Capacity" })).not.toBeInTheDocument()
		pick(two, "Signing type", "For signature")
		await fillDocumentInfo(user)
		setAppointment()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		expect(
			await screen.findByText(/deed\.pdf: Signer 2: Choose REN or IEN for this signer/i)
		).toBeInTheDocument()
		expect(createRequest).not.toHaveBeenCalled()

		pick(two, "Signing method", "In-person (IEN)")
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

		pick(one, "Party type", "Single party")
		pick(one, "Notarization mode", "Remote (REN)")
		expect(two.queryByRole("group", { name: "Your details" })).not.toBeInTheDocument()
		pick(two, "Party type", "Single party")
		pick(two, "Notarization mode", "In-person (IEN)")
		expect(
			within(one.getByRole("radiogroup", { name: "Notarization mode" })).getByRole("radio", {
				name: "Remote (REN)",
			})
		).toHaveAttribute("aria-checked", "true")

		const youOne = within(one.getByRole("group", { name: "Your details" }))
		expect(youOne.queryByRole("radiogroup", { name: "Capacity" })).not.toBeInTheDocument()
		expect(youOne.getByText("Capacity: Individual (required for REN)")).toBeInTheDocument()
		pick(youOne, "Signing type", "For signature")
		const youTwo = within(two.getByRole("group", { name: "Your details" }))
		pick(youTwo, "Capacity", "Representative")
		pick(youTwo, "Signing type", "For signature")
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
		pick(one, "Party type", "Multiple parties")
		pick(two, "Party type", "Multiple parties")
		pick(one, "Notarization mode", "Remote (REN)")
		pick(two, "Notarization mode", "In-person (IEN)")

		// The uploader is pre-filled on both documents.
		for (const scope of [one, two]) {
			const you = within(scope.getByRole("group", { name: "Your details" }))
			expect(you.getByLabelText("Name")).toHaveValue("Ana Cruz")
			if (scope === two) pick(you, "Capacity", "Individual")
			pick(you, "Signing type", "For signature")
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
			pick(signer, "Role", "Witness")
			pick(signer, "Signing type", "For signature")
		}

		fillSigner(one, "Signer 2", "Ben", "Reyes", "ben@example.com")
		// Adding signers on doc two leaves doc one alone.
		await user.click(two.getByRole("button", { name: "Add signer" }))
		await user.click(two.getByRole("button", { name: "Add signer" }))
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
		const purposes = screen.getAllByLabelText("Purpose of notarization")
		fireEvent.change(purposes[0]!, { target: { value: "Purpose A" } })
		fireEvent.change(purposes[1]!, { target: { value: "Purpose B" } })
		pick(card("b.pdf"), "Party type", "Multiple parties")

		await user.click(screen.getByRole("button", { name: "Back" }))
		expect(screen.getByText("1 of 2")).toBeInTheDocument()
		expect(screen.queryByLabelText("Purpose of notarization")).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Remove a.pdf" }))
		const continueButton = await screen.findByRole(
			"button",
			{ name: "Continue to document details" },
			{ timeout: 10000 }
		)
		await waitFor(() => expect(continueButton).toBeEnabled(), { timeout: 10000 })
		await user.click(continueButton)
		await screen.findByRole("heading", { name: "Document details" }, { timeout: 10000 })

		const after = screen.getAllByLabelText("Purpose of notarization") as HTMLInputElement[]
		expect(after.map(el => el.value)).toEqual(["Purpose B"])
		expect(
			within(card("b.pdf").getByRole("radiogroup", { name: "Party type" })).getByRole("radio", {
				name: "Multiple parties",
			})
		).toHaveAttribute("aria-checked", "true")
		expect(createRequest).not.toHaveBeenCalled()
	}, 60000)

	it("locks every document to REN when the request is REN-only", async () => {
		const { container } = render(<PrincipalUploadDocumentForm lockNotarizationRen />)
		await reachDocumentDetails(container)
		const doc = card("deed.pdf")
		pick(doc, "Party type", "Single party")
		expect(doc.queryByRole("radiogroup", { name: "Notarization mode" })).not.toBeInTheDocument()
		expect(doc.getByText("Notarization mode: Remote (REN)")).toBeInTheDocument()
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
		expect(
			screen.queryByRole("button", { name: "Continue to document details" })
		).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
		expect(dropzoneBeforeMode()).toBe(true)
		expect(screen.queryByRole("heading", { name: "Signing details" })).not.toBeInTheDocument()
	})
})
