/// <reference types="@testing-library/jest-dom" />

import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { isoToManilaDateTimeLocal, manilaDateTimeLocalToIso } from "@/core/lib/manila-date-bounds"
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
		city?: string
		province?: string
		specializations?: string[]
		baseFee?: number
		avatarUrl?: string | null
	}>,
}))

const profile = vi.hoisted(() => ({
	name: "",
	firstName: "",
	middleName: "",
	lastName: "",
	nameSuffix: "",
	firmBranding: null as { name?: string; firmName?: string } | null,
}))

const createRequest = vi.hoisted(() => vi.fn(async () => ({ id: "req_1" })))
const updateProfile = vi.hoisted(() => vi.fn(async () => ({})))
const toastError = vi.hoisted(() => vi.fn())

vi.mock("sonner", () => ({
	toast: {
		error: (...args: unknown[]) => toastError(...args),
		success: vi.fn(),
		message: vi.fn(),
	},
}))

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
			firstName: profile.firstName,
			middleName: profile.middleName,
			lastName: profile.lastName,
			nameSuffix: profile.nameSuffix,
			email: "client@example.com",
			role: "client",
			firmBranding: profile.firmBranding,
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

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useUpdateAuthProfileMutation: () => ({
		mutateAsync: updateProfile,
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

function renderForm(ui: ReactElement) {
	const client = new QueryClient({
		defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
	})
	const wrapped = render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
	return {
		...wrapped,
		rerenderForm: (next: ReactElement) =>
			wrapped.rerender(<QueryClientProvider client={client}>{next}</QueryClientProvider>),
	}
}

function dropzoneBeforeMode(): boolean {
	const dropzone = screen.getByText(/Drag and drop PDF, Word, or image files here/i)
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
	const continueButton = await screen.findByRole("button", { name: "Next" }, { timeout: 20_000 })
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

function isUploadDocumentVisible(name: string): boolean {
	const node = screen.queryByLabelText(name, { selector: "div" })
	if (!node) return false
	return node.closest("[aria-hidden='true']") === null
}

async function showDocument(user: ReturnType<typeof userEvent.setup>, name: string) {
	if (isUploadDocumentVisible(name)) return
	// Rewind to the first page, then step forward until the card is visible.
	for (let attempt = 0; attempt < 12; attempt++) {
		const previous = screen.queryByRole("button", { name: "Show previous document" })
		if (!(previous instanceof HTMLButtonElement) || previous.disabled) break
		await user.click(previous)
	}
	for (let attempt = 0; attempt < 12; attempt++) {
		if (isUploadDocumentVisible(name)) return
		const next = screen.queryByRole("button", { name: "Show next document" })
		if (!(next instanceof HTMLButtonElement) || next.disabled) break
		await user.click(next)
	}
	expect(isUploadDocumentVisible(name)).toBe(true)
}

async function fillDocumentInfo(
	user: ReturnType<typeof userEvent.setup>,
	scope: ReturnType<typeof within> = within(document.body)
) {
	// The notary picks the document type and notarial act on the quote; the client gives
	// the purpose only.
	void user
	// Purpose moved to the ENP send-quote form; the client no longer types it.
	void scope
}

function setAppointment() {
	// The picker only shows after "Schedule" is picked ("Now" is the default).
	if (!screen.queryByLabelText("Appointment time (PHT)")) {
		fireEvent.click(screen.getByRole("radio", { name: "Schedule" }))
	}
	fireEvent.change(screen.getByLabelText("Appointment time (PHT)"), {
		target: { value: "2099-11-20T10:00" },
	})
}

const PAST_APPOINTMENT = "2020-01-01T12:05"
const FUTURE_APPOINTMENT = "2099-11-20T10:00"
const PAST_APPOINTMENT_MESSAGE = "Choose an appointment time that hasn't passed yet."

function appointmentField() {
	if (!screen.queryByLabelText("Appointment time (PHT)")) {
		fireEvent.click(screen.getByRole("radio", { name: "Schedule" }))
	}
	return screen.getByLabelText("Appointment time (PHT)")
}

function detailsScroller(container: HTMLElement): HTMLElement {
	const scroller = container.querySelector("form .overflow-y-auto")
	if (!(scroller instanceof HTMLElement)) throw new Error("Upload scrollport was not rendered")
	return scroller
}

function box(top: number, height: number): DOMRect {
	return {
		x: 0,
		y: top,
		top,
		left: 0,
		right: 320,
		bottom: top + height,
		width: 320,
		height,
		toJSON() {
			return {}
		},
	} as DOMRect
}

/** Lay the named field below a short modal body so only that scrollport should move. */
function placeFieldBelowFold(scroller: HTMLElement, fieldId: string) {
	const scrollTo = vi.fn()
	scroller.scrollTo = scrollTo
	Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 180 })
	Object.defineProperty(scroller, "scrollTop", { configurable: true, writable: true, value: 0 })
	const original = HTMLElement.prototype.getBoundingClientRect
	HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
		if (this === scroller) return box(0, 180)
		if (this.id === fieldId) return box(700, 44)
		if (this.id === `${fieldId}-helper`) return box(748, 16)
		if (this.id === `${fieldId}-error`) return box(770, 16)
		if (this instanceof HTMLLabelElement && this.htmlFor === fieldId) return box(660, 20)
		return original.call(this)
	}
	return {
		scrollTo,
		restore() {
			HTMLElement.prototype.getBoundingClientRect = original
		},
	}
}

