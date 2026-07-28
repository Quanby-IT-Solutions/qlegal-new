import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LegalTemplatesHub } from "@/features/legal-templates/components/legal-templates-hub"

const useAuthProfileMeQueryMock = vi.fn()
const useLegalTemplateFormsQueryMock = vi.fn()
const getUploadAccessMutateAsyncMock = vi.fn()
const registerUploadMutateAsyncMock = vi.fn()
const createCustomFormMutateAsyncMock = vi.fn()
const validateUploadMutateAsyncMock = vi.fn()
const upsertFieldsMutateAsyncMock = vi.fn()
const uploadLegalTemplateFileMock = vi.fn()

const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => useAuthProfileMeQueryMock(),
}))

vi.mock("@/features/legal-templates/api/legal-templates.hooks", () => ({
	exportCustomLegalTemplate: vi.fn(),
	uploadLegalTemplateFile: (...args: unknown[]) => uploadLegalTemplateFileMock(...args),
	useCreateCustomLegalTemplateFormMutation: () => ({
		isPending: false,
		mutateAsync: createCustomFormMutateAsyncMock,
	}),
	useLegalTemplateFieldsQuery: vi.fn(),
	useLegalTemplateFormDraftQuery: vi.fn(),
	useLegalTemplateFormsQuery: () => useLegalTemplateFormsQueryMock(),
	useUpsertLegalTemplateFieldsMutation: () => ({
		isPending: false,
		mutateAsync: upsertFieldsMutateAsyncMock,
	}),
	useUpsertLegalTemplateFormDraftMutation: vi.fn(),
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
}))

