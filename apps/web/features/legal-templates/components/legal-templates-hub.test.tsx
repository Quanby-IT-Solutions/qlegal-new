import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LegalTemplatesHub } from "@/features/legal-templates/components/legal-templates-hub"
import { defaultDeedOfAbsoluteSaleMotorVehicle } from "@/features/legal-templates/types"

const useAuthProfileMeQueryMock = vi.fn()
const useLegalTemplateFormsQueryMock = vi.fn()
const getUploadAccessMutateAsyncMock = vi.fn()
const registerUploadMutateAsyncMock = vi.fn()
const createCustomFormMutateAsyncMock = vi.fn()
const validateUploadMutateAsyncMock = vi.fn()
const useSavedDocumentsQueryMock = vi.fn()
const createSavedDocumentMutateAsyncMock = vi.fn()
const updateSavedDocumentMutateAsyncMock = vi.fn()
const usePersonalTemplatesQueryMock = vi.fn()
const createBlankMutateAsyncMock = vi.fn()

vi.mock("@/features/legal-templates/api/personal-templates.hooks", () => ({
	usePersonalTemplatesQuery: () => usePersonalTemplatesQueryMock(),
	useCreatePersonalTemplateMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
	useCreateBlankPersonalTemplateMutation: () => ({
		isPending: false,
		mutateAsync: createBlankMutateAsyncMock,
	}),
	useUpdatePersonalTemplateMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
	useDeletePersonalTemplateMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))

vi.mock("@/features/legal-templates/components/personal-template-editor", () => ({
	PersonalTemplateEditor: ({ id }: { id: string }) => (
		<div data-testid="personal-template-editor">{id}</div>
	),
}))

vi.mock("@/features/legal-templates/components/custom-docx-template-editor", () => ({
	CustomDocxTemplateEditor: ({
		formId,
		formName,
		validationStatus,
	}: {
		formId: string
		formName: string
		validationStatus?: string
	}) => (
		<div data-testid="custom-docx-editor">
			{formId}|{formName}|{validationStatus}
		</div>
	),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => useAuthProfileMeQueryMock(),
}))

vi.mock("@/features/legal-templates/api/legal-templates.hooks", () => ({
	uploadLegalTemplateFile: vi.fn(),
	useCreateCustomLegalTemplateFormMutation: () => ({
		isPending: false,
		mutateAsync: createCustomFormMutateAsyncMock,
	}),
	useLegalTemplateFormsQuery: () => useLegalTemplateFormsQueryMock(),
	useLegalTemplateUploadAccessMutation: () => ({
		isPending: false,
		mutateAsync: getUploadAccessMutateAsyncMock,
	}),
	useRegisterLegalTemplateUploadMutation: () => ({
		isPending: false,
		mutateAsync: registerUploadMutateAsyncMock,
	}),
	useValidateLegalTemplateUploadMutation: () => ({
		isPending: false,
		mutateAsync: validateUploadMutateAsyncMock,
	}),
	useLegalTemplateSavedDocumentsQuery: () => useSavedDocumentsQueryMock(),
	useCreateLegalTemplateSavedDocumentMutation: () => ({
		isPending: false,
		mutateAsync: createSavedDocumentMutateAsyncMock,
	}),
	useUpdateLegalTemplateSavedDocumentMutation: () => ({
		isPending: false,
		mutateAsync: updateSavedDocumentMutateAsyncMock,
	}),
	useDeleteLegalTemplateSavedDocumentMutation: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))

describe("LegalTemplatesHub ENP template manager", () => {
	beforeEach(() => {
		useAuthProfileMeQueryMock.mockReset()
		useLegalTemplateFormsQueryMock.mockReset()
		createSavedDocumentMutateAsyncMock.mockReset()
		updateSavedDocumentMutateAsyncMock.mockReset()
		useSavedDocumentsQueryMock.mockReturnValue({ data: [], isPending: false })
		usePersonalTemplatesQueryMock.mockReturnValue({ data: [], isLoading: false })
		getUploadAccessMutateAsyncMock.mockReset()
		registerUploadMutateAsyncMock.mockReset()
		createCustomFormMutateAsyncMock.mockReset()
		validateUploadMutateAsyncMock.mockReset()
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: undefined,
			isPending: false,
			isError: false,
		})
		getUploadAccessMutateAsyncMock.mockResolvedValue({
			accessUrl: "https://files.example.test/custom-template.pdf",
		})
		vi.stubGlobal(
			"open",
			vi.fn(() => ({}))
		)
	})

	function renderHub() {
		const queryClient = new QueryClient({
			defaultOptions: {
				queries: { retry: false },
			},
		})

		return render(
			<QueryClientProvider client={queryClient}>
				<LegalTemplatesHub />
			</QueryClientProvider>
		)
	}

	it("does not offer template uploads to non-ENP users", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "client" },
			isPending: false,
		})

		renderHub()

		expect(screen.queryByRole("button", { name: /upload template/i })).not.toBeInTheDocument()
		expect(screen.queryByText(/personal templates/i)).not.toBeInTheDocument()
	})

	it("gives ENPs one Upload template button instead of the old template manager", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()

		expect(screen.queryByRole("heading", { name: /template manager/i })).not.toBeInTheDocument()
		// The header button; the empty My documents row offers a second one.
		await user.click(screen.getAllByRole("button", { name: /upload template/i })[0])
		expect(screen.getByRole("dialog", { name: /upload template/i })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /upload and edit/i })).toBeDisabled()
	})

	it("starts a blank personal template and opens it in the editor", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({ data: { role: "enp" }, isPending: false })
		createBlankMutateAsyncMock.mockResolvedValue({ id: "tpl-blank", title: "Authorization letter" })

		renderHub()

		await user.click(screen.getByRole("button", { name: /new template/i }))
		await user.click(await screen.findByRole("menuitem", { name: /blank document/i }))
		const title = screen.getByLabelText("Title")
		await user.clear(title)
		await user.type(title, "Authorization letter")
		await user.click(screen.getByRole("button", { name: "Create" }))

		expect(createBlankMutateAsyncMock).toHaveBeenCalledWith({ title: "Authorization letter" })
		expect(await screen.findByTestId("personal-template-editor")).toHaveTextContent("tpl-blank")
	})

	it("lists personal templates and opens one in the word-processor editor", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		usePersonalTemplatesQueryMock.mockReturnValue({
			isLoading: false,
			data: [
				{
					id: "tpl-1",
					title: "My Deed of Sale",
					description: "Office format",
					sourceFileName: "deed.docx",
					createdAt: "2026-10-17T00:00:00.000Z",
					updatedAt: "2026-10-17T00:00:00.000Z",
				},
			],
		})

		renderHub()

		expect(screen.getByText(/Personal · Office format/)).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /^my deed of sale/i }))
		expect(screen.getByTestId("personal-template-editor")).toHaveTextContent("tpl-1")
	})

	it("renders built-in legal templates while forms are unavailable", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "client" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: undefined,
			isPending: true,
			isError: false,
		})

		renderHub()

		expect(
			screen.getByRole("button", { name: /deed of absolute sale of motor vehicle/i })
		).toBeInTheDocument()
		const templates = within(screen.getByRole("region", { name: "Templates" }))
		expect(templates.getByRole("button", { name: /affidavit of loss/i })).toBeInTheDocument()
		expect(
			templates.getByRole("button", { name: /deed of absolute sale \(contract affecting land\)/i })
		).toBeInTheDocument()
		expect(
			templates.queryByRole("button", { name: /^use template: deed of absolute sale$/i })
		).not.toBeInTheDocument()
	})

	it("shows Affidavit of Loss and the land/MV deeds to firm / sub-org accounts too", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: {
				role: "enp",
				firmBranding: { subOrgId: "firm-1", name: "Acme Law" },
			},
			isPending: false,
		})

		renderHub()

		const templates = within(screen.getByRole("region", { name: "Templates" }))
		expect(templates.getByRole("button", { name: /affidavit of loss/i })).toBeInTheDocument()
		expect(templates.getAllByRole("button", { name: /deed of absolute sale/i })).toHaveLength(2)
		expect(screen.queryByRole("button", { name: /contract of lease/i })).not.toBeInTheDocument()
	})

	it("lists saved documents and reopens one in its editor with its contents", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({ data: { role: "enp" }, isPending: false })
		useSavedDocumentsQueryMock.mockReturnValue({
			data: [
				{
					id: "doc-1",
					templateId: "deed-of-absolute-sale",
					title: "Villanueva to Bautista — Lot 12",
					data: { tctNo: "123-2021004817" },
					createdAt: "2026-10-15T08:00:00.000Z",
					updatedAt: "2026-10-15T08:00:00.000Z",
				},
			],
			isPending: false,
		})

		renderHub()

		expect(screen.getByRole("heading", { name: /my documents/i })).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /^villanueva to bautista/i }))

		expect(screen.getByText("Villanueva to Bautista — Lot 12")).toBeInTheDocument()
		expect(screen.getByLabelText("TCT No.")).toHaveValue("123-2021004817")
		// One save button for an open document: Save changes replaces Save Draft.
		expect(screen.queryByRole("button", { name: "Save Draft" })).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Save changes" }))
		expect(updateSavedDocumentMutateAsyncMock).toHaveBeenCalledWith({
			id: "doc-1",
			data: expect.objectContaining({ tctNo: "123-2021004817" }),
		})
	})

	it("lets clients fill in and export templates but not save them as documents", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({ data: { role: "client" }, isPending: false })
		useSavedDocumentsQueryMock.mockReturnValue({
			data: [
				{
					id: "doc-1",
					templateId: "deed-of-absolute-sale",
					title: "Someone else's view",
					data: {},
					createdAt: "2026-10-15T08:00:00.000Z",
					updatedAt: "2026-10-15T08:00:00.000Z",
				},
			],
			isPending: false,
		})

		renderHub()

		expect(screen.queryByRole("heading", { name: /my documents/i })).not.toBeInTheDocument()
		await user.click(
			screen.getByRole("button", { name: /deed of absolute sale of motor vehicle/i })
		)

		expect(screen.queryByRole("button", { name: /save as/i })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Save Draft" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Export PDF" })).toBeInTheDocument()
	})

	it("saves a filled-in template under a new title", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({ data: { role: "enp" }, isPending: false })
		createSavedDocumentMutateAsyncMock.mockImplementation(async input => ({
			id: "doc-2",
			createdAt: "2026-10-15T08:00:00.000Z",
			updatedAt: "2026-10-15T08:00:00.000Z",
			...input,
		}))

		renderHub()

		await user.click(
			screen.getByRole("button", { name: /deed of absolute sale of motor vehicle/i })
		)
		await user.click(screen.getByRole("button", { name: "Save as…" }))
		const title = screen.getByLabelText("Title")
		await user.clear(title)
		await user.type(title, "Vios sale — J. Cruz")
		await user.click(screen.getByRole("button", { name: "Save" }))

		expect(createSavedDocumentMutateAsyncMock).toHaveBeenCalledWith(
			expect.objectContaining({
				templateId: "deed-of-absolute-sale-motor-vehicle",
				title: "Vios sale — J. Cruz",
			})
		)
		expect(await screen.findByText("Vios sale — J. Cruz")).toBeInTheDocument()
	})

	it("keeps the working draft when leaving the editor without saving", async () => {
		const user = userEvent.setup()
		localStorage.removeItem("qlegal:legal-template:deed-of-absolute-sale-motor-vehicle")
		useAuthProfileMeQueryMock.mockReturnValue({ data: { role: "enp" }, isPending: false })

		renderHub()

		await user.click(
			screen.getByRole("button", { name: /deed of absolute sale of motor vehicle/i })
		)
		await user.type(screen.getByLabelText("Make"), "Toyota")
		await user.click(screen.getByRole("button", { name: /templates/i }))

		const draft = JSON.parse(
			localStorage.getItem("qlegal:legal-template:deed-of-absolute-sale-motor-vehicle") ?? "{}"
		)
		expect(draft.vehicleMake).toBe("Toyota")
		expect(createSavedDocumentMutateAsyncMock).not.toHaveBeenCalled()

		await user.click(
			screen.getByRole("button", { name: /deed of absolute sale of motor vehicle/i })
		)
		expect(screen.getByLabelText("Make")).toHaveValue("Toyota")
	})

	it("clears the form back to a blank template", async () => {
		const user = userEvent.setup()
		localStorage.setItem(
			"qlegal:legal-template:deed-of-absolute-sale-motor-vehicle",
			JSON.stringify({ ...defaultDeedOfAbsoluteSaleMotorVehicle, vehicleMake: "Toyota" })
		)
		useAuthProfileMeQueryMock.mockReturnValue({ data: { role: "enp" }, isPending: false })

		renderHub()

		await user.click(
			screen.getByRole("button", { name: /deed of absolute sale of motor vehicle/i })
		)
		expect(screen.getByLabelText("Make")).toHaveValue("Toyota")

		await user.click(screen.getByRole("button", { name: "Clear" }))
		const dialog = screen.getByRole("dialog")
		await user.click(within(dialog).getByRole("button", { name: "Clear" }))

		expect(screen.getByLabelText("Make")).toHaveValue("")
		expect(
			JSON.parse(
				localStorage.getItem("qlegal:legal-template:deed-of-absolute-sale-motor-vehicle") ?? "null"
			)
		).toEqual(defaultDeedOfAbsoluteSaleMotorVehicle)
	})

	it("stops saving new documents once all five slots are used", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({ data: { role: "enp" }, isPending: false })
		useSavedDocumentsQueryMock.mockReturnValue({
			data: Array.from({ length: 5 }, (_, i) => ({
				id: `doc-${i}`,
				templateId: "deed-of-absolute-sale",
				title: `Saved ${i + 1}`,
				data: {},
				createdAt: "2026-10-15T08:00:00.000Z",
				updatedAt: "2026-10-15T08:00:00.000Z",
			})),
			isPending: false,
		})

		renderHub()

		expect(screen.getByRole("heading", { name: /saved documents · 5 of 5/i })).toBeInTheDocument()
		await user.click(
			screen.getByRole("button", { name: /deed of absolute sale of motor vehicle/i })
		)
		expect(screen.getByRole("button", { name: "Save as…" })).toBeDisabled()
	})

	it("groups templates by notarial act, with Affidavit under jurat and deeds under acknowledgment", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()

		await user.click(screen.getByRole("button", { name: /Filters/ }))
		const filters = screen.getByRole("dialog")
		expect(
			within(filters).getByRole("button", { name: /^acknowledgment\s*2$/i })
		).toBeInTheDocument()
		expect(within(filters).getByRole("button", { name: /^jurat\s*1$/i })).toBeInTheDocument()

		await user.click(within(filters).getByRole("button", { name: /^jurat/i }))
		await user.click(within(filters).getByRole("button", { name: "Done" }))
		expect(screen.getByRole("button", { name: /affidavit of loss/i })).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: /Filters/ }))
		const oathFilters = screen.getByRole("dialog")
		await user.click(within(oathFilters).getByRole("button", { name: /^oath and affirmation/i }))
		await user.click(within(oathFilters).getByRole("button", { name: "Done" }))
		expect(screen.getByText(/no oath and affirmation templates yet/i)).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: /Filters/ }))
		const acknowledgmentFilters = screen.getByRole("dialog")
		await user.click(
			within(acknowledgmentFilters).getByRole("button", { name: /^acknowledgment/i })
		)
		await user.click(within(acknowledgmentFilters).getByRole("button", { name: "Done" }))
		await user.click(
			screen.getByRole("button", { name: /deed of absolute sale of motor vehicle/i })
		)

		expect(screen.getAllByText("DEED OF ABSOLUTE SALE OF MOTOR VEHICLE").length).toBeGreaterThan(0)
		expect(screen.getByLabelText("Chassis/Serial No.")).toBeInTheDocument()
	})

	it("marks ENP-uploaded built-in forms as my template", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "form-affidavit-of-loss",
					templateId: "affidavit-of-loss",
					source: "enp_upload",
					title: "Affidavit of Loss",
					description: "My private version",
					fileName: "affidavit-of-loss.pdf",
					contentType: "application/pdf",
					sizeBytes: 1024,
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})

		renderHub()

		expect(screen.getByText("My template")).toBeInTheDocument()
	})

	it("shows custom forms only to ENP users", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "client" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "custom-form",
					source: "custom",
					title: "Client Intake Affidavit",
					description: "Private intake template",
					fileName: "client-intake.pdf",
					contentType: "application/pdf",
					sizeBytes: 2048,
					upload: { id: "custom-upload" },
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})

		renderHub()

		expect(screen.queryByRole("heading", { name: /custom private forms/i })).not.toBeInTheDocument()
		expect(screen.queryByText("Client Intake Affidavit")).not.toBeInTheDocument()
	})

	it("opens custom forms through the private upload access mutation", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "custom-form",
					source: "custom",
					title: "Client Intake Affidavit",
					description: "Private intake template",
					fileName: "client-intake.pdf",
					contentType: "application/pdf",
					sizeBytes: 2048,
					upload: { id: "custom-upload" },
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /open uploaded file/i }))

		expect(getUploadAccessMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "custom-upload" })
		expect(window.open).toHaveBeenCalledWith(
			"https://files.example.test/custom-template.pdf",
			"_blank",
			"noopener,noreferrer"
		)
	})

	const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

	it("lists built-in DOCX uploads and opens them in the fillable editor", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "form-affidavit-of-loss",
					templateId: "affidavit-of-loss",
					source: "enp_upload",
					title: "Affidavit of Loss",
					description: "My private version",
					fileName: "affidavit-of-loss.docx",
					contentType: DOCX_MIME,
					sizeBytes: 1024,
					upload: { id: "upload-loss", validationStatus: "pending" },
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})

		renderHub()

		expect(screen.getByRole("heading", { name: /uploaded forms/i })).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /^use template: affidavit of loss$/i }))

		expect(screen.getByTestId("custom-docx-editor")).toHaveTextContent(
			"form-affidavit-of-loss|Affidavit of Loss|pending"
		)
	})

	it("opens custom DOCX forms in the fillable editor", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "custom-docx-form",
					source: "custom",
					title: "Client Intake Affidavit",
					fileName: "client-intake.docx",
					contentType: DOCX_MIME,
					sizeBytes: 2048,
					upload: { id: "custom-docx-upload", validationStatus: "valid" },
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /fill in template/i }))

		expect(screen.getByTestId("custom-docx-editor")).toHaveTextContent(
			"custom-docx-form|Client Intake Affidavit|valid"
		)
	})

	it("does not offer fill-in for built-in uploads that are PDFs", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "form-affidavit-of-loss",
					templateId: "affidavit-of-loss",
					source: "enp_upload",
					title: "Affidavit of Loss",
					fileName: "affidavit-of-loss.pdf",
					contentType: "application/pdf",
					sizeBytes: 1024,
					upload: { id: "upload-loss", validationStatus: "invalid" },
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})

		renderHub()

		expect(screen.queryByRole("button", { name: /fill in template/i })).not.toBeInTheDocument()
	})
})