/** Client upload: "Number of signers" replaced the old "Who signs this document?" choice. */
function signerCountStatus(scope: ReturnType<typeof within>) {
	return within(scope.getByRole("group", { name: "Number of signers" })).getByRole("status")
}

function setSignerCount(scope: ReturnType<typeof within>, target: number) {
	const group = within(scope.getByRole("group", { name: "Number of signers" }))
	for (let guard = 0; guard < 25; guard++) {
		const shown = Number.parseInt(group.getByRole("status").textContent ?? "", 10)
		const current = Number.isFinite(shown) ? shown : 0
		if (current === target) return
		fireEvent.click(
			group.getByRole("button", { name: current < target ? "More signers" : "Fewer signers" })
		)
	}
	throw new Error(`Could not set the number of signers to ${target}`)
}

function pick(scope: ReturnType<typeof within>, group: string, option: string) {
	// Client upload: the slim signer rows have no role or "signing for" choice (they default
	// to principal / individual), and "already signed?" is asked once for the document.
	if (
		group === "Who are you signing for?" ||
		group === "Who is this person signing for?" ||
		group === "What is this person's role?"
	)
		return
	if (
		group === "Have you already signed this document?" ||
		group === "Has this person already signed the document?"
	) {
		fireEvent.click(
			within(
				screen.getByRole("radiogroup", { name: "Have you already signed this document?" })
			).getByRole("radio", { name: option })
		)
		return
	}
	if (group === "Who signs this document?") {
		setSignerCount(scope, option.startsWith("Only me") ? 1 : 2)
		return
	}
	fireEvent.click(
		within(scope.getByRole("radiogroup", { name: group })).getByRole("radio", { name: option })
	)
}