describe("LegalTemplatesHub", () => {
	beforeEach(() => {
		useAuthProfileMeQueryMock.mockReset()
		useLegalTemplateFormsQueryMock.mockReset()
		getUploadAccessMutateAsyncMock.mockReset()
		registerUploadMutateAsyncMock.mockReset()
		createCustomFormMutateAsyncMock.mockReset()
		validateUploadMutateAsyncMock.mockReset()
		upsertFieldsMutateAsyncMock.mockReset()
		uploadLegalTemplateFileMock.mockReset()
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

	it("shows create new legal form as a top-right action", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()

		expect(screen.getByRole("button", { name: /create new legal form/i })).toBeInTheDocument()
	})

	it("does not render the ENP template manager as a large panel above template cards", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()

		expect(screen.queryByText(/template overrides/i)).not.toBeInTheDocument()
	})

	it("shows replace template beside save and export actions for ENP built-in editors", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()
		await user.click(screen.getByText(/affidavit of loss/i))

		expect(screen.getByRole("button", { name: /save draft/i })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /replace template/i })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /export/i })).toBeInTheDocument()
	})

	it("hides replace template for non-ENP built-in editors", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "client" },
			isPending: false,
		})

		renderHub()
		await user.click(screen.getByText(/affidavit of loss/i))

		expect(screen.queryByRole("button", { name: /replace template/i })).not.toBeInTheDocument()
	})

	it("registers and configures a validated DOCX built-in replacement", async () => {
		const user = userEvent.setup()
		const templateFile = new File(["template"], "affidavit-of-loss.docx", {
			type: DOCX_CONTENT_TYPE,
		})
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		uploadLegalTemplateFileMock.mockResolvedValue({ fileObjectId: "replacement-file-object" })
		registerUploadMutateAsyncMock.mockResolvedValue({
			id: "replacement-form",
			upload: { id: "replacement-upload" },
		})
		validateUploadMutateAsyncMock.mockResolvedValue({
			validationStatus: "valid",
			detectedPlaceholderKeys: ["client_name"],
		})

		renderHub()
		await user.click(screen.getByText(/affidavit of loss/i))
		await user.click(screen.getByRole("button", { name: /replace template/i }))
		const dialog = screen.getByRole("dialog")
		await user.upload(within(dialog).getByLabelText(/docx template/i), templateFile)
		await user.click(within(dialog).getByRole("button", { name: /^replace template$/i }))

		expect(await screen.findByText("Configure Form Fields")).toBeInTheDocument()
		expect(registerUploadMutateAsyncMock).toHaveBeenCalledWith({
			templateId: "affidavit-of-loss",
			title: "Affidavit of Loss",
			fileObjectId: "replacement-file-object",
			fileName: "affidavit-of-loss.docx",
			contentType: DOCX_CONTENT_TYPE,
			sizeBytes: templateFile.size,
			activateAfterValidation: true,
		})
		expect(validateUploadMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "replacement-upload" })
		expect(screen.getByText("{{client_name}}")).toBeInTheDocument()
	})

	it("rejects a DOCX-named replacement with an explicit non-DOCX MIME type", async () => {
		const user = userEvent.setup({ applyAccept: false })
		const templateFile = new File(["template"], "affidavit-of-loss.docx", {
			type: "application/pdf",
		})
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()
		await user.click(screen.getByText(/affidavit of loss/i))
		await user.click(screen.getByRole("button", { name: /replace template/i }))
		const dialog = screen.getByRole("dialog")
		await user.upload(within(dialog).getByLabelText(/docx template/i), templateFile)
		await user.click(within(dialog).getByRole("button", { name: /^replace template$/i }))

		expect(
			await within(dialog).findByText(/fillable replacement templates require a DOCX template file/i)
		).toBeInTheDocument()
		expect(uploadLegalTemplateFileMock).not.toHaveBeenCalled()
		expect(registerUploadMutateAsyncMock).not.toHaveBeenCalled()
	})

	it("keeps the replacement dialog open when validation rejects a DOCX", async () => {
		const user = userEvent.setup()
		const templateFile = new File(["template"], "affidavit-of-loss.docx", {
			type: DOCX_CONTENT_TYPE,
		})
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		uploadLegalTemplateFileMock.mockResolvedValue({ fileObjectId: "replacement-file-object" })
		registerUploadMutateAsyncMock.mockResolvedValue({
			id: "replacement-form",
			upload: { id: "replacement-upload" },
		})
		validateUploadMutateAsyncMock.mockResolvedValue({
			validationStatus: "invalid",
			detectedPlaceholderKeys: [],
		})

		renderHub()
		await user.click(screen.getByText(/affidavit of loss/i))
		await user.click(screen.getByRole("button", { name: /replace template/i }))
		const dialog = screen.getByRole("dialog")
		await user.upload(within(dialog).getByLabelText(/docx template/i), templateFile)
		await user.click(within(dialog).getByRole("button", { name: /^replace template$/i }))

		expect(await within(dialog).findByText(/No fillable placeholders found/i)).toBeInTheDocument()
		expect(screen.queryByText("Configure Form Fields")).not.toBeInTheDocument()
	})

	it("uploads a private built-in template override from a compact dialog", async () => {
		const user = userEvent.setup()
		const templateFile = new File(["template"], "affidavit-of-loss.pdf", {
			type: "application/pdf",
		})
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		uploadLegalTemplateFileMock.mockResolvedValue({ fileObjectId: "override-file-object" })
		registerUploadMutateAsyncMock.mockResolvedValue({ id: "override-form" })

		renderHub()
		await user.click(screen.getByRole("button", { name: /upload template override/i }))
		await user.upload(screen.getByLabelText(/template file/i), templateFile)
		await user.click(screen.getByRole("button", { name: /^upload template$/i }))

		await waitFor(() =>
			expect(registerUploadMutateAsyncMock).toHaveBeenCalledWith(
				expect.objectContaining({
					templateId: "affidavit-of-loss",
					title: "Affidavit of Loss",
					fileObjectId: "override-file-object",
					fileName: "affidavit-of-loss.pdf",
					contentType: "application/pdf",
					sizeBytes: templateFile.size,
				})
			)
		)
	})

	it("opens field configuration with detected fields after a DOCX custom form upload validates", async () => {
		const user = userEvent.setup()
		const templateFile = new File(["template"], "client-intake.docx", {
			type: DOCX_CONTENT_TYPE,
		})
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		uploadLegalTemplateFileMock.mockResolvedValue({ fileObjectId: "custom-file-object" })
		createCustomFormMutateAsyncMock.mockResolvedValue({
			id: "custom-form",
			upload: { id: "custom-upload" },
		})
		validateUploadMutateAsyncMock.mockResolvedValue({
			validationStatus: "valid",
			detectedPlaceholderKeys: ["client_name", "marital_status"],
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /create new legal form/i }))
		await user.type(screen.getByLabelText(/form name/i), "Client Intake Affidavit")
		await user.upload(screen.getByLabelText(/docx template/i), templateFile)
		await user.click(screen.getByRole("button", { name: /create and configure/i }))

		expect(await screen.findByText("Configure Form Fields")).toBeInTheDocument()
		expect(screen.getByText("{{client_name}}")).toBeInTheDocument()
		expect(screen.getByText("{{marital_status}}")).toBeInTheDocument()
		expect(validateUploadMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "custom-upload" })
	})

	it("keeps the create dialog open when DOCX validation rejects the uploaded template", async () => {
		const user = userEvent.setup()
		const templateFile = new File(["template"], "client-intake.docx", {
			type: DOCX_CONTENT_TYPE,
		})
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		uploadLegalTemplateFileMock.mockResolvedValue({ fileObjectId: "custom-file-object" })
		createCustomFormMutateAsyncMock.mockResolvedValue({
			id: "custom-form",
			upload: { id: "custom-upload" },
		})
		validateUploadMutateAsyncMock.mockResolvedValue({
			validationStatus: "invalid",
			detectedPlaceholderKeys: [],
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /create new legal form/i }))
		await user.type(screen.getByLabelText(/form name/i), "Client Intake Affidavit")
		await user.upload(screen.getByLabelText(/docx template/i), templateFile)
		await user.click(screen.getByRole("button", { name: /create and configure/i }))

		expect(await screen.findByRole("alert")).toHaveTextContent(/No fillable placeholders found/i)
		expect(screen.queryByText("Configure Form Fields")).not.toBeInTheDocument()
	})

	it("disables saving a select field without options", async () => {
		const user = userEvent.setup()
		const templateFile = new File(["template"], "client-intake.docx", {
			type: DOCX_CONTENT_TYPE,
		})
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		uploadLegalTemplateFileMock.mockResolvedValue({ fileObjectId: "custom-file-object" })
		createCustomFormMutateAsyncMock.mockResolvedValue({
			id: "custom-form",
			upload: { id: "custom-upload" },
		})
		validateUploadMutateAsyncMock.mockResolvedValue({
			validationStatus: "valid",
			detectedPlaceholderKeys: ["marital_status"],
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /create new legal form/i }))
		await user.type(screen.getByLabelText(/form name/i), "Client Intake Affidavit")
		await user.upload(screen.getByLabelText(/docx template/i), templateFile)
		await user.click(screen.getByRole("button", { name: /create and configure/i }))
		await screen.findByText("Configure Form Fields")
		await user.click(screen.getByLabelText(/type/i))
		await user.click(screen.getByText("Select"))

		expect(screen.getByRole("button", { name: /save fields/i })).toBeDisabled()
		expect(screen.getByText(/enter at least one option/i)).toBeInTheDocument()
	})

	it("renders built-in legal templates with default badges while forms are unavailable", () => {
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

		expect(screen.getByRole("button", { name: /affidavit of loss/i })).toBeInTheDocument()
		expect(screen.getAllByText("Default").length).toBeGreaterThan(0)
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
})
