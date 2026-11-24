/// <reference types="@testing-library/jest-dom" />

import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { uploadOpenDocumentFile } from "@/features/appointments/lib/upload-appointment-file"

import { NOTARIZATION_DOCUMENT_TYPE_OPTIONS } from "../lib/notarization-request-details"
import { PrincipalUploadDocumentForm } from "./principal-upload-document-form"

/** Guided upload (NEXT_PUBLIC_GUIDED_UPLOAD) on top of the same form the wizard tests drive. */
const guided = vi.hoisted(() => ({ on: true }))
const media = vi.hoisted(() => ({ coarse: false, reduced: false }))

vi.mock("@/core/lib/guided-upload-flag", () => ({
	isGuidedUploadEnabled: () => guided.on,
}))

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
	firstName: "",
	middleName: "",
	lastName: "",
	nameSuffix: "",
	firmBranding: null as { firmName: string } | null,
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

function isUploadDocumentVisible(name: string): boolean {
	const node = screen.queryByLabelText(name, { selector: "div" })
	if (!node) return false
	return node.closest("[aria-hidden='true']") === null
}

function setAppointment() {
	fireEvent.change(screen.getByLabelText("Appointment time (PHT)"), {
		target: { value: "2099-11-20T10:00" },
	})
}

function pick(scope: ReturnType<typeof within>, group: string, option: string) {
	fireEvent.click(
		within(scope.getByRole("radiogroup", { name: group })).getByRole("radio", { name: option })
	)
}

const LISTED_TYPE = NOTARIZATION_DOCUMENT_TYPE_OPTIONS[0]!.label
/** Real timers: the guide waits 450–700 ms per step, and a full-suite run is slow. */
const WAIT = { timeout: 20_000 }

function bar(): HTMLElement {
	return screen.getByTestId("upload-guide-bar")
}

function barTitle(): string {
	return bar().querySelector("p")?.textContent ?? ""
}

async function atStep(title: string | RegExp) {
	await waitFor(() => {
		const text = screen.queryByTestId("upload-guide-bar")?.querySelector("p")?.textContent ?? ""
		if (typeof title === "string") expect(text).toBe(title)
		else expect(text).toMatch(title)
	}, WAIT)
}

function liveText(): string {
	return screen.getByTestId("upload-guide-live").textContent ?? ""
}

function anchor(name: string): HTMLElement {
	const element = document.querySelector<HTMLElement>(`[data-guide-field="${name}"]`)
	if (!element) throw new Error(`No guide anchor ${name}`)
	return element
}

async function pressContinue(user: ReturnType<typeof userEvent.setup>) {
	await user.click(within(bar()).getByRole("button", { name: "Continue" }))
}

/** Step 1 with the guide on: upload, move past the limit, press Next. */
async function guidedToDetails(
	user: ReturnType<typeof userEvent.setup>,
	container: HTMLElement,
	names: string[] = ["deed.pdf"]
) {
	await uploadFiles(container, names)
	await atStep(/· Upload limit for this request$/)
	await pressContinue(user)
	await atStep(/· Continue to Document details$/)
	await user.click(screen.getByRole("button", { name: "Next: Document details" }))
	await screen.findByRole("heading", { name: "Document details" }, { timeout: 20_000 })
}