describe("PrincipalUploadDocumentForm wizard", () => {
	beforeEach(() => {
		profile.name = "Ana Cruz"
		profile.firstName = "Ana"
		profile.middleName = ""
		profile.lastName = "Cruz"
		profile.nameSuffix = ""
		profile.firmBranding = null
		directory.data = []
		createRequest.mockClear()
		updateProfile.mockClear()
		updateProfile.mockResolvedValue({})
		toastError.mockClear()
		tour.currentTour = null
		tour.currentStep = 0
		tour.isNextStepVisible = false
		Element.prototype.scrollIntoView = vi.fn()
		if (!window.matchMedia) {
			window.matchMedia = (query: string) =>
				({
					matches: false,
					media: query,
					onchange: null,
					addListener: () => {},
					removeListener: () => {},
					addEventListener: () => {},
					removeEventListener: () => {},
					dispatchEvent: () => false,
				}) as MediaQueryList
		}
		let uploadCount = 0
		vi.mocked(uploadOpenDocumentFile).mockImplementation(
			async () => ({ fileObjectId: `file-${++uploadCount}` }) as never
		)
	})

	it("Step 1 is upload only and needs a file to continue", async () => {
		const { container } = renderForm(<PrincipalUploadDocumentForm />)

		expect(screen.queryByRole("navigation", { name: "Upload request progress" })).not.toBeInTheDocument()
		expect(screen.queryByText("1 of 2")).not.toBeInTheDocument()
		expect(screen.getByText(/Drag and drop PDF, Word, or image files here/i)).toBeInTheDocument()
		expect(screen.queryByText("How many parties sign this document?")).not.toBeInTheDocument()
		expect(screen.queryByRole("group", { name: "Number of signers" })).not.toBeInTheDocument()
		expect(
			screen.queryByLabelText("Purpose of notarization or notarial request")
		).not.toBeInTheDocument()
		expect(screen.queryByText("Preferred notarization appointment")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Back to documents" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Next" })).toBeDisabled()

		await reachDocumentDetails(container)
		expect(screen.queryByRole("navigation", { name: "Upload request progress" })).not.toBeInTheDocument()
		expect(screen.queryByText("2 of 2")).not.toBeInTheDocument()
		expect(screen.getByText("Preferred notarization appointment")).toBeInTheDocument()
		expect(screen.getByRole("group", { name: "Number of signers" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
	}, 60_000)

	it("stays on the upload step after the first file so another document can be added (create transaction)", async () => {
		localStorage.setItem("create-page-spotlight-v1:transaction", "dismissed")
		const { container } = renderForm(<PrincipalUploadDocumentForm pageLayout />)
		await uploadFiles(container, ["first.pdf"])

		expect(screen.queryByRole("navigation", { name: "Upload request progress" })).not.toBeInTheDocument()
		expect(screen.queryByText("1 of 2")).not.toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Document details" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Remove first.pdf" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Next" })).toBeEnabled()

		await uploadFiles(container, ["second.pdf"])
		expect(screen.getByRole("button", { name: "Remove first.pdf" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Remove second.pdf" })).toBeInTheDocument()
		expect(screen.queryByText("1 of 2")).not.toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Document details" })).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Next" }))
		await screen.findByRole("heading", { name: "Document details" }, { timeout: 20_000 })
		expect(screen.getByRole("button", { name: "Back to documents" })).toBeInTheDocument()
	}, 60_000)

	it("submits with only the appointment: the uploader is Signer 1, 1 signer, Online (REN)", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)

		const doc = card("deed.pdf")
		expect(screen.getByRole("checkbox", { name: "I am not a signer" })).not.toBeChecked()
		expect(signerCountStatus(doc)).toHaveTextContent("1")
		expect(doc.queryByRole("radio", { name: "Hybrid" })).not.toBeInTheDocument()
		// The notary collects every signer's details on the quote.
		expect(doc.queryByRole("group", { name: "Your details" })).not.toBeInTheDocument()
		expect(doc.queryByLabelText("Email")).not.toBeInTheDocument()
		expect(
			doc.queryByRole("radiogroup", { name: "Have you already signed this document?" })
		).not.toBeInTheDocument()
		setAppointment()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const payload = sentPayload()
		expect(payload.sessionMode).toBe("remote")
		const sent = payload.documents[0]! as SentDocument & { purposeOfNotarization?: string }
		expect(sent.purposeOfNotarization).toBeUndefined()
		const details = sent.signingDetails as SentDocument["signingDetails"] & {
			clientPartyCount?: number
			signersPendingNotary?: boolean
		}
		expect(details.partyStructure).toBe("individual")
		expect(details.mode).toBe("live")
		expect(details.notarizationMode).toBe("remote")
		expect(details.clientPartyCount).toBe(1)
		// The uploader is the only signer, so the notary has nobody left to collect.
		expect(details.signersPendingNotary).toBeUndefined()
		expect(details.parties).toHaveLength(1)
		expect(details.parties[0]).toMatchObject({ name: "Ana Cruz", signingStatus: "to_sign" })
	}, 60_000)

	it("'I am not a signer' with 3 signers in person sends only the requester and the count", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)
		const doc = card("deed.pdf")
		fireEvent.click(screen.getByRole("checkbox", { name: "I am not a signer" }))
		expect(signerCountStatus(doc)).toHaveTextContent("1")
		setSignerCount(doc, 3)
		pick(doc, "How will you meet the notary?", "In person (IEN)")
		expect(doc.queryByRole("group", { name: /^Signer \d/ })).not.toBeInTheDocument()
		await fillDocumentInfo(user)
		setAppointment()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const payload = sentPayload()
		expect(payload.sessionMode).toBe("in_person")
		const sent = payload.documents[0]! as SentDocument & { purposeOfNotarization?: string }
		expect(sent.purposeOfNotarization).toBeUndefined()
		const details = sent.signingDetails as SentDocument["signingDetails"] & {
			clientPartyCount?: number
		}
		expect(details.partyStructure).toBe("multiple")
		expect(details.clientPartyCount).toBe(3)
		expect(details.parties).toHaveLength(1)
		expect(details.parties[0]).toMatchObject({ requesterOnly: true, signingStatus: null })
	}, 60000)

	it("keeps each document's details separate and sends the request mode as hybrid when they differ", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		expect(screen.getByText("Document 1 of 2")).toBeInTheDocument()
		expect(isUploadDocumentVisible("one.pdf")).toBe(true)
		expect(isUploadDocumentVisible("two.pdf")).toBe(false)

		await showDocument(user, "one.pdf")
		pick(card("one.pdf"), "How will you meet the notary?", "Online (REN)")
		await fillDocumentInfo(user, card("one.pdf"))

		await showDocument(user, "two.pdf")
		pick(card("two.pdf"), "How will you meet the notary?", "In person (IEN)")
		await fillDocumentInfo(user, card("two.pdf"))

		await showDocument(user, "one.pdf")
		expect(
			within(
				card("one.pdf").getByRole("radiogroup", { name: "How will you meet the notary?" })
			).getByRole("radio", { name: "Online (REN)" })
		).toHaveAttribute("aria-checked", "true")

		await showDocument(user, "two.pdf")
		setAppointment()
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const payload = sentPayload()
		expect(payload.sessionMode).toBe("hybrid")
		expect(payload.documents.map(d => d.signingDetails.notarizationMode)).toEqual([
			"remote",
			"in_person",
		])
		expect(payload.documents.map(d => d.signingDetails.parties[0]!.signingStatus)).toEqual([
			"to_sign",
			"to_sign",
		])
	}, 60000)

	it("gives each document its own number of signers", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])

		await showDocument(user, "one.pdf")
		setSignerCount(card("one.pdf"), 2)

		await showDocument(user, "two.pdf")
		setSignerCount(card("two.pdf"), 4)
		setSignerCount(card("two.pdf"), 3)
		expect(signerCountStatus(card("two.pdf"))).toHaveTextContent("3")

		await showDocument(user, "one.pdf")
		expect(signerCountStatus(card("one.pdf"))).toHaveTextContent("2")

		await showDocument(user, "two.pdf")
		setAppointment()
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))

		const docs = sentPayload().documents as Array<
			SentDocument & { signingDetails: { clientPartyCount?: number } }
		>
		expect(docs.map(doc => doc.signingDetails.clientPartyCount)).toEqual([2, 3])
		expect(docs.map(doc => doc.signingDetails.parties.map(party => party.name))).toEqual([
			["Ana Cruz"],
			["Ana Cruz"],
		])
	}, 60000)

	it("returns to Step 1 on Back and keeps the remaining document's details", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["a.pdf", "b.pdf"])
		await showDocument(user, "a.pdf")
		await showDocument(user, "b.pdf")
		pick(card("b.pdf"), "Who signs this document?", "Me and others (multiple parties)")

		await user.click(screen.getByRole("button", { name: "Back to documents" }))
		expect(screen.queryByText("1 of 2")).not.toBeInTheDocument()
		expect(
			screen.queryByLabelText("Purpose of notarization or notarial request")
		).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Remove a.pdf" }))
		const continueButton = await screen.findByRole("button", { name: "Next" }, { timeout: 10000 })
		await waitFor(() => expect(continueButton).toBeEnabled(), { timeout: 10000 })
		await user.click(continueButton)
		await screen.findByRole("heading", { name: "Document details" }, { timeout: 10000 })

		expect(screen.queryByText("Document 1 of 2")).not.toBeInTheDocument()
		expect(
			within(card("b.pdf").getByRole("group", { name: "Number of signers" })).getByRole("status")
		).toHaveTextContent("2")
		expect(createRequest).not.toHaveBeenCalled()
	}, 60000)

	it("locks every document to REN when the request is REN-only", async () => {
		const { container } = renderForm(<PrincipalUploadDocumentForm lockNotarizationRen />)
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
		const { container } = renderForm(<PrincipalUploadDocumentForm lockedPurpose="notarization" />)
		await reachDocumentDetails(container)
		expect(screen.queryByRole("button", { name: "Consultation" })).not.toBeInTheDocument()
		expect(document.body.textContent).not.toMatch(/available notary/)
	})

	it("prefills Appointment time (PHT) from the booked handoff slot", async () => {
		const handoffIso = "2026-11-16T02:00:00.000Z"
		const { container } = renderForm(
			<PrincipalUploadDocumentForm initialScheduledAtIso={handoffIso} />
		)
		await reachDocumentDetails(container)
		expect(appointmentField()).toHaveValue(isoToManilaDateTimeLocal(handoffIso))
	}, 60_000)

	it("stays on the upload step at the tour's upload step and shows details at the details step", async () => {
		tour.currentTour = BOOK_NOTARIZATION_TOUR
		tour.isNextStepVisible = true
		tour.currentStep = UPLOAD_FORM_TOUR_STEP_INDEX
		const { rerenderForm } = renderForm(<PrincipalUploadDocumentForm />)
		expect(document.getElementById(tourAnchors.documentUpload)).toBeInTheDocument()
		expect(document.getElementById(tourAnchors.documentDetails)).toBeNull()

		tour.currentStep = UPLOAD_DETAILS_TOUR_STEP_INDEX
		rerenderForm(<PrincipalUploadDocumentForm />)
		await waitFor(() =>
			expect(document.getElementById(tourAnchors.documentDetails)).toBeInTheDocument()
		)
		expect(screen.queryByText("2 of 2")).not.toBeInTheDocument()
		expect(document.getElementById(tourAnchors.documentDetails)).toBeInTheDocument()
		expect(document.getElementById(tourAnchors.documentUpload)).toBeNull()
		expect(document.getElementById(tourAnchors.submitUpload)).toBeInTheDocument()
	})

	it("does not show the ENP's payment & cancellation policy on the consultation step", () => {
		directory.data = [
			{
				id: "enp_1",
				firstName: "Maria",
				lastName: "Santos",
				paymentCancellationPolicy: "Cancel 48 hours ahead for a courtesy reschedule.",
				isOnline: true,
			},
		]

		renderForm(
			<PrincipalUploadDocumentForm
				lockConsultationRen
				lockedEnp={{ id: "enp_1", displayName: "Atty. Maria Santos", source: "directory" }}
			/>
		)

		expect(screen.getByLabelText("Description (optional)")).toBeInTheDocument()
		expect(screen.queryByText(/payment & cancellation policy/i)).not.toBeInTheDocument()
		expect(screen.queryByText("Important payment information")).not.toBeInTheDocument()
		expect(
			screen.queryByText("Cancel 48 hours ahead for a courtesy reschedule.")
		).not.toBeInTheDocument()
		expect(
			screen.queryByRole("checkbox", { name: /disclaimer|I have read and agree/i })
		).not.toBeInTheDocument()
	})

	it("skips 'When should we meet?' when Find a Lawyer already chose the time", () => {
		directory.data = []
		const chosen = new Date(Date.now() + 3 * 86_400_000).toISOString()
		renderForm(
			<PrincipalUploadDocumentForm
				lockConsultationRen
				initialScheduledAtIso={chosen}
				lockedEnp={{ id: "enp_1", displayName: "Atty. Maria Santos", source: "directory" }}
			/>
		)

		expect(screen.getByLabelText("Description (optional)")).toBeInTheDocument()
		expect(screen.queryByText("When should we meet?")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeEnabled()
	})

	it("still asks 'When should we meet?' when the consultation has no pre-chosen time", () => {
		directory.data = []
		renderForm(
			<PrincipalUploadDocumentForm
				lockConsultationRen
				lockedEnp={{ id: "enp_1", displayName: "Atty. Maria Santos", source: "invite" }}
			/>
		)

		expect(screen.getByText("When should we meet?")).toBeInTheDocument()
	})

	it("keeps consultations on a single request step", () => {
		directory.data = []
		renderForm(<PrincipalUploadDocumentForm lockConsultationRen />)

		expect(screen.queryByText(/of 2/)).not.toBeInTheDocument()
		expect(screen.getByText("Request details")).toBeInTheDocument()
		expect(screen.queryByText("Document details")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
		expect(dropzoneBeforeMode()).toBe(true)
		expect(screen.queryByRole("heading", { name: "Signing details" })).not.toBeInTheDocument()
	})

	it("asks for a professional before any consultation fields — consultations are direct-only", () => {
		directory.data = []
		renderForm(<PrincipalUploadDocumentForm lockedPurpose="consultation" />)

		expect(screen.getByText(/booked directly with a lawyer or ENP/i)).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /browse professionals/i })).toBeInTheDocument()
		// The booking fields wait for the pick; an unassigned request would land in the shared
		// pool no lawyer can browse, so the submit stays refused until a professional is chosen.
		expect(screen.queryByLabelText("Description (optional)")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeDisabled()
	})

	it("shows the consultation fields once a professional is locked", () => {
		directory.data = []
		renderForm(
			<PrincipalUploadDocumentForm
				lockConsultationRen
				lockedEnp={{ id: "enp_1", displayName: "Atty. Maria Santos", source: "directory" }}
			/>
		)

		expect(screen.queryByText(/booked directly with a lawyer or ENP/i)).not.toBeInTheDocument()
		expect(screen.getByLabelText("Description (optional)")).toBeInTheDocument()
	})

	it("hides company retainer on open-pool uploads", () => {
		renderForm(<PrincipalUploadDocumentForm />)
		expect(screen.queryByLabelText("Company retainer (optional)")).not.toBeInTheDocument()
	})

	it("shows company retainer for a direct locked ENP booking", () => {
		renderForm(
			<PrincipalUploadDocumentForm
				lockedEnp={{ id: "enp_1", displayName: "Atty. Maria Santos", source: "directory" }}
			/>
		)
		expect(screen.getByLabelText("Company retainer (optional)")).toBeInTheDocument()
	})

	it("shows company retainer for firm clients", () => {
		profile.firmBranding = { firmName: "Santos Law" }
		renderForm(<PrincipalUploadDocumentForm />)
		expect(screen.getByLabelText("Company retainer (optional)")).toBeInTheDocument()
	})

	it("lets firm clients pick an offline firm ENP without requiring a schedule slot", async () => {
		const user = userEvent.setup()
		profile.firmBranding = { name: "Santos Law" }
		directory.data = [
			{
				id: "enp_offline",
				firstName: "Mikko",
				lastName: "Valendez",
				paymentCancellationPolicy: null,
				isOnline: false,
				city: "Makati",
				province: "Metro Manila",
				specializations: ["acknowledgment"],
				baseFee: 500,
			},
		]
		renderForm(<PrincipalUploadDocumentForm lockedPurpose="notarization" />)

		expect(screen.getByText("Choose a notary from Santos Law")).toBeInTheDocument()
		await user.click(screen.getByText("Mikko Valendez"))
		expect(screen.getByText("Offline")).toBeInTheDocument()
		expect(screen.queryByText(/Choose an available appointment/i)).not.toBeInTheDocument()
		expect(document.querySelector('[data-guide-field="offline-slot"]')).toBeNull()
	})

	it("reveals a past appointment inside the modal scroller, then accepts a later time", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)
		const doc = card("deed.pdf")
		pick(doc, "How will you meet the notary?", "In person (IEN)")
		await fillDocumentInfo(user)
		fireEvent.change(appointmentField(), { target: { value: PAST_APPOINTMENT } })

		const scroller = detailsScroller(container)
		const placed = placeFieldBelowFold(scroller, "upload-notarization-schedule")
		const intoView = vi.mocked(Element.prototype.scrollIntoView)
		intoView.mockClear()
		const windowScroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {})
		document.documentElement.scrollTo = vi.fn()
		const matchMedia = window.matchMedia
		const form = container.querySelector("form")
		if (!(form instanceof HTMLFormElement)) throw new Error("Upload form was not rendered")
		try {
			// fireEvent submits the form directly. A coordinate click misses once the
			// scrollport reports a real box and jsdom still has no layout for the button.
			fireEvent.submit(form)

			const appointment = appointmentField()
			expect(appointment).toHaveFocus()
			expect(appointment).toHaveAttribute("aria-invalid", "true")
			expect(appointment.getAttribute("aria-describedby")).toContain(
				"upload-notarization-schedule-error"
			)
			expect(document.getElementById("upload-notarization-schedule-error")).toHaveTextContent(
				PAST_APPOINTMENT_MESSAGE
			)
			expect(appointment).toHaveValue(PAST_APPOINTMENT)
			// Label top 660 through error bottom 786, padded view ends at 168.
			expect(placed.scrollTo).toHaveBeenCalledWith({ top: 618, behavior: "smooth" })
			expect(intoView).not.toHaveBeenCalled()
			expect(windowScroll).not.toHaveBeenCalled()
			expect(document.documentElement.scrollTo).not.toHaveBeenCalled()
			expect(document.documentElement.scrollTop).toBe(0)
			expect(createRequest).not.toHaveBeenCalled()
			expect(container.querySelector("ul[role='alert']")).not.toBeNull()

			window.matchMedia = vi.fn().mockImplementation((query: string) => ({
				matches: query === "(prefers-reduced-motion: reduce)",
				media: query,
				onchange: null,
				addListener: vi.fn(),
				removeListener: vi.fn(),
				addEventListener: vi.fn(),
				removeEventListener: vi.fn(),
				dispatchEvent: vi.fn(),
			}))
			placed.scrollTo.mockClear()
			fireEvent.submit(form)
			expect(appointmentField()).toHaveFocus()
			expect(appointmentField()).toHaveValue(PAST_APPOINTMENT)
			expect(placed.scrollTo).toHaveBeenCalledWith({ top: 618, behavior: "auto" })
			expect(intoView).not.toHaveBeenCalled()
			expect(windowScroll).not.toHaveBeenCalled()

			fireEvent.change(appointmentField(), { target: { value: FUTURE_APPOINTMENT } })
			expect(container.querySelector("ul[role='alert']")).toBeNull()
			expect(screen.queryByRole("alert")).not.toBeInTheDocument()
			placed.scrollTo.mockClear()
			fireEvent.submit(form)
			await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
			expect(screen.queryByText(PAST_APPOINTMENT_MESSAGE)).not.toBeInTheDocument()
			expect(container.querySelector("ul[role='alert']")).toBeNull()
			expect(screen.queryByRole("alert")).not.toBeInTheDocument()
			expect(appointmentField()).toHaveValue(FUTURE_APPOINTMENT)
			expect(placed.scrollTo).not.toHaveBeenCalled()
			const payload = createRequest.mock.calls[0]?.[0] as { scheduledNotarizationAt?: string }
			expect(payload.scheduledNotarizationAt).toBe(manilaDateTimeLocalToIso(FUTURE_APPOINTMENT))
		} finally {
			placed.restore()
			window.matchMedia = matchMedia
			windowScroll.mockRestore()
		}
	}, 60_000)

	// The client form no longer asks for signer details, pre-signed facts or the legal name:
	// the notary collects them on the quote (with QChat), so those checks are gone.

	it("focuses the past appointment when it is the only invalid field (Purpose is optional)", async () => {
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)
		fireEvent.change(appointmentField(), { target: { value: PAST_APPOINTMENT } })
		const form = container.querySelector("form")
		if (!(form instanceof HTMLFormElement)) throw new Error("Upload form was not rendered")
		fireEvent.submit(form)

		expect(
			screen.queryByLabelText("Purpose of notarization or notarial request")
		).not.toBeInTheDocument()
		expect(appointmentField()).toHaveFocus()
		expect(appointmentField()).toHaveAttribute("aria-invalid", "true")
		expect(createRequest).not.toHaveBeenCalled()
	}, 60_000)

	it("mobile Document details: the sheet switches documents and the button submits once every document is done", async () => {
		localStorage.setItem("create-page-spotlight-v1:transaction", "dismissed")
		const width = window.innerWidth
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
		try {
			const user = userEvent.setup()
			const { container } = renderForm(<PrincipalUploadDocumentForm pageLayout />)
			const input = container.querySelector('input[type="file"]') as HTMLInputElement
			const files = ["one.pdf", "two.pdf"].map(
				n => new File(["%PDF-1.4"], n, { type: "application/pdf" })
			)
			Object.defineProperty(input, "files", { configurable: true, value: files })
			fireEvent.change(input)
			await screen.findByText("2 documents", undefined, { timeout: 20_000 })
			const next = await screen.findByRole("button", { name: "Next" }, { timeout: 20_000 })
			await waitFor(() => expect(next).toBeEnabled(), { timeout: 20_000 })
			fireEvent.click(next)

			const instruction = "Select a document below to fill in its details."
			const sheet = await screen.findByRole(
				"region",
				{ name: "Uploaded documents" },
				{ timeout: 20_000 }
			)
			// Two documents: the switcher opens expanded, with the first document picked by default.
			await within(sheet).findByRole("button", { expanded: true }, { timeout: 20_000 })
			expect(within(sheet).getByRole("button", { expanded: true })).toHaveTextContent(
				"Uploaded documents"
			)
			expect(within(sheet).queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument()
			expect(
				screen.queryByRole("button", { name: "Autofill all documents" })
			).not.toBeInTheDocument()
			expect(screen.queryByText(instruction)).not.toBeInTheDocument()
			expect(
				within(sheet)
					.getAllByTestId("uploaded-document-radio")
					.map(radio => radio.getAttribute("data-checked"))
			).toEqual(["true", null])
			expect(
				within(sheet)
					.getByRole("button", { name: /^one\.pdf/ })
					.closest("li")?.className
			).toContain("border-[#1e3a8a]")

			fireEvent.click(within(sheet).getByRole("button", { expanded: true }))
			expect(within(sheet).getByRole("button", { expanded: false })).toHaveTextContent(
				"Document 1 of 2"
			)
			pick(card("one.pdf"), "How will you meet the notary?", "Online (REN)")
			await fillDocumentInfo(user, card("one.pdf"))
			// Every document starts complete (1 signer, Online (REN), optional purpose), so the
			// button already says Submit request; the sheet still switches documents.
			expect(screen.queryByRole("button", { name: "Next document" })).not.toBeInTheDocument()
			expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
			fireEvent.click(within(sheet).getByRole("button", { expanded: false }))
			fireEvent.click(within(sheet).getByRole("button", { name: /^two\.pdf/ }))

			expect(within(sheet).getByRole("button", { expanded: false })).toHaveTextContent(
				"Document 2 of 2"
			)
			// Nothing else is required on a document: 1 signer and REN are preselected.
			expect(signerCountStatus(card("two.pdf"))).toHaveTextContent("1")
			await fillDocumentInfo(user, card("two.pdf"))

			fireEvent.click(screen.getByRole("radio", { name: "Schedule" }))
			// Both documents are done; the shared appointment still gates the submit.
			// Submit stays live; with the appointment missing it marks that field instead.
			const submit = await screen.findByRole("button", { name: "Submit request" })
			expect(submit).toBeEnabled()
			await user.click(submit)
			await waitFor(() => expect(appointmentField()).toHaveAttribute("aria-invalid", "true"))
			setAppointment()
			await waitFor(() => expect(appointmentField()).not.toHaveAttribute("aria-invalid", "true"))

			fireEvent.click(within(sheet).getByRole("button", { expanded: false }))
			expect(within(sheet).getAllByText("Done")).toHaveLength(2)
			const ticked = within(sheet)
				.getAllByTestId("uploaded-document-radio")
				.map(box => box.getAttribute("data-checked"))
			expect(ticked).toEqual([null, "true"])
			expect(screen.queryByText(instruction)).not.toBeInTheDocument()
		} finally {
			Object.defineProperty(window, "innerWidth", { configurable: true, value: width })
		}
	}, 60_000)

	it.each([
		["collapsed", false],
		["expanded", true],
	])(
		"mobile Document details: the keyboard hides the %s sheet and Submit bar, then restores them",
		async (_name, startExpanded) => {
			localStorage.setItem("create-page-spotlight-v1:transaction", "dismissed")
			const width = window.innerWidth
			const innerHeight = window.innerHeight
			const original = Object.getOwnPropertyDescriptor(window, "visualViewport")
			Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
			Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 })
			const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 })
			Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport })
			const resizeTo = (height: number) =>
				act(() => {
					viewport.height = height
					viewport.dispatchEvent(new Event("resize"))
				})
			try {
				const user = userEvent.setup()
				const { container } = renderForm(<PrincipalUploadDocumentForm pageLayout />)
				const input = container.querySelector('input[type="file"]') as HTMLInputElement
				Object.defineProperty(input, "files", {
					configurable: true,
					value: [new File(["%PDF-1.4"], "one.pdf", { type: "application/pdf" })],
				})
				fireEvent.change(input)
				await screen.findByText("1 document", undefined, { timeout: 20_000 })
				const next = await screen.findByRole("button", { name: "Next" }, { timeout: 20_000 })
				await waitFor(() => expect(next).toBeEnabled(), { timeout: 20_000 })
				fireEvent.click(next)
				const sheet = await screen.findByRole(
					"region",
					{ name: "Uploaded documents" },
					{ timeout: 20_000 }
				)
				// One document: picked by default and the sheet starts collapsed.
				await waitFor(() => expect(sheet).toHaveAttribute("data-state", "collapsed"))
				expect(screen.queryByText("Select a document below to fill in its details.")).toBeNull()
				if (startExpanded) fireEvent.click(within(sheet).getByRole("button", { expanded: false }))
				const state = startExpanded ? "expanded" : "collapsed"
				expect(sheet).toHaveAttribute("data-state", state)
				const actions = container.querySelector('[data-create-guide="actions"]') as HTMLElement
				const beforeClass = sheet.className
				const beforeStyle = sheet.getAttribute("style")
				expect(sheet).not.toHaveAttribute("data-offscreen")
				expect(actions).not.toHaveClass("max-md:invisible")

				const purpose = appointmentField()
								act(() => purpose.focus())
				expect(sheet).not.toHaveAttribute("data-offscreen")
				resizeTo(420)
				expect(sheet).toHaveAttribute("data-offscreen")
				expect(sheet).toHaveClass("invisible", "translate-y-full")
				expect(sheet).toHaveAttribute("data-state", state)
				expect(actions).toHaveClass("max-md:invisible")

				act(() => purpose.blur())
				resizeTo(800)
				await waitFor(() => expect(sheet).not.toHaveAttribute("data-offscreen"))
				expect(actions).not.toHaveClass("max-md:invisible")
				expect(sheet).toHaveAttribute("data-state", state)
				expect(sheet.className).toBe(beforeClass)
				expect(sheet.getAttribute("style")).toBe(beforeStyle)
			} finally {
				Object.defineProperty(window, "innerWidth", { configurable: true, value: width })
				Object.defineProperty(window, "innerHeight", { configurable: true, value: innerHeight })
				if (original) Object.defineProperty(window, "visualViewport", original)
				else delete (window as { visualViewport?: unknown }).visualViewport
			}
		},
		60_000
	)

	it("mobile Document details: focusing Purpose with the keyboard open does not expand or resize the documents sheet", async () => {
		localStorage.setItem("create-page-spotlight-v1:transaction", "dismissed")
		const width = window.innerWidth
		const innerHeight = window.innerHeight
		const visualViewport = window.visualViewport
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
		try {
			const user = userEvent.setup()
			const { container } = renderForm(<PrincipalUploadDocumentForm pageLayout />)
			const input = container.querySelector('input[type="file"]') as HTMLInputElement
			Object.defineProperty(input, "files", {
				configurable: true,
				value: [new File(["%PDF-1.4"], "one.pdf", { type: "application/pdf" })],
			})
			fireEvent.change(input)
			await screen.findByText("1 document", undefined, { timeout: 20_000 })
			const next = await screen.findByRole("button", { name: "Next" }, { timeout: 20_000 })
			await waitFor(() => expect(next).toBeEnabled(), { timeout: 20_000 })
			fireEvent.click(next)
			const instruction = "Select a document below to fill in its details."
			const sheet = await screen.findByRole(
				"region",
				{ name: "Uploaded documents" },
				{ timeout: 20_000 }
			)
			await waitFor(() => expect(sheet).toHaveAttribute("data-state", "collapsed"))
			expect(screen.queryByText(instruction)).toBeNull()
			const beforeClass = sheet.className
			const beforeStyle = sheet.getAttribute("style")
			expect(beforeClass).not.toMatch(/dvh|svh|lvh/)
			expect(beforeStyle ?? "").not.toMatch(/height/)

			const purpose = appointmentField()
			purpose.focus()
			expect(purpose).toHaveFocus()

			Object.defineProperty(window, "innerHeight", { configurable: true, value: 400 })
			const viewport = {
				height: 400,
				width: 390,
				offsetTop: 0,
				offsetLeft: 0,
				scale: 1,
				addEventListener: vi.fn(),
				removeEventListener: vi.fn(),
				dispatchEvent: vi.fn(() => true),
			}
			Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport })
			window.dispatchEvent(new Event("resize"))
			window.visualViewport?.dispatchEvent(new Event("resize"))

			expect(sheet).toHaveAttribute("data-state", "collapsed")
			expect(sheet.className).toBe(beforeClass)
			expect(sheet.getAttribute("style")).toBe(beforeStyle)
			expect(screen.getByTestId("uploaded-documents-sheet-list")).not.toBeVisible()
			expect(purpose).toBeVisible()
		} finally {
			Object.defineProperty(window, "innerWidth", { configurable: true, value: width })
			Object.defineProperty(window, "innerHeight", { configurable: true, value: innerHeight })
			if (visualViewport)
				Object.defineProperty(window, "visualViewport", {
					configurable: true,
					value: visualViewport,
				})
		}
	}, 60_000)
	it("does not show Choose Your Session Duration and still sends the default 30-minute duration", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)

		expect(screen.queryByText("Choose Your Session Duration")).not.toBeInTheDocument()
		expect(screen.queryByRole("radiogroup", { name: "Session duration" })).not.toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: /2 Hours/ })).not.toBeInTheDocument()

		setAppointment()
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const payload = createRequest.mock.calls[0]?.[0] as { durationMinutes?: number }
		expect(payload.durationMinutes).toBe(30)
	}, 60_000)
	describe("preferred appointment Now / Schedule", () => {
		it("defaults to Now, hides the picker, and submits without a preferred time", async () => {
			const user = userEvent.setup()
			const { container } = renderForm(<PrincipalUploadDocumentForm />)
			await reachDocumentDetails(container)

			expect(screen.getByText("One appointment for every document in this transaction.")).toBeInTheDocument()
			expect(screen.getByRole("radio", { name: "Now" })).toHaveAttribute("aria-checked", "true")
			expect(screen.queryByLabelText("Appointment time (PHT)")).not.toBeInTheDocument()

			await user.click(screen.getByRole("button", { name: "Submit request" }))
			await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
			const payload = createRequest.mock.calls[0]?.[0] as {
				scheduledNotarizationAt?: string
				proposedSlots?: string[]
			}
			expect(payload.scheduledNotarizationAt).toBeUndefined()
			expect(payload.proposedSlots ?? []).toEqual([])
		}, 60_000)

		it("Schedule shows the picker, requires a future time, and submits the chosen time", async () => {
			const user = userEvent.setup()
			const { container } = renderForm(<PrincipalUploadDocumentForm />)
			await reachDocumentDetails(container)

			await user.click(screen.getByRole("radio", { name: "Schedule" }))
			expect(screen.getByLabelText("Appointment time (PHT)")).toBeInTheDocument()
			await user.click(screen.getByRole("button", { name: "Submit request" }))
			expect(createRequest).not.toHaveBeenCalled()

			fireEvent.change(screen.getByLabelText("Appointment time (PHT)"), {
				target: { value: PAST_APPOINTMENT },
			})
			await user.click(screen.getByRole("button", { name: "Submit request" }))
			expect(createRequest).not.toHaveBeenCalled()

			setAppointment()
			await user.click(screen.getByRole("button", { name: "Submit request" }))
			await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
			const payload = createRequest.mock.calls[0]?.[0] as {
				scheduledNotarizationAt?: string
				proposedSlots?: string[]
			}
			const expected = manilaDateTimeLocalToIso(FUTURE_APPOINTMENT)
			expect(payload.scheduledNotarizationAt).toBe(expected)
			expect(payload.proposedSlots).toEqual([expected])
		}, 60_000)

		it("switching from Schedule back to Now drops the chosen time", async () => {
			const user = userEvent.setup()
			const { container } = renderForm(<PrincipalUploadDocumentForm />)
			await reachDocumentDetails(container)

			setAppointment()
			await user.click(screen.getByRole("radio", { name: "Now" }))
			expect(screen.queryByLabelText("Appointment time (PHT)")).not.toBeInTheDocument()
			await user.click(screen.getByRole("button", { name: "Submit request" }))
			await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
			const payload = createRequest.mock.calls[0]?.[0] as {
				scheduledNotarizationAt?: string
				proposedSlots?: string[]
			}
			expect(payload.scheduledNotarizationAt).toBeUndefined()
			expect(payload.proposedSlots ?? []).toEqual([])
		}, 60_000)
	})
})
