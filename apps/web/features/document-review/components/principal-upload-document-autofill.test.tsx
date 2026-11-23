/// <reference types="@testing-library/jest-dom" />

import type { ReactElement } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { uploadOpenDocumentFile } from "@/features/appointments/lib/upload-appointment-file"

import { PrincipalUploadDocumentForm } from "./principal-upload-document-form"

const createRequest = vi.hoisted(() => vi.fn(async () => ({ id: "req_1" })))
const updateProfile = vi.hoisted(() => vi.fn(async () => ({})))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
	usePathname: () => "/transactions",
	useSearchParams: () => new URLSearchParams(),
}))

vi.mock("nextstepjs", () => ({
	useNextStep: () => ({
		currentTour: null,
		currentStep: 0,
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
			name: "Ana Cruz",
			firstName: "Ana",
			lastName: "Cruz",
			email: "client@example.com",
			role: "client",
			firmBranding: null,
		},
	}),
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useNotaryDirectoryQuery: () => ({ data: [], isLoading: false }),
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
	return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

type SentParty = {
	name?: string
	email?: string | null
	role?: string
	signingStatus?: string | null
	signedAt?: string | null
	signedLocation?: string | null
	principalCapacity?: string | null
}

type SentDocument = {
	documentType?: string
	phDocumentType?: string
	documentTypeOther?: string
	purposeOfNotarization?: string
	notarizationType?: string
	signingDetails: {
		notarizationMode?: string | null
		mode: string
		parties: SentParty[]
	}
}

function sentDocuments(): SentDocument[] {
	const payload = createRequest.mock.calls[0] as unknown as [{ documents: SentDocument[] }]
	return payload[0].documents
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

async function onDocument(
	user: ReturnType<typeof userEvent.setup>,
	name: string,
	run: (scope: ReturnType<typeof within>) => void | Promise<void>
) {
	await showDocument(user, name)
	await run(card(name))
}

function purposeInput(scope: ReturnType<typeof within>) {
	return scope.getByLabelText("Purpose of notarization or notarial request")
}

function setPurpose(scope: ReturnType<typeof within>, value: string) {
	fireEvent.change(purposeInput(scope), { target: { value } })
}

function pick(scope: ReturnType<typeof within>, group: string, option: string) {
	fireEvent.click(
		within(scope.getByRole("radiogroup", { name: group })).getByRole("radio", { name: option })
	)
}

async function chooseDocumentType(
	user: ReturnType<typeof userEvent.setup>,
	scope: ReturnType<typeof within>,
	name: string
) {
	await user.click(scope.getByRole("combobox", { name: "Select Document Type" }))
	await user.click(await screen.findByRole("option", { name }))
}

async function chooseNotarialAct(
	user: ReturnType<typeof userEvent.setup>,
	scope: ReturnType<typeof within>,
	name: string
) {
	await user.click(scope.getByRole("combobox", { name: "Notarial act" }))
	await user.click(await screen.findByRole("option", { name }))
}

function setAppointment() {
	fireEvent.change(screen.getByLabelText("Appointment time (PHT)"), {
		target: { value: "2099-11-20T10:00" },
	})
}

function signAsUploader(scope: ReturnType<typeof within>, status: "pre_signed" | "to_sign") {
	pick(scope, "Who signs this document?", "Only me (single party)")
	pick(scope, "How will you meet the notary?", "In person (IEN)")
	const you = within(scope.getByRole("group", { name: "Your details" }))
	pick(you, "Who are you signing for?", "Myself (individual)")
	if (status === "pre_signed") {
		pick(you, "Have you already signed this document?", "Yes, already signed (pre-signed)")
		fireEvent.change(you.getByLabelText("Date signed"), { target: { value: "2026-10-30" } })
		fireEvent.change(you.getByLabelText("Place signed"), { target: { value: "Quezon City" } })
		return
	}
	pick(you, "Have you already signed this document?", "No, not yet (for signature)")
}

async function uploadFiles(container: HTMLElement, names: string[]) {
	const input = container.querySelector('input[type="file"]') as HTMLInputElement
	const files = names.map(name => new File(["%PDF-1.4"], name, { type: "application/pdf" }))
	Object.defineProperty(input, "files", { configurable: true, value: files })
	fireEvent.change(input)
	for (const name of names) {
		await screen.findByRole("button", { name: `Remove ${name}` }, { timeout: 20_000 })
	}
}

async function reachDocumentDetails(container: HTMLElement, names: string[]) {
	await uploadFiles(container, names)
	const continueButton = await screen.findByRole("button", { name: "Next: Document details" })
	await waitFor(() => expect(continueButton).toBeEnabled())
	fireEvent.click(continueButton)
	await screen.findByRole("heading", { name: "Document details" })
}

async function closeCopyRequestForm(user: ReturnType<typeof userEvent.setup>) {
	const dialog = screen.getByRole("dialog", { name: "Fill out Copy Request" })
	const close = within(dialog)
		.getAllByRole("button", { name: "Close" })
		.find(button => button.getAttribute("data-slot") === "button")
	if (!close) throw new Error("Copy Request close button is missing")
	await user.click(close)
	await waitFor(() =>
		expect(screen.queryByRole("dialog", { name: "Fill out Copy Request" })).not.toBeInTheDocument()
	)
}

async function backAndAdd(container: HTMLElement, name: string) {
	fireEvent.click(screen.getByRole("button", { name: "Back to documents" }))
	await uploadFiles(container, [name])
	const continueButton = await screen.findByRole("button", { name: "Next: Document details" })
	await waitFor(() => expect(continueButton).toBeEnabled())
	fireEvent.click(continueButton)
	await screen.findByRole("heading", { name: "Document details" })
}

function autofillCheckbox() {
	return screen.getByRole("checkbox", { name: "Autofill all documents" })
}

describe("Principal upload autofill (QUA-380)", () => {
	beforeEach(() => {
		createRequest.mockClear()
		updateProfile.mockClear()
		updateProfile.mockResolvedValue({})
		Element.prototype.scrollIntoView = vi.fn()
		let uploadCount = 0
		vi.mocked(uploadOpenDocumentFile).mockImplementation(
			async () => ({ fileObjectId: `file-${++uploadCount}` }) as never
		)
	})

	it("hides the checkbox when only one file is uploaded", async () => {
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf"])
		expect(
			screen.queryByRole("checkbox", { name: "Autofill all documents" })
		).not.toBeInTheDocument()
		expect(screen.queryByText(/Automatically copies the document type/)).not.toBeInTheDocument()
	}, 60_000)

	it("copies empty destination fields immediately and keeps later edits independent", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		expect(screen.getByText("Document 1 of 2")).toBeInTheDocument()
		await onDocument(user, "one.pdf", async one => {
			setPurpose(one, "Bank requirement")
			await chooseDocumentType(user, one, "Real Estate Deeds")
		})

		await user.click(autofillCheckbox())
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
		expect(autofillCheckbox()).toBeChecked()
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Bank requirement")
			expect(two.getByRole("combobox", { name: "Select Document Type" })).toHaveTextContent(
				"Real Estate Deeds"
			)
			setPurpose(two, "Dest only")
		})
		await onDocument(user, "one.pdf", one => {
			expect(purposeInput(one)).toHaveValue("Bank requirement")
			setPurpose(one, "Source only")
		})
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Dest only")
		})

		await user.click(autofillCheckbox())
		expect(autofillCheckbox()).not.toBeChecked()
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Dest only")
		})
		await onDocument(user, "one.pdf", one => {
			setPurpose(one, "After uncheck")
		})
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Dest only")
		})
	}, 60_000)

	it("autofills later document pages when the checkbox is checked before the first document is filled", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])

		await user.click(autofillCheckbox())
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
		expect(autofillCheckbox()).toBeChecked()

		await onDocument(user, "one.pdf", async one => {
			setPurpose(one, "Bank requirement")
			await chooseDocumentType(user, one, "Real Estate Deeds")
			signAsUploader(one, "pre_signed")
		})

		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Bank requirement")
			expect(two.getByRole("combobox", { name: "Select Document Type" })).toHaveTextContent(
				"Real Estate Deeds"
			)
			expect(
				within(two.getByRole("radiogroup", { name: "Who signs this document?" })).getByRole(
					"radio",
					{ name: "Only me (single party)" }
				)
			).toBeChecked()
			expect(
				within(two.getByRole("radiogroup", { name: "How will you meet the notary?" })).getByRole(
					"radio",
					{ name: "In person (IEN)" }
				)
			).toBeChecked()
			const you = within(two.getByRole("group", { name: "Your details" }))
			expect(you.getByRole("radio", { name: "Yes, already signed (pre-signed)" })).toBeChecked()
			expect(you.getByLabelText("Place signed")).toHaveValue("Quezon City")
		})
	}, 60_000)

	it("copies who signs, meeting mode, and signer answers when autofill is checked", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		await onDocument(user, "one.pdf", async one => {
			await chooseDocumentType(user, one, "Real Estate Deeds")
			setPurpose(one, "Bank requirement")
			signAsUploader(one, "pre_signed")
		})

		await user.click(autofillCheckbox())
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
		expect(autofillCheckbox()).toBeChecked()

		await onDocument(user, "two.pdf", two => {
			expect(
				within(two.getByRole("radiogroup", { name: "Who signs this document?" })).getByRole(
					"radio",
					{ name: "Only me (single party)" }
				)
			).toBeChecked()
			expect(
				within(two.getByRole("radiogroup", { name: "How will you meet the notary?" })).getByRole(
					"radio",
					{ name: "In person (IEN)" }
				)
			).toBeChecked()
			const you = within(two.getByRole("group", { name: "Your details" }))
			expect(you.getByRole("radio", { name: "Yes, already signed (pre-signed)" })).toBeChecked()
			expect(you.getByLabelText("Date signed")).toHaveValue("2026-10-30")
			expect(you.getByLabelText("Place signed")).toHaveValue("Quezon City")
		})
	}, 60_000)

	it("lists a differing acknowledgment and leaves every field unchanged on cancel and escape", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		await onDocument(user, "two.pdf", two => {
			setPurpose(two, "Keep me")
		})
		await onDocument(user, "one.pdf", async one => {
			await chooseNotarialAct(user, one, "Jurat")
			setPurpose(one, "Court")
		})

		await user.click(autofillCheckbox())
		const dialog = await screen.findByRole("alertdialog")
		expect(dialog).toHaveTextContent("two.pdf")
		expect(dialog).toHaveTextContent("Notarial act / request: Acknowledgment → Jurat")
		expect(dialog).toHaveTextContent("Purpose of notarization or notarial request: Keep me → Court")
		await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
		expect(autofillCheckbox()).not.toBeChecked()
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Keep me")
			expect(two.getByRole("combobox", { name: "Notarial act" })).toHaveTextContent(
				"Acknowledgment"
			)
		})

		await user.click(autofillCheckbox())
		expect(await screen.findByRole("alertdialog")).toBeInTheDocument()
		await user.keyboard("{Escape}")
		await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
		expect(autofillCheckbox()).not.toBeChecked()
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Keep me")
			expect(two.getByRole("combobox", { name: "Notarial act" })).toHaveTextContent(
				"Acknowledgment"
			)
		})
	}, 60_000)

	it("drops the overwrite preview when details change and does not apply the old plan", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		await onDocument(user, "one.pdf", one => {
			setPurpose(one, "Court")
		})
		await onDocument(user, "two.pdf", two => {
			setPurpose(two, "Keep me")
		})
		await showDocument(user, "one.pdf")
		await user.click(autofillCheckbox())
		expect(await screen.findByRole("alertdialog")).toBeInTheDocument()

		setPurpose(card("one.pdf"), "Changed after")
		await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument())
		expect(autofillCheckbox()).not.toBeChecked()
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Keep me")
		})
		await onDocument(user, "one.pdf", one => {
			expect(purposeInput(one)).toHaveValue("Changed after")
		})
	}, 60_000)

	it("gives a file added while checked the first document's latest details only", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		await onDocument(user, "one.pdf", one => {
			setPurpose(one, "Snapshot")
		})
		await onDocument(user, "two.pdf", two => {
			setPurpose(two, "Other purpose")
		})
		await user.click(autofillCheckbox())
		await user.click(
			within(await screen.findByRole("alertdialog")).getByRole("button", {
				name: "Autofill and overwrite",
			})
		)
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Snapshot")
		})
		await onDocument(user, "one.pdf", one => {
			setPurpose(one, "Latest")
		})
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Snapshot")
		})

		await backAndAdd(container, "three.pdf")
		expect(autofillCheckbox()).toBeChecked()
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Snapshot")
		})
		await onDocument(user, "three.pdf", three => {
			expect(purposeInput(three)).toHaveValue("Latest")
		})
		await onDocument(user, "one.pdf", one => {
			expect(purposeInput(one)).toHaveValue("Latest")
		})
	}, 60_000)

	it("does not rewrite an existing file when the first file is removed, and new files follow the new first file", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		await onDocument(user, "one.pdf", one => {
			setPurpose(one, "Alpha")
		})
		await onDocument(user, "two.pdf", two => {
			setPurpose(two, "Beta")
		})
		await user.click(autofillCheckbox())
		await user.click(
			within(await screen.findByRole("alertdialog")).getByRole("button", {
				name: "Autofill and overwrite",
			})
		)
		await onDocument(user, "one.pdf", one => {
			setPurpose(one, "Gamma")
		})
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Alpha")
		})

		fireEvent.click(screen.getByRole("button", { name: "Back to documents" }))
		fireEvent.click(screen.getByRole("button", { name: "Remove one.pdf" }))
		await uploadFiles(container, ["three.pdf"])
		const continueButton = await screen.findByRole("button", { name: "Next: Document details" })
		fireEvent.click(continueButton)
		await screen.findByRole("heading", { name: "Document details" })

		expect(autofillCheckbox()).toBeChecked()
		await onDocument(user, "two.pdf", two => {
			expect(purposeInput(two)).toHaveValue("Alpha")
		})
		await onDocument(user, "three.pdf", three => {
			expect(purposeInput(three)).toHaveValue("Alpha")
		})
	}, 60_000)

	it("keeps each Copy Request form on its own file", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		for (const name of ["one.pdf", "two.pdf"] as const) {
			await onDocument(user, name, scope => {
				fireEvent.click(
					within(scope.getByRole("radiogroup", { name: "Notarial act or request" })).getByRole(
						"radio",
						{ name: /Notarial Request/ }
					)
				)
			})
		}

		await onDocument(user, "two.pdf", async two => {
			await user.click(two.getByRole("button", { name: "Fill out Form" }))
		})
		fireEvent.change(screen.getByLabelText("Name of Requesting Party"), {
			target: { value: "Dest Party Only" },
		})
		await closeCopyRequestForm(user)

		await onDocument(user, "one.pdf", async one => {
			await user.click(one.getByRole("button", { name: "Fill out Form" }))
		})
		fireEvent.change(screen.getByLabelText("Name of Requesting Party"), {
			target: { value: "Source Party" },
		})
		await closeCopyRequestForm(user)

		await onDocument(user, "one.pdf", one => {
			setPurpose(one, "Bank requirement")
		})
		await onDocument(user, "two.pdf", two => {
			setPurpose(two, "Keep me")
		})
		await user.click(autofillCheckbox())
		await user.click(
			within(await screen.findByRole("alertdialog")).getByRole("button", {
				name: "Autofill and overwrite",
			})
		)

		await onDocument(user, "two.pdf", async two => {
			await user.click(two.getByRole("button", { name: "Fill out Form" }))
		})
		expect(await screen.findByLabelText("Name of Requesting Party")).toHaveValue("Dest Party Only")
		await closeCopyRequestForm(user)
		await onDocument(user, "one.pdf", async one => {
			await user.click(one.getByRole("button", { name: "Fill out Form" }))
		})
		expect(await screen.findByLabelText("Name of Requesting Party")).toHaveValue("Source Party")
	}, 60_000)

	it("forces unsigned on a copied jurat type and leaves the signer's identity in place", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		await onDocument(user, "one.pdf", async one => {
			signAsUploader(one, "to_sign")
			await chooseDocumentType(user, one, "Affidavits")
			setPurpose(one, "Court")
		})
		await onDocument(user, "two.pdf", async two => {
			await chooseDocumentType(user, two, "Real Estate Deeds")
			setPurpose(two, "Sale")
			signAsUploader(two, "pre_signed")
			expect(
				within(two.getByRole("group", { name: "Your details" })).getByLabelText("Place signed")
			).toHaveValue("Quezon City")
		})

		await user.click(autofillCheckbox())
		await user.click(
			within(await screen.findByRole("alertdialog")).getByRole("button", {
				name: "Autofill and overwrite",
			})
		)
		await showDocument(user, "two.pdf")
		await waitFor(() =>
			expect(
				within(card("two.pdf").getByRole("group", { name: "Your details" })).queryByLabelText(
					"Date signed"
				)
			).not.toBeInTheDocument()
		)
		expect(
			within(card("two.pdf").getByRole("group", { name: "Your details" })).getByLabelText(
				"First name"
			)
		).toHaveValue("Ana")
		expect(
			within(card("two.pdf").getByRole("group", { name: "Your details" })).getByLabelText(
				"Last name"
			)
		).toHaveValue("Cruz")

		setAppointment()
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const documents = sentDocuments()
		expect(documents.map(document => document.documentType)).toEqual(["Affidavits", "Affidavits"])
		expect(documents.map(document => document.purposeOfNotarization)).toEqual(["Court", "Court"])
		expect(documents[1]!.signingDetails.parties[0]).toMatchObject({
			name: "Ana Cruz",
			signingStatus: "to_sign",
			signedAt: null,
			signedLocation: null,
		})
		expect(documents[1]!.signingDetails.notarizationMode).toBe("in_person")
	}, 60_000)

	it("submits independent per-file details and keeps a pre-signed signer when the type is not unsigned", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		await onDocument(user, "one.pdf", async one => {
			await chooseDocumentType(user, one, "Real Estate Deeds")
			setPurpose(one, "Bank requirement")
			signAsUploader(one, "to_sign")
		})
		await onDocument(user, "two.pdf", async two => {
			await chooseDocumentType(user, two, "Powers of Attorney (POAs)")
			setPurpose(two, "Representation")
			pick(two, "Who signs this document?", "Me and others (multiple parties)")
			pick(two, "How will you meet the notary?", "In person (IEN)")
			const you = within(two.getByRole("group", { name: "Your details" }))
			pick(you, "Who are you signing for?", "Myself (individual)")
			pick(you, "Have you already signed this document?", "Yes, already signed (pre-signed)")
			fireEvent.change(you.getByLabelText("Date signed"), { target: { value: "2026-10-30" } })
			fireEvent.change(you.getByLabelText("Place signed"), { target: { value: "Quezon City" } })
			const signer = within(two.getByRole("group", { name: "Signer 2" }))
			fireEvent.change(signer.getByLabelText("First name"), { target: { value: "Maria" } })
			fireEvent.change(signer.getByLabelText("Last name"), { target: { value: "Clara" } })
			fireEvent.change(signer.getByLabelText("Email"), { target: { value: "maria@example.com" } })
			pick(signer, "What is this person's role?", "Witness")
			pick(signer, "Has this person already signed the document?", "No, not yet (for signature)")
		})

		await user.click(autofillCheckbox())
		await user.click(
			within(await screen.findByRole("alertdialog")).getByRole("button", {
				name: "Autofill and overwrite",
			})
		)
		await onDocument(user, "two.pdf", async two => {
			expect(two.getByRole("combobox", { name: "Select Document Type" })).toHaveTextContent(
				"Real Estate Deeds"
			)
			// Autofill copied document 1's single-party / for-signature answers.
			expect(
				within(two.getByRole("radiogroup", { name: "Who signs this document?" })).getByRole(
					"radio",
					{ name: "Only me (single party)" }
				)
			).toBeChecked()
			await chooseDocumentType(user, two, "Powers of Attorney (POAs)")
			setPurpose(two, "Dest only")
			pick(two, "Who signs this document?", "Me and others (multiple parties)")
			pick(two, "How will you meet the notary?", "In person (IEN)")
			const you = within(two.getByRole("group", { name: "Your details" }))
			pick(you, "Who are you signing for?", "Myself (individual)")
			pick(you, "Have you already signed this document?", "Yes, already signed (pre-signed)")
			fireEvent.change(you.getByLabelText("Date signed"), { target: { value: "2026-10-30" } })
			fireEvent.change(you.getByLabelText("Place signed"), { target: { value: "Quezon City" } })
			const signer = within(two.getByRole("group", { name: "Signer 2" }))
			fireEvent.change(signer.getByLabelText("First name"), { target: { value: "Maria" } })
			fireEvent.change(signer.getByLabelText("Last name"), { target: { value: "Clara" } })
			fireEvent.change(signer.getByLabelText("Email"), { target: { value: "maria@example.com" } })
			pick(signer, "What is this person's role?", "Witness")
			pick(signer, "Has this person already signed the document?", "No, not yet (for signature)")
		})
		await onDocument(user, "one.pdf", one => {
			setPurpose(one, "Source only")
		})
		await showDocument(user, "two.pdf")
		setAppointment()
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		await waitFor(() => expect(createRequest).toHaveBeenCalledTimes(1))
		const documents = sentDocuments()
		expect(documents[0]).toMatchObject({
			documentType: "Real Estate Deeds",
			phDocumentType: "deed",
			purposeOfNotarization: "Source only",
			notarizationType: "acknowledgment",
		})
		expect(documents[1]).toMatchObject({
			documentType: "Powers of Attorney (POAs)",
			phDocumentType: "power_of_attorney",
			purposeOfNotarization: "Dest only",
			notarizationType: "acknowledgment",
		})
		expect(documents[0]!.signingDetails.parties).toHaveLength(1)
		expect(documents[0]!.signingDetails.parties[0]).toMatchObject({ signingStatus: "to_sign" })
		expect(documents[1]!.signingDetails.parties).toHaveLength(2)
		expect(documents[1]!.signingDetails.parties[0]).toMatchObject({
			name: "Ana Cruz",
			signingStatus: "pre_signed",
			signedLocation: "Quezon City",
		})
		expect(documents[1]!.signingDetails.parties[1]).toMatchObject({
			email: "maria@example.com",
			role: "witness",
			signingStatus: "to_sign",
		})
		expect(JSON.stringify(documents[0])).not.toContain("maria@example.com")
	}, 60_000)

	it("requires the Other name on each document after autofill", async () => {
		const user = userEvent.setup()
		const { container } = renderForm(<PrincipalUploadDocumentForm />)
		await reachDocumentDetails(container, ["one.pdf", "two.pdf"])
		await onDocument(user, "one.pdf", async one => {
			setPurpose(one, "Bank requirement")
			await chooseDocumentType(user, one, "Others")
			fireEvent.change(one.getByLabelText("Document type name"), { target: { value: "MOA" } })
			signAsUploader(one, "to_sign")
		})
		await onDocument(user, "two.pdf", async two => {
			setPurpose(two, "Sale")
			await chooseDocumentType(user, two, "Others")
			fireEvent.change(two.getByLabelText("Document type name"), { target: { value: "SPA" } })
			signAsUploader(two, "to_sign")
		})

		await user.click(autofillCheckbox())
		await user.click(
			within(await screen.findByRole("alertdialog")).getByRole("button", {
				name: "Autofill and overwrite",
			})
		)
		await onDocument(user, "two.pdf", two => {
			expect(two.getByLabelText("Document type name")).toHaveValue("MOA")
			fireEvent.change(two.getByLabelText("Document type name"), { target: { value: "" } })
		})
		setAppointment()
		await user.click(screen.getByRole("button", { name: "Submit request" }))
		expect(
			await screen.findByText("Document 2 (two.pdf): This field is required.")
		).toBeInTheDocument()
		expect(
			screen.queryByText("Document 1 (one.pdf): This field is required.")
		).not.toBeInTheDocument()
		expect(createRequest).not.toHaveBeenCalled()
	}, 60_000)
})