/** One document through the guide: online (REN), single party, not yet signed. */
async function walkDocument(
	user: ReturnType<typeof userEvent.setup>,
	name: string,
	prefix: string
) {
	const scope = card(name)
	await atStep(new RegExp(`· ${prefix}Notarial act / request$`))
	await pressContinue(user)
	await atStep(new RegExp(`· ${prefix}Select Document Type$`))
	await user.click(scope.getByRole("combobox", { name: "Select Document Type" }))
	await user.click(await screen.findByRole("option", { name: LISTED_TYPE }))
	await atStep(new RegExp(`· ${prefix}Purpose of notarization$`))
	await user.type(
		scope.getByLabelText("Purpose of notarization or notarial request"),
		"Bank requirement"
	)
	await user.keyboard("{Enter}")
	await atStep(new RegExp(`· ${prefix}Who signs this document\\?$`))
	pick(scope, "Who signs this document?", "Only me (single party)")
	await atStep(new RegExp(`· ${prefix}How will you meet the notary\\?$`))
	pick(scope, "How will you meet the notary?", "Online (REN)")
	await atStep(new RegExp(`· ${prefix}Your full legal name$`))
	await pressContinue(user)
	await atStep(new RegExp(`· ${prefix}You: already signed\\?$`))
	pick(scope, "Have you already signed this document?", "No, not yet (for signature)")
}

async function walkAppointment(user: ReturnType<typeof userEvent.setup>) {
	await atStep(/· Appointment time$/)
	setAppointment()
	await pressContinue(user)
	await screen.findByText("All set — review and submit", {}, WAIT)
}

