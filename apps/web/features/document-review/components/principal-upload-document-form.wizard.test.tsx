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
	fireEvent.change(scope.getByLabelText("Purpose of notarization or notarial request"), {
		target: { value: "Bank requirement" },
	})
}

function setAppointment() {
	fireEvent.change(screen.getByLabelText("Appointment time (PHT)"), {
		target: { value: "2099-11-20T10:00" },
	})
}

const PAST_APPOINTMENT = "2020-01-01T12:05"
const FUTURE_APPOINTMENT = "2099-11-20T10:00"
const PAST_APPOINTMENT_MESSAGE = "Choose an appointment time that hasn't passed yet."

function appointmentField() {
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

/** Hidden documents stay in the DOM under aria-hidden, so look only at the one on screen. */
function maybeVisibleField(label: string): HTMLElement | null {
	return (
		screen.queryAllByLabelText(label).find(node => node.closest("[aria-hidden='true']") === null) ??
		null
	)
}

function visibleField(label: string): HTMLElement {
	const node = maybeVisibleField(label)
	if (!node) throw new Error(`No visible field labelled ${label}`)
	return node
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

function detailsErrorSummary(container: HTMLElement): HTMLElement {
	const alert = container.querySelector("ul[role='alert']")
	if (!(alert instanceof HTMLElement)) throw new Error("Details error summary was not rendered")
	return alert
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

		expect(screen.getByText("1 of 2")).toBeInTheDocument()
		expect(screen.getByText("Upload Document")).toBeInTheDocument()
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
		expect(screen.getByText("2 of 2")).toBeInTheDocument()
		expect(screen.getByText("Preferred notarization appointment")).toBeInTheDocument()
		expect(screen.getByRole("group", { name: "Number of signers" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
	}, 60_000)

	it("stays on the upload step after the first file so another document can be added (create transaction)", async () => {
		localStorage.setItem("create-page-spotlight-v1:transaction", "dismissed")
		const { container } = renderForm(<PrincipalUploadDocumentForm pageLayout />)
		await uploadFiles(container, ["first.pdf"])

		expect(screen.getByText("1 of 2")).toBeInTheDocument()
		expect(screen.getByText("Upload Document")).toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Document details" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Remove first.pdf" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Next" })).toBeEnabled()

		await uploadFiles(container, ["second.pdf"])
		expect(screen.getByRole("button", { name: "Remove first.pdf" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Remove second.pdf" })).toBeInTheDocument()
		expect(screen.getByText("1 of 2")).toBeInTheDocument()
		expect(screen.queryByRole("heading", { name: "Document details" })).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "Next" }))
		await screen.findByRole("heading", { name: "Document details" }, { timeout: 20_000 })
		expect(screen.getByRole("button", { name: "Back to documents" })).toBeInTheDocument()
	}, 60_000)

	it("shows inline errors and submits a single pre-signed party with the uploader as client", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		expect(detailsErrorSummary(container)).toHaveTextContent(
			"Document 1 (deed.pdf): Set the number of signers for this document"
		)
		expect(createRequest).not.toHaveBeenCalled()

		const doc = card("deed.pdf")
		pick(doc, "Who signs this document?", "Only me (single party)")
		expect(doc.queryByRole("radio", { name: "Hybrid" })).not.toBeInTheDocument()
		const you = within(doc.getByRole("group", { name: "Your details" }))
		expect(
			you.getByText(/Use your full legal name as it appears on your government ID/)
		).toBeInTheDocument()
		expect(you.getByLabelText("First name")).toHaveValue("Ana")
		expect(you.getByLabelText("First name")).not.toHaveAttribute("readonly")
		expect(you.getByLabelText("Last name")).toHaveValue("Cruz")
		expect(you.getByLabelText("Last name")).not.toHaveAttribute("readonly")
		expect(you.getByLabelText("Email")).toHaveAttribute("readonly")
		// QUA-762: the locked account email sits above the legal name.
		expect(
			you.getByLabelText("Email").compareDocumentPosition(you.getByLabelText("First name")) &
				Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy()
		expect(
			you.getByText(
				"Use your full legal name as it appears on your government ID. Changes here also update your profile."
			)
		).toBeInTheDocument()
		expect(you.queryByRole("button", { name: /Remove/ })).not.toBeInTheDocument()
		pick(doc, "How will you meet the notary?", "In person (IEN)")
		pick(you, "Who are you signing for?", "Myself (individual)")
		pick(you, "Have you already signed this document?", "Yes, already signed (pre-signed)")
		expect(visibleField("Date signed")).toBeInTheDocument()
		fireEvent.change(visibleField("Date signed"), { target: { value: "2026-10-30" } })
		fireEvent.change(visibleField("Place signed"), {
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
	}, 60_000)

	it("multiple parties: hides capacity for witnesses, needs a method per signer under hybrid and keeps spaces in names", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)
		const doc = card("deed.pdf")
		pick(doc, "Who signs this document?", "Me and others (multiple parties)")
		pick(doc, "How will you meet the notary?", "Hybrid")

		const you = within(doc.getByRole("group", { name: "Your details" }))
		pick(you, "Who are you signing for?", "Myself (individual)")
		pick(you, "Have you already signed this document?", "No, not yet (for signature)")
		expect(maybeVisibleField("Date signed")).not.toBeInTheDocument()
		pick(you, "How will this signer join?", "Online (REN)")
		expect(
			you.queryByRole("radiogroup", { name: "Who are you signing for?" })
		).not.toBeInTheDocument()
		expect(you.queryByText(/Principal \(locked\)/)).not.toBeInTheDocument()
		expect(you.queryByText(/Myself \(individual/)).not.toBeInTheDocument()
		expect(doc.getAllByText("Join by video call from anywhere.").length).toBeGreaterThan(0)

		const two = within(doc.getByRole("group", { name: "Signer 2" }))
		fireEvent.change(two.getByLabelText("First name"), { target: { value: "Maria Clara" } })
		expect(two.queryByLabelText("Middle name (optional)")).not.toBeInTheDocument()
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
		expect(detailsErrorSummary(container)).toHaveTextContent(
			"Document 1 (deed.pdf): Signer 2: Choose how this signer will join"
		)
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
			// No role choice on the client form: every listed signer is a principal.
			role: "client",
		})
		expect(details.parties[1]!.name).toContain("Maria Clara")
		expect(details.parties[1]!.name).toContain("Dela Cruz")
	}, 60000)

	it("keeps each document's details separate and sends the request mode as hybrid when they differ", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		expect(screen.getByText("Document 1 of 2")).toBeInTheDocument()
		expect(isUploadDocumentVisible("one.pdf")).toBe(true)
		expect(isUploadDocumentVisible("two.pdf")).toBe(false)

		await showDocument(user, "one.pdf")
		pick(card("one.pdf"), "Who signs this document?", "Only me (single party)")
		pick(card("one.pdf"), "How will you meet the notary?", "Online (REN)")
		const youOne = within(card("one.pdf").getByRole("group", { name: "Your details" }))
		expect(
			youOne.queryByRole("radiogroup", { name: "Who are you signing for?" })
		).not.toBeInTheDocument()
		pick(youOne, "Have you already signed this document?", "No, not yet (for signature)")
		await fillDocumentInfo(user, card("one.pdf"))

		await showDocument(user, "two.pdf")
		pick(card("two.pdf"), "Who signs this document?", "Only me (single party)")
		pick(card("two.pdf"), "How will you meet the notary?", "In person (IEN)")
		const youTwo = within(card("two.pdf").getByRole("group", { name: "Your details" }))
		// No "signing for" choice on the client form: everyone signs for themselves.
		pick(youTwo, "Have you already signed this document?", "No, not yet (for signature)")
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
		expect(payload.documents.map(d => d.signingDetails.parties[0]!.principalCapacity)).toEqual([
			"individual",
			"individual",
		])
		expect(payload.documents.map(d => d.signingDetails.parties[0]!.signingStatus)).toEqual([
			"to_sign",
			"to_sign",
		])
	}, 60000)

	it("gives each document its own signer list with the uploader on every one", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])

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

		await showDocument(user, "one.pdf")
		pick(card("one.pdf"), "Who signs this document?", "Me and others (multiple parties)")
		pick(card("one.pdf"), "How will you meet the notary?", "Online (REN)")
		const youOne = within(card("one.pdf").getByRole("group", { name: "Your details" }))
		expect(youOne.getByLabelText("First name")).toHaveValue("Ana")
		expect(youOne.getByLabelText("Last name")).toHaveValue("Cruz")
		pick(youOne, "Have you already signed this document?", "No, not yet (for signature)")
		fillSigner(card("one.pdf"), "Signer 2", "Ben", "Reyes", "ben@example.com")
		await fillDocumentInfo(user, card("one.pdf"))

		await showDocument(user, "two.pdf")
		pick(card("two.pdf"), "Who signs this document?", "Me and others (multiple parties)")
		pick(card("two.pdf"), "How will you meet the notary?", "In person (IEN)")
		const youTwo = within(card("two.pdf").getByRole("group", { name: "Your details" }))
		expect(youTwo.getByLabelText("First name")).toHaveValue("Ana")
		expect(youTwo.getByLabelText("Last name")).toHaveValue("Cruz")
		pick(youTwo, "Who are you signing for?", "Myself (individual)")
		pick(youTwo, "Have you already signed this document?", "No, not yet (for signature)")
		setSignerCount(card("two.pdf"), 4)
		// "Number of signers" stepper + "Your details" + Signer 2-4.
		expect(card("two.pdf").getAllByRole("group")).toHaveLength(5)
		fillSigner(card("two.pdf"), "Signer 2", "Carla", "Santos", "carla@example.com")
		fillSigner(card("two.pdf"), "Signer 3", "Dan", "Lim", "dan@example.com")
		fillSigner(card("two.pdf"), "Signer 4", "Eva", "Tan", "eva@example.com")
		await user.click(card("two.pdf").getByRole("button", { name: "Remove signer 4" }))
		expect(card("two.pdf").getAllByRole("group")).toHaveLength(4)
		expect(signerCountStatus(card("two.pdf"))).toHaveTextContent("3")
		await fillDocumentInfo(user, card("two.pdf"))

		await showDocument(user, "one.pdf")
		expect(card("one.pdf").getAllByRole("group")).toHaveLength(3)
		expect(
			within(card("one.pdf").getByRole("group", { name: "Signer 2" })).getByLabelText("First name")
		).toHaveValue("Ben")

		await showDocument(user, "two.pdf")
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
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["a.pdf", "b.pdf"])
		await showDocument(user, "a.pdf")
		fireEvent.change(card("a.pdf").getByLabelText("Purpose of notarization or notarial request"), {
			target: { value: "Purpose A" },
		})
		await showDocument(user, "b.pdf")
		fireEvent.change(card("b.pdf").getByLabelText("Purpose of notarization or notarial request"), {
			target: { value: "Purpose B" },
		})
		pick(card("b.pdf"), "Who signs this document?", "Me and others (multiple parties)")

		await user.click(screen.getByRole("button", { name: "Back to documents" }))
		expect(screen.getByText("1 of 2")).toBeInTheDocument()
		expect(
			screen.queryByLabelText("Purpose of notarization or notarial request")
		).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Remove a.pdf" }))
		const continueButton = await screen.findByRole("button", { name: "Next" }, { timeout: 10000 })
		await waitFor(() => expect(continueButton).toBeEnabled(), { timeout: 10000 })
		await user.click(continueButton)
		await screen.findByRole("heading", { name: "Document details" }, { timeout: 10000 })

		expect(screen.queryByText("Document 1 of 2")).not.toBeInTheDocument()
		expect(card("b.pdf").getByLabelText("Purpose of notarization or notarial request")).toHaveValue(
			"Purpose B"
		)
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
		await waitFor(() => expect(screen.getByText("2 of 2")).toBeInTheDocument())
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
		pick(doc, "Who signs this document?", "Only me (single party)")
		const you = within(doc.getByRole("group", { name: "Your details" }))
		pick(doc, "How will you meet the notary?", "In person (IEN)")
		pick(you, "Who are you signing for?", "Myself (individual)")
		pick(you, "Have you already signed this document?", "Yes, already signed (pre-signed)")
		fireEvent.change(visibleField("Date signed"), { target: { value: "2026-10-30" } })
		fireEvent.change(visibleField("Place signed"), { target: { value: "Quezon City" } })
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
			expect(screen.getByLabelText("Purpose of notarization or notarial request")).toHaveValue(
				"Bank requirement"
			)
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
			expect(screen.getByLabelText("Purpose of notarization or notarial request")).toHaveValue(
				"Bank requirement"
			)
			expect(placed.scrollTo).not.toHaveBeenCalled()
			const payload = createRequest.mock.calls[0]?.[0] as { scheduledNotarizationAt?: string }
			expect(payload.scheduledNotarizationAt).toBe(manilaDateTimeLocalToIso(FUTURE_APPOINTMENT))
		} finally {
			placed.restore()
			window.matchMedia = matchMedia
			windowScroll.mockRestore()
		}
	}, 60_000)

	it("moves to the first invalid control in document order when several fields fail", async () => {
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)
		fireEvent.change(appointmentField(), { target: { value: PAST_APPOINTMENT } })

		const scroller = detailsScroller(container)
		const placed = placeFieldBelowFold(scroller, "upload-doc-0-purpose")
		const intoView = vi.mocked(Element.prototype.scrollIntoView)
		intoView.mockClear()
		const windowScroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {})
		document.documentElement.scrollTo = vi.fn()
		try {
			const form = container.querySelector("form")
			if (!(form instanceof HTMLFormElement)) throw new Error("Upload form was not rendered")
			fireEvent.submit(form)

			// The document type is the notary's now; Purpose is the first client field.
			const purpose = screen.getByLabelText("Purpose of notarization or notarial request")
			expect(purpose).toHaveFocus()
			expect(purpose).toHaveAttribute("aria-invalid", "true")
			expect(purpose.getAttribute("aria-describedby")).toContain("upload-doc-0-purpose-error")
			expect(appointmentField()).not.toHaveFocus()
			expect(appointmentField()).toHaveValue(PAST_APPOINTMENT)
			expect(appointmentField()).toHaveAttribute("aria-invalid", "true")
			expect(placed.scrollTo).toHaveBeenCalledTimes(1)
			expect(placed.scrollTo.mock.calls[0]?.[0]).toMatchObject({ behavior: "smooth" })
			expect(scroller.contains(document.activeElement)).toBe(true)
			expect(intoView).not.toHaveBeenCalled()
			expect(windowScroll).not.toHaveBeenCalled()
			expect(createRequest).not.toHaveBeenCalled()
		} finally {
			placed.restore()
			windowScroll.mockRestore()
		}
	}, 60_000)

	it("blocks submit when a pre-signed document is missing the date and place, and focuses Date signed", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)
		const doc = card("deed.pdf")
		pick(doc, "Who signs this document?", "Only me (single party)")
		pick(doc, "How will you meet the notary?", "In person (IEN)")
		const you = within(doc.getByRole("group", { name: "Your details" }))
		pick(you, "Who are you signing for?", "Myself (individual)")
		pick(you, "Have you already signed this document?", "Yes, already signed (pre-signed)")
		await fillDocumentInfo(user)
		setAppointment()

		const dateField = visibleField("Date signed")
		const placeField = visibleField("Place signed")
		const scroller = detailsScroller(container)
		const placed = placeFieldBelowFold(scroller, dateField.id)
		const intoView = vi.mocked(Element.prototype.scrollIntoView)
		intoView.mockClear()
		const windowScroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {})
		try {
			await user.click(screen.getByRole("button", { name: "Submit request" }))
			expect(detailsErrorSummary(container)).toHaveTextContent(
				"Document 1 (deed.pdf): enter the date and place it was signed"
			)
			expect(dateField).toHaveAttribute("aria-invalid", "true")
			expect(placeField).toHaveAttribute("aria-invalid", "true")
			expect(dateField).toHaveFocus()
			expect(placed.scrollTo).toHaveBeenCalled()
			expect(intoView).not.toHaveBeenCalled()
			expect(windowScroll).not.toHaveBeenCalled()
			expect(createRequest).not.toHaveBeenCalled()
			expect(toastError).toHaveBeenCalledWith(
				"Document 1 (deed.pdf): enter the date and place it was signed"
			)
		} finally {
			placed.restore()
			windowScroll.mockRestore()
		}
	}, 60_000)

	it("opens the later document that is pre-signed without a date or place", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["deed.pdf", "affidavit.pdf", "waiver.pdf"])

		async function fillToSignDocument(name: string) {
			await showDocument(user, name)
			const doc = card(name)
			pick(doc, "Who signs this document?", "Only me (single party)")
			pick(doc, "How will you meet the notary?", "In person (IEN)")
			const you = within(doc.getByRole("group", { name: "Your details" }))
			pick(you, "Who are you signing for?", "Myself (individual)")
			pick(you, "Have you already signed this document?", "No, not yet (for signature)")
			await fillDocumentInfo(user, doc)
		}

		await fillToSignDocument("deed.pdf")

		await showDocument(user, "affidavit.pdf")
		const second = card("affidavit.pdf")
		pick(second, "Who signs this document?", "Only me (single party)")
		pick(second, "How will you meet the notary?", "In person (IEN)")
		const secondYou = within(second.getByRole("group", { name: "Your details" }))
		pick(secondYou, "Who are you signing for?", "Myself (individual)")
		pick(secondYou, "Have you already signed this document?", "Yes, already signed (pre-signed)")
		await fillDocumentInfo(user, second)

		await fillToSignDocument("waiver.pdf")
		setAppointment()
		expect(isUploadDocumentVisible("affidavit.pdf")).toBe(false)
		expect(screen.getByRole("button", { name: "Submit request" })).toBeEnabled()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		expect(detailsErrorSummary(container)).toHaveTextContent(
			"Document 2 (affidavit.pdf): enter the date and place it was signed"
		)
		expect(isUploadDocumentVisible("affidavit.pdf")).toBe(true)
		const dateField = visibleField("Date signed")
		expect(dateField).toHaveAttribute("aria-invalid", "true")
		expect(visibleField("Place signed")).toHaveAttribute("aria-invalid", "true")
		expect(dateField).toHaveFocus()
		expect(createRequest).not.toHaveBeenCalled()
	}, 60_000)

	it("saves a changed legal name to the profile and keeps the profile's middle name and suffix", async () => {
		profile.middleName = "Santos"
		profile.nameSuffix = "Jr"
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)

		const doc = card("deed.pdf")
		pick(doc, "Who signs this document?", "Only me (single party)")
		pick(doc, "How will you meet the notary?", "In person (IEN)")
		const you = within(doc.getByRole("group", { name: "Your details" }))
		pick(you, "Who are you signing for?", "Myself (individual)")
		pick(you, "Have you already signed this document?", "No, not yet (for signature)")
		fireEvent.change(you.getByLabelText("First name"), { target: { value: "Ana Maria" } })
		// The slim signer row asks only for first and last name; the rest stays as on the profile.
		expect(you.queryByLabelText("Middle name (optional)")).not.toBeInTheDocument()
		expect(you.queryByLabelText("Suffix (optional)")).not.toBeInTheDocument()
		fireEvent.change(you.getByLabelText("Last name"), { target: { value: "Cruz" } })
		await fillDocumentInfo(user)
		setAppointment()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		expect(updateProfile).toHaveBeenCalledTimes(1)
		expect(updateProfile).toHaveBeenCalledWith({
			firstName: "Ana Maria",
			middleName: "Santos",
			lastName: "Cruz",
			suffix: "Jr",
		})
		expect(updateProfile.mock.invocationCallOrder[0]!).toBeLessThan(
			createRequest.mock.invocationCallOrder[0]!
		)
		expect(sentPayload().documents[0]!.signingDetails.parties[0]).toMatchObject({
			name: "Ana Maria Santos Cruz Jr",
			firstName: "Ana Maria",
			middleName: "Santos",
			lastName: "Cruz",
			suffix: "Jr",
		})
	}, 60_000)

	it("does not call the profile update when the legal name is unchanged", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)

		const doc = card("deed.pdf")
		pick(doc, "Who signs this document?", "Only me (single party)")
		pick(doc, "How will you meet the notary?", "In person (IEN)")
		const you = within(doc.getByRole("group", { name: "Your details" }))
		pick(you, "Who are you signing for?", "Myself (individual)")
		pick(you, "Have you already signed this document?", "No, not yet (for signature)")
		await fillDocumentInfo(user)
		setAppointment()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		expect(updateProfile).not.toHaveBeenCalled()
		expect(sentPayload().documents[0]!.signingDetails.parties[0]?.name).toBe("Ana Cruz")
	}, 60_000)

	it("does not submit the request when the profile name update fails", async () => {
		updateProfile.mockRejectedValueOnce(new Error("Profile service unavailable"))
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container)

		const doc = card("deed.pdf")
		pick(doc, "Who signs this document?", "Only me (single party)")
		pick(doc, "How will you meet the notary?", "In person (IEN)")
		const you = within(doc.getByRole("group", { name: "Your details" }))
		pick(you, "Who are you signing for?", "Myself (individual)")
		pick(you, "Have you already signed this document?", "No, not yet (for signature)")
		fireEvent.change(you.getByLabelText("First name"), { target: { value: "Ana Maria" } })
		await fillDocumentInfo(user)
		setAppointment()

		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1))
		expect(createRequest).not.toHaveBeenCalled()
		expect(toastError).toHaveBeenCalledWith("Profile service unavailable")
	}, 60_000)

	it("mobile Document details: the sheet switches documents and the button walks to Submit request", async () => {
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
			pick(card("one.pdf"), "Who signs this document?", "Only me (single party)")
			pick(card("one.pdf"), "How will you meet the notary?", "Online (REN)")
			pick(
				within(card("one.pdf").getByRole("group", { name: "Your details" })),
				"Have you already signed this document?",
				"No, not yet (for signature)"
			)
			await fillDocumentInfo(user, card("one.pdf"))
			const nextDocument = screen.getByRole("button", { name: "Next document" })
			await waitFor(() => expect(nextDocument).toBeEnabled())
			await user.click(nextDocument)

			expect(within(sheet).getByRole("button", { expanded: false })).toHaveTextContent(
				"Document 2 of 2"
			)
			// Missing fields hold Next on this document and mark the first one red.
			const holdNext = screen.getByRole("button", { name: "Next document" })
			expect(holdNext).toBeEnabled()
			await user.click(holdNext)
			expect(within(sheet).getByRole("button", { expanded: false })).toHaveTextContent(
				"Document 2 of 2"
			)
			expect(card("two.pdf").getByRole("group", { name: "Number of signers" })).toHaveAttribute(
				"aria-invalid",
				"true"
			)
			pick(card("two.pdf"), "Who signs this document?", "Only me (single party)")
			pick(card("two.pdf"), "How will you meet the notary?", "Online (REN)")
			pick(
				within(card("two.pdf").getByRole("group", { name: "Your details" })),
				"Have you already signed this document?",
				"No, not yet (for signature)"
			)
			await fillDocumentInfo(user, card("two.pdf"))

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

				const purpose = screen.getByLabelText("Purpose of notarization or notarial request")
				expect(purpose).toHaveAttribute("autocomplete", "off")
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

			const purpose = screen.getByLabelText("Purpose of notarization or notarial request")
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
})