describe("PrincipalUploadDocumentForm guided upload (flag on)", () => {
	let scrollTo: ReturnType<typeof vi.fn>
	const realScrollTo = HTMLElement.prototype.scrollTo
	const realMatchMedia = window.matchMedia

	beforeEach(() => {
		guided.on = true
		media.coarse = false
		media.reduced = false
		profile.name = "Ana Cruz"
		profile.firstName = "Ana"
		profile.middleName = ""
		profile.lastName = "Cruz"
		profile.nameSuffix = ""
		profile.firmBranding = null
		directory.data = []
		createRequest.mockClear()
		updateProfile.mockClear()
		toastError.mockClear()
		tour.currentTour = null
		tour.currentStep = 0
		tour.isNextStepVisible = false
		Element.prototype.scrollIntoView = vi.fn()
		scrollTo = vi.fn()
		HTMLElement.prototype.scrollTo = scrollTo as unknown as typeof HTMLElement.prototype.scrollTo
		window.matchMedia = ((query: string) => ({
			matches: query.includes("coarse")
				? media.coarse
				: query.includes("reduced")
					? media.reduced
					: false,
			media: query,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			addListener: vi.fn(),
			removeListener: vi.fn(),
			dispatchEvent: vi.fn(),
			onchange: null,
		})) as unknown as typeof window.matchMedia
		let uploadCount = 0
		vi.mocked(uploadOpenDocumentFile).mockImplementation(
			async () => ({ fileObjectId: `file-${++uploadCount}` }) as never
		)
	})

	afterEach(() => {
		HTMLElement.prototype.scrollTo = realScrollTo
		window.matchMedia = realMatchMedia
	})

	it("highlights the first required field, dims the rest and announces the step", async () => {
		renderForm(<PrincipalUploadDocumentForm />)
		expect(barTitle()).toBe("Step 1 of 3 · Attach your document")
		expect(anchor("files")).toHaveAttribute("data-guide-state", "current")
		expect(anchor("limit")).toHaveAttribute("data-guide-state", "upcoming")
		expect(liveText()).toBe("Step 1 of 3: Attach your document. Add a PDF, Word or image file.")
		// Nothing is hidden: the dropzone, the limit choice and Next are all still on the page.
		expect(screen.getByText(/Drag and drop PDF, Word, or image files here/i)).toBeVisible()
		expect(screen.getByRole("radiogroup", { name: "Upload limit" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Next: Document details" })).toBeInTheDocument()
		// The guide does not scroll or steal focus before the client does anything.
		expect(scrollTo).not.toHaveBeenCalled()
	})

	it("flag off: no guide UI and no decoration", async () => {
		guided.on = false
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		expect(screen.queryByTestId("upload-guide-bar")).not.toBeInTheDocument()
		expect(screen.queryByTestId("upload-guide-live")).not.toBeInTheDocument()
		expect(container.querySelector("[data-guide-state]")).toBeNull()
		await reachDocumentDetails(container)
		expect(screen.queryByTestId("upload-guide-bar")).not.toBeInTheDocument()
		expect(container.querySelector("[data-guide-state]")).toBeNull()
		expect(screen.getByRole("button", { name: "Submit request" })).toBeInTheDocument()
	}, 60_000)

	it("is off while the Book Notarization tour is showing", async () => {
		tour.isNextStepVisible = true
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		expect(screen.queryByTestId("upload-guide-bar")).not.toBeInTheDocument()
		expect(container.querySelector("[data-guide-state]")).toBeNull()
	})

	it("walks step 1 and step 2 to All set, with the same request as the plain form", async () => {
		const user = userEvent.setup()
		const { container, unmount } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container)
		// The total grows as answers (who signs, how they meet) bring in more fields.
		expect(barTitle()).toBe("Step 1 of 5 · Notarial act / request")
		await walkDocument(user, "deed.pdf", "")
		await walkAppointment(user)
		expect(liveText()).toBe("Guide finished. All set — review and submit.")
		expect(screen.queryByTestId("upload-guide-bar")).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const guidedPayload = sentPayload()
		unmount()

		// The same answers with the guide off.
		guided.on = false
		createRequest.mockClear()
		let plainUploads = 0
		vi.mocked(uploadOpenDocumentFile).mockImplementation(
			async () => ({ fileObjectId: `file-${++plainUploads}` }) as never
		)
		const plain = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(plain.container)
		const scope = card("deed.pdf")
		await user.click(scope.getByRole("combobox", { name: "Select Document Type" }))
		await user.click(await screen.findByRole("option", { name: LISTED_TYPE }))
		fireEvent.change(scope.getByLabelText("Purpose of notarization or notarial request"), {
			target: { value: "Bank requirement" },
		})
		pick(scope, "Who signs this document?", "Only me (single party)")
		pick(scope, "How will you meet the notary?", "Online (REN)")
		pick(scope, "Have you already signed this document?", "No, not yet (for signature)")
		setAppointment()
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		expect(sentPayload()).toEqual(guidedPayload)
	}, 120_000)

	it("advances on a pick, on Enter and on Continue, but not while typing", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container)
		const scope = card("deed.pdf")
		await atStep(/· Notarial act \/ request$/)
		await pressContinue(user)
		await atStep(/· Select Document Type$/)
		await user.click(scope.getByRole("combobox", { name: "Select Document Type" }))
		await user.click(await screen.findByRole("option", { name: LISTED_TYPE }))
		await atStep(/· Purpose of notarization$/)
		await user.type(scope.getByLabelText("Purpose of notarization or notarial request"), "Bank")
		await new Promise(resolve => setTimeout(resolve, 900))
		expect(barTitle()).toMatch(/· Purpose of notarization$/)
		await user.keyboard("{Enter}")
		await atStep(/· Who signs this document\?$/)
		// Enter inside the outer form must not submit the request.
		expect(createRequest).not.toHaveBeenCalled()
	}, 90_000)

	it("holds the Purpose 'required' error until the field is left", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container)
		const scope = card("deed.pdf")
		await atStep(/· Notarial act \/ request$/)
		await pressContinue(user)
		await atStep(/· Select Document Type$/)
		await user.click(scope.getByRole("combobox", { name: "Select Document Type" }))
		await user.click(await screen.findByRole("option", { name: LISTED_TYPE }))
		await atStep(/· Purpose of notarization$/)
		expect(scope.queryByText("This field is required.")).not.toBeInTheDocument()
		fireEvent.blur(scope.getByLabelText("Purpose of notarization or notarial request"))
		expect(scope.getByText("This field is required.")).toBeInTheDocument()
	}, 60_000)

	it("moves the guide when a dimmed unfinished field is clicked, and scrolls and focuses it", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container)
		const scope = card("deed.pdf")
		scrollTo.mockClear()
		await user.click(
			within(scope.getByRole("radiogroup", { name: "Who signs this document?" })).getByRole(
				"radio",
				{
					name: "Only me (single party)",
				}
			)
		)
		// The guide jumped to "Who signs…" and took the pick. The field is done, and the guide
		// returns to the first field that is still open: the notarial act / request confirm.
		await atStep(/· Notarial act \/ request$/)
		expect(anchor("d0-party")).toHaveAttribute("data-guide-state", "done")
		expect(anchor("d0-act")).toHaveAttribute("data-guide-state", "current")
		expect(scrollTo).toHaveBeenCalled()
		expect(scrollTo.mock.calls.at(-1)?.[0]).toMatchObject({ behavior: "smooth" })
		expect(anchor("d0-act").contains(document.activeElement)).toBe(true)
	}, 60_000)

	it("focuses the container instead of the input on touch devices and skips smooth scroll with reduced motion", async () => {
		media.coarse = true
		media.reduced = true
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container)
		const scope = card("deed.pdf")
		await atStep(/· Notarial act \/ request$/)
		await pressContinue(user)
		await atStep(/· Select Document Type$/)
		await user.click(scope.getByRole("combobox", { name: "Select Document Type" }))
		await user.click(await screen.findByRole("option", { name: LISTED_TYPE }))
		await atStep(/· Purpose of notarization$/)
		expect(document.activeElement).toBe(anchor("d0-purpose"))
		expect(scrollTo.mock.calls.at(-1)?.[0]).toMatchObject({ behavior: "auto" })
	}, 60_000)

	it("Exit guide pauses on both steps; Resume jumps to the next unfilled field", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		// Pause on step 1 and carry it to step 2.
		await user.click(within(bar()).getByRole("button", { name: "Exit guide" }))
		expect(liveText()).toBe("Guide paused. Use Resume guide to continue.")
		expect(screen.getByTestId("upload-guide-paused")).toHaveTextContent("Guide paused")
		expect(container.querySelector("[data-guide-state]")).toBeNull()
		await reachDocumentDetails(container)
		expect(screen.getByTestId("upload-guide-paused")).toBeInTheDocument()
		expect(screen.queryByTestId("upload-guide-bar")).not.toBeInTheDocument()
		expect(container.querySelector("[data-guide-state]")).toBeNull()

		// Fill the document type and purpose by hand while paused. Nothing moves.
		const scope = card("deed.pdf")
		await user.click(scope.getByRole("combobox", { name: "Select Document Type" }))
		await user.click(await screen.findByRole("option", { name: LISTED_TYPE }))
		fireEvent.change(scope.getByLabelText("Purpose of notarization or notarial request"), {
			target: { value: "Bank requirement" },
		})
		await new Promise(resolve => setTimeout(resolve, 900))
		expect(screen.queryByTestId("upload-guide-bar")).not.toBeInTheDocument()

		await user.click(
			within(screen.getByTestId("upload-guide-paused")).getByRole("button", {
				name: "Resume guide",
			})
		)
		// Filled fields count as done. The preselected Acknowledgment still needs its confirm.
		await atStep("Step 3 of 5 · Notarial act / request")
		expect(liveText()).toBe(
			"Guide resumed at Step 3 of 5: Notarial act / request. Acknowledgment is preselected: confirm or change it."
		)
		await pressContinue(user)
		await atStep(/· Who signs this document\?$/)

		// Exit and resume again.
		await user.click(within(bar()).getByRole("button", { name: "Exit guide" }))
		expect(screen.getByTestId("upload-guide-paused")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Resume guide" }))
		await atStep(/· Who signs this document\?$/)
	}, 90_000)

	it("Resume on step 1 keeps a prefilled upload limit as a field to confirm", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await user.click(within(bar()).getByRole("button", { name: "Exit guide" }))
		await uploadFiles(container, ["deed.pdf"])
		await user.click(screen.getByRole("button", { name: "Resume guide" }))
		await atStep("Step 2 of 3 · Upload limit for this request")
	}, 60_000)

	it("keeps answers when going Back to upload and forward, and does not replay a finished step", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container)
		const scope = card("deed.pdf")
		await atStep(/· Notarial act \/ request$/)
		await pressContinue(user)
		await atStep(/· Select Document Type$/)
		await user.click(scope.getByRole("combobox", { name: "Select Document Type" }))
		await user.click(await screen.findByRole("option", { name: LISTED_TYPE }))
		await atStep(/· Purpose of notarization$/)

		await user.click(screen.getByRole("button", { name: "Back to documents" }))
		expect(screen.getByText("All set — continue to Document details")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Next: Document details" }))
		await atStep(/· Purpose of notarization$/)
		expect(
			card("deed.pdf").getByRole("combobox", { name: "Select Document Type" })
		).toHaveTextContent(LISTED_TYPE)
	}, 60_000)

	it("shows All set with Restart guide, and Restart begins again", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container)
		await walkDocument(user, "deed.pdf", "")
		await walkAppointment(user)
		expect(screen.getByTestId("upload-guide-all-set")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Restart guide" }))
		await atStep("Step 1 of 8 · Notarial act / request")
	}, 120_000)

	it("reopens the guide only for newly applicable fields, and not when a field is cleared", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container)
		await walkDocument(user, "deed.pdf", "")
		await walkAppointment(user)
		const scope = card("deed.pdf")

		// Clearing the purpose never restarts the guide.
		fireEvent.change(scope.getByLabelText("Purpose of notarization or notarial request"), {
			target: { value: "" },
		})
		expect(screen.queryByTestId("upload-guide-bar")).not.toBeInTheDocument()
		expect(container.querySelector("[data-guide-state='current']")).toBeNull()
		fireEvent.change(scope.getByLabelText("Purpose of notarization or notarial request"), {
			target: { value: "Bank requirement" },
		})

		// Switching to in person brings in "who are you signing for", so the guide reopens there.
		pick(scope, "How will you meet the notary?", "In person (IEN)")
		await atStep(/· You: who are you signing for$/)
	}, 120_000)

	it("keeps the guide paused while fields change, then Resume lands on the first unfilled field", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container)
		await walkDocument(user, "deed.pdf", "")
		await atStep(/· Appointment time$/)
		await user.click(within(bar()).getByRole("button", { name: "Exit guide" }))
		expect(liveText()).toBe("Guide paused. Use Resume guide to continue.")

		// Fill the appointment and switch to in person by hand. That brings in a capacity question.
		setAppointment()
		pick(card("deed.pdf"), "How will you meet the notary?", "In person (IEN)")
		await new Promise(resolve => setTimeout(resolve, 900))
		expect(screen.queryByTestId("upload-guide-bar")).not.toBeInTheDocument()
		expect(screen.getByTestId("upload-guide-paused")).toBeInTheDocument()
		expect(container.querySelector("[data-guide-state]")).toBeNull()

		await user.click(screen.getByRole("button", { name: "Resume guide" }))
		// Eight steps were finished before the pause (seven confirmed, the appointment filled by hand),
		// so the resume continues the same run at step 9 instead of starting a new one.
		await atStep("Step 9 of 9 · You: who are you signing for")
		expect(liveText()).toBe(
			"Guide resumed at Step 9 of 9: You: who are you signing for. Pick an option."
		)
	}, 120_000)

	it("walks the second document on its own page and counts the document in the label", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await guidedToDetails(user, container, ["one.pdf", "two.pdf"])
		await walkDocument(user, "one.pdf", "Document 1: ")
		await atStep(/· Document 2: Notarial act \/ request$/)
		await waitFor(() => expect(isUploadDocumentVisible("two.pdf")).toBe(true), WAIT)
		expect(isUploadDocumentVisible("one.pdf")).toBe(false)
	}, 120_000)
})
