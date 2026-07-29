import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CustomDocxTemplateEditor } from "@/features/legal-templates/components/custom-docx-template-editor"
import { LegalTemplatesHub } from "@/features/legal-templates/components/legal-templates-hub"

const useAuthProfileMeQueryMock = vi.fn()
const useLegalTemplateFormsQueryMock = vi.fn()
const getUploadAccessMutateAsyncMock = vi.fn()
const deleteUploadMutateAsyncMock = vi.fn()
const registerUploadMutateAsyncMock = vi.fn()
const createCustomFormMutateAsyncMock = vi.fn()
const validateUploadMutateAsyncMock = vi.fn()
const upsertFieldsMutateAsyncMock = vi.fn()
const upsertFormDraftMutateAsyncMock = vi.fn()
const uploadLegalTemplateFileMock = vi.fn()
const exportCustomLegalTemplateMock = vi.fn()
const useLegalTemplateFieldsQueryMock = vi.fn()
const useLegalTemplateFormDraftQueryMock = vi.fn()
const useLegalTemplateFormPreviewQueryMock = vi.fn()
const extractDocxTextMock = vi.fn()
const createPreparedDocxFileMock = vi.fn()

const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => useAuthProfileMeQueryMock(),
}))

vi.mock("@/features/legal-templates/api/legal-templates.hooks", () => ({
	exportCustomLegalTemplate: (...args: unknown[]) => exportCustomLegalTemplateMock(...args),
	uploadLegalTemplateFile: (...args: unknown[]) => uploadLegalTemplateFileMock(...args),
	useCreateCustomLegalTemplateFormMutation: () => ({
		isPending: false,
		mutateAsync: createCustomFormMutateAsyncMock,
	}),
	useLegalTemplateFieldsQuery: (...args: unknown[]) => useLegalTemplateFieldsQueryMock(...args),
	useLegalTemplateFormDraftQuery: (...args: unknown[]) =>
		useLegalTemplateFormDraftQueryMock(...args),
	useLegalTemplateFormPreviewQuery: (...args: unknown[]) =>
		useLegalTemplateFormPreviewQueryMock(...args),
	useLegalTemplateFormsQuery: () => useLegalTemplateFormsQueryMock(),
	useUpsertLegalTemplateFieldsMutation: () => ({
		isPending: false,
		mutateAsync: upsertFieldsMutateAsyncMock,
	}),
	useUpsertLegalTemplateFormDraftMutation: () => ({
		isPending: false,
		mutateAsync: upsertFormDraftMutateAsyncMock,
	}),
	useLegalTemplateUploadAccessMutation: () => ({
		isPending: false,
		mutateAsync: getUploadAccessMutateAsyncMock,
	}),
	useDeleteLegalTemplateUploadMutation: () => ({
		isPending: false,
		mutateAsync: deleteUploadMutateAsyncMock,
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

vi.mock("@/features/legal-templates/lib/docx-placeholder-editor", () => ({
	createPreparedDocxFile: (...args: unknown[]) => createPreparedDocxFileMock(...args),
	detectPlaceholderKeys: (text: string) => {
		const keys = [...text.matchAll(/{{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*}}/g)].map(match => match[1])
		return [...new Set(keys.filter((key): key is string => Boolean(key)))]
	},
	extractDocxText: (...args: unknown[]) => extractDocxTextMock(...args),
	isValidPlaceholderKey: (key: string) => /^[a-zA-Z][a-zA-Z0-9_]*$/.test(key.trim()),
	placeholderToken: (key: string) => `{{${key.trim()}}}`,
}))

describe("LegalTemplatesHub", () => {
	beforeEach(() => {
		useAuthProfileMeQueryMock.mockReset()
		useLegalTemplateFormsQueryMock.mockReset()
		getUploadAccessMutateAsyncMock.mockReset()
		deleteUploadMutateAsyncMock.mockReset()
		registerUploadMutateAsyncMock.mockReset()
		createCustomFormMutateAsyncMock.mockReset()
		validateUploadMutateAsyncMock.mockReset()
		upsertFieldsMutateAsyncMock.mockReset()
		upsertFormDraftMutateAsyncMock.mockReset()
		uploadLegalTemplateFileMock.mockReset()
		exportCustomLegalTemplateMock.mockReset()
		useLegalTemplateFieldsQueryMock.mockReset()
		useLegalTemplateFormDraftQueryMock.mockReset()
		useLegalTemplateFormPreviewQueryMock.mockReset()
		extractDocxTextMock.mockReset()
		createPreparedDocxFileMock.mockReset()
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: undefined,
			isPending: false,
			isError: false,
		})
		getUploadAccessMutateAsyncMock.mockResolvedValue({
			accessUrl: "https://files.example.test/custom-template.pdf",
		})
		useLegalTemplateFieldsQueryMock.mockReturnValue({ data: [], isLoading: false })
		useLegalTemplateFormDraftQueryMock.mockReturnValue({
			data: { formId: "form-1", draftData: {}, updatedAt: null },
			isLoading: false,
			isSuccess: true,
		})
		useLegalTemplateFormPreviewQueryMock.mockReturnValue({
			data: null,
			isLoading: false,
			isSuccess: true,
		})
		extractDocxTextMock.mockResolvedValue("Client:")
		createPreparedDocxFileMock.mockImplementation(({ sourceFile }: { sourceFile: File }) =>
			Promise.resolve(
				new File(["prepared"], sourceFile.name.replace(/\.docx$/i, "-prepared.docx"), {
					type: DOCX_CONTENT_TYPE,
				})
			)
		)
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

	function renderEditor() {
		const queryClient = new QueryClient({
			defaultOptions: {
				queries: { retry: false },
			},
		})

		return render(
			<QueryClientProvider client={queryClient}>
				<CustomDocxTemplateEditor formId="form-1" formName="Custom Agreement" />
			</QueryClientProvider>
		)
	}

	async function prepareDocx(user: ReturnType<typeof userEvent.setup>) {
		const prepDialog = await screen.findByRole("dialog", { name: /prepare docx placeholders/i })
		await user.type(within(prepDialog).getByLabelText(/placeholder key/i), "client_name")
		await user.click(within(prepDialog).getByRole("button", { name: /insert placeholder/i }))
		await user.click(within(prepDialog).getByRole("button", { name: /use prepared docx/i }))
		await waitFor(() =>
			expect(
				screen.queryByRole("dialog", { name: /prepare docx placeholders/i })
			).not.toBeInTheDocument()
		)
	}

	it("posts custom renders through the API base without duplicating the api path", async () => {
		const { exportCustomLegalTemplate } = await vi.importActual<
			typeof import("@/features/legal-templates/api/legal-templates.hooks")
		>("@/features/legal-templates/api/legal-templates.hooks")
		const fetchMock = vi.fn().mockResolvedValue({
			ok: true,
			blob: vi.fn().mockResolvedValue(new Blob(["document"])),
			headers: new Headers(),
		})
		vi.stubGlobal("fetch", fetchMock)
		vi.stubGlobal("URL", {
			createObjectURL: vi.fn().mockReturnValue("blob:legal-template"),
			revokeObjectURL: vi.fn(),
		})
		vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})

		try {
			await exportCustomLegalTemplate({
				formId: "form-123",
				format: "pdf",
				values: { client_name: "Ada" },
			})

			expect(fetchMock).toHaveBeenCalledWith(
				"http://localhost:3001/api/v1/legal-templates/forms/form-123/render",
				expect.objectContaining({
					method: "POST",
					credentials: "include",
					body: JSON.stringify({ format: "pdf", values: { client_name: "Ada" } }),
				})
			)
		} finally {
			vi.restoreAllMocks()
			vi.unstubAllGlobals()
		}
	})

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
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))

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
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))

		expect(screen.queryByRole("button", { name: /replace template/i })).not.toBeInTheDocument()
	})

	it("uploads the prepared DOCX for a validated built-in replacement", async () => {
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
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))
		await user.click(screen.getByRole("button", { name: /replace template/i }))
		const dialog = screen.getByRole("dialog")
		await user.upload(within(dialog).getByLabelText(/docx template/i), templateFile)
		await prepareDocx(user)
		await user.click(
			within(screen.getByRole("dialog", { name: /replace template/i })).getByRole("button", {
				name: /^replace template$/i,
			})
		)

		expect(await screen.findByText("Configure Form Fields")).toBeInTheDocument()
		expect(uploadLegalTemplateFileMock).toHaveBeenCalledWith(
			expect.objectContaining({ name: "affidavit-of-loss-prepared.docx" })
		)
		expect(registerUploadMutateAsyncMock).toHaveBeenCalledWith({
			templateId: "affidavit-of-loss",
			title: "Affidavit of Loss",
			fileObjectId: "replacement-file-object",
			fileName: "affidavit-of-loss-prepared.docx",
			contentType: DOCX_CONTENT_TYPE,
			sizeBytes: templateFile.size,
			activateAfterValidation: true,
		})
		expect(validateUploadMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "replacement-upload" })
		expect(screen.getByText("{{client_name}}")).toBeInTheDocument()
	})

	it("does not upload a replacement DOCX before it is prepared", async () => {
		const user = userEvent.setup()
		const templateFile = new File(["template"], "affidavit-of-loss.docx", {
			type: DOCX_CONTENT_TYPE,
		})
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))
		await user.click(screen.getByRole("button", { name: /replace template/i }))
		const dialog = screen.getByRole("dialog", { name: /replace template/i })
		await user.upload(within(dialog).getByLabelText(/docx template/i), templateFile)
		const prepDialog = await screen.findByRole("dialog", { name: /prepare docx placeholders/i })
		await user.click(within(prepDialog).getByRole("button", { name: /cancel/i }))
		const form = within(screen.getByRole("dialog", { name: /replace template/i })).getByRole(
			"form",
			{ name: /replace template upload/i }
		)
		fireEvent.submit(form)

		expect(uploadLegalTemplateFileMock).not.toHaveBeenCalled()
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
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))
		await user.click(screen.getByRole("button", { name: /replace template/i }))
		const dialog = screen.getByRole("dialog")
		await user.upload(within(dialog).getByLabelText(/docx template/i), templateFile)
		await user.click(within(dialog).getByRole("button", { name: /^replace template$/i }))

		expect(
			await within(dialog).findByText(
				/fillable replacement templates require a DOCX template file/i
			)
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
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))
		await user.click(screen.getByRole("button", { name: /replace template/i }))
		const dialog = screen.getByRole("dialog")
		await user.upload(within(dialog).getByLabelText(/docx template/i), templateFile)
		await prepareDocx(user)
		const replacementDialog = screen.getByRole("dialog", { name: /replace template/i })
		await user.click(within(replacementDialog).getByRole("button", { name: /^replace template$/i }))

		expect(
			await within(replacementDialog).findByText(/No fillable placeholders found/i)
		).toBeInTheDocument()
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

	it("prepares a DOCX before uploading a compact built-in template override", async () => {
		const user = userEvent.setup()
		const templateFile = new File(["template"], "affidavit-of-loss.docx", {
			type: DOCX_CONTENT_TYPE,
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
		expect(
			await screen.findByRole("dialog", { name: /prepare docx placeholders/i })
		).toBeInTheDocument()
		await prepareDocx(user)
		await user.click(screen.getByRole("button", { name: /^upload template$/i }))

		await waitFor(() =>
			expect(uploadLegalTemplateFileMock).toHaveBeenCalledWith(
				expect.objectContaining({ name: "affidavit-of-loss-prepared.docx" })
			)
		)
		expect(registerUploadMutateAsyncMock).toHaveBeenCalledWith(
			expect.objectContaining({
				fileName: "affidavit-of-loss-prepared.docx",
				contentType: DOCX_CONTENT_TYPE,
			})
		)
	})

	it("uploads the prepared DOCX after a custom form upload validates", async () => {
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
		await prepareDocx(user)
		await user.click(screen.getByRole("button", { name: /create and configure/i }))

		expect(await screen.findByText("Configure Form Fields")).toBeInTheDocument()
		expect(uploadLegalTemplateFileMock).toHaveBeenCalledWith(
			expect.objectContaining({ name: "client-intake-prepared.docx" })
		)
		expect(screen.getByText("{{client_name}}")).toBeInTheDocument()
		expect(screen.getByText("{{marital_status}}")).toBeInTheDocument()
		expect(validateUploadMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "custom-upload" })
	})

	it("does not upload a custom form DOCX before it is prepared", async () => {
		const user = userEvent.setup()
		const templateFile = new File(["template"], "client-intake.docx", { type: DOCX_CONTENT_TYPE })
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /create new legal form/i }))
		await user.type(screen.getByLabelText(/form name/i), "Client Intake Affidavit")
		const dialog = screen.getByRole("dialog", { name: /create new legal form/i })
		await user.upload(within(dialog).getByLabelText(/docx template/i), templateFile)
		const prepDialog = await screen.findByRole("dialog", { name: /prepare docx placeholders/i })
		await user.click(within(prepDialog).getByRole("button", { name: /cancel/i }))
		const form = within(screen.getByRole("dialog", { name: /create new legal form/i })).getByRole(
			"form",
			{ name: /create legal form upload/i }
		)
		fireEvent.submit(form)

		expect(uploadLegalTemplateFileMock).not.toHaveBeenCalled()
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
		await prepareDocx(user)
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
		await prepareDocx(user)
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

		expect(screen.getByRole("button", { name: /^open affidavit of loss$/i })).toBeInTheDocument()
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
					title: "Custom Affidavit",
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

	it("opens non-fillable built-in overrides through private upload access", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "enp-pdf-override",
					templateId: "affidavit-of-loss",
					source: "enp_upload",
					title: "ENP Affidavit of Loss",
					fileName: "affidavit-of-loss.pdf",
					contentType: "application/pdf",
					sizeBytes: 2048,
					upload: {
						id: "enp-pdf-upload",
						templateFormat: "pdf",
						validationStatus: "pending",
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))

		await waitFor(() =>
			expect(getUploadAccessMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "enp-pdf-upload" })
		)
		expect(window.open).toHaveBeenCalledWith(
			"https://files.example.test/custom-template.pdf",
			"_blank",
			"noopener,noreferrer"
		)
		expect(screen.queryByRole("button", { name: /save draft/i })).not.toBeInTheDocument()
	})

	it("opens DOCX built-in overrides in the editor instead of downloading stale validation uploads", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "enp-docx-override",
					templateId: "affidavit-of-loss",
					source: "enp_upload",
					title: "ENP Affidavit of Loss",
					fileName: "affidavit-of-loss.docx",
					contentType: DOCX_CONTENT_TYPE,
					sizeBytes: 2048,
					upload: {
						id: "enp-docx-upload",
						templateFormat: "unknown",
						validationStatus: "pending",
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})
		useLegalTemplateFieldsQueryMock.mockReturnValue({
			data: [
				{
					id: "field-1",
					key: "client_name",
					label: "Client name",
					type: "text",
					required: true,
					options: [],
					helpText: null,
				},
			],
			isLoading: false,
			isSuccess: true,
		})
		useLegalTemplateFormDraftQueryMock.mockReturnValue({
			data: { formId: "enp-docx-override", draftData: {}, updatedAt: null },
			isLoading: false,
			isSuccess: true,
		})
		validateUploadMutateAsyncMock.mockResolvedValue({
			validationStatus: "valid",
			detectedPlaceholderKeys: ["client_name"],
			errors: [],
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))

		await waitFor(() =>
			expect(validateUploadMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "enp-docx-upload" })
		)
		expect(screen.getByRole("heading", { name: "ENP Affidavit of Loss" })).toBeInTheDocument()
		expect(screen.getByText("Document Preview")).toBeInTheDocument()
		expect(screen.getByLabelText(/client name/i)).toBeInTheDocument()
		expect(getUploadAccessMutateAsyncMock).not.toHaveBeenCalled()
		expect(window.open).not.toHaveBeenCalled()
	})

	it("opens a stale DOCX override as an uploaded file when validation finds no placeholders", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "enp-docx-override",
					templateId: "affidavit-of-loss",
					source: "enp_upload",
					title: "ENP Affidavit of Loss",
					fileName: "affidavit-of-loss.docx",
					contentType: DOCX_CONTENT_TYPE,
					sizeBytes: 2048,
					upload: {
						id: "enp-docx-upload",
						templateFormat: "unknown",
						validationStatus: "pending",
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})
		validateUploadMutateAsyncMock.mockResolvedValue({
			validationStatus: "invalid",
			detectedPlaceholderKeys: [],
			errors: ["No placeholders were found in the DOCX template"],
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))

		await waitFor(() =>
			expect(validateUploadMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "enp-docx-upload" })
		)
		expect(screen.queryByRole("heading", { name: "ENP Affidavit of Loss" })).not.toBeInTheDocument()
		expect(screen.queryByText(/document preview/i)).not.toBeInTheDocument()
		expect(getUploadAccessMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "enp-docx-upload" })
		expect(window.open).toHaveBeenCalledWith(
			"https://files.example.test/custom-template.pdf",
			"_blank",
			"noopener,noreferrer"
		)
	})

	it("restores default built-in templates by deleting the active ENP override", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "enp-pdf-override",
					templateId: "affidavit-of-loss",
					source: "enp_upload",
					title: "ENP Affidavit of Loss",
					fileName: "affidavit-of-loss.pdf",
					contentType: "application/pdf",
					sizeBytes: 2048,
					upload: {
						id: "enp-pdf-upload",
						templateFormat: "pdf",
						validationStatus: "pending",
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})
		deleteUploadMutateAsyncMock.mockResolvedValue({})

		renderHub()
		await user.click(screen.getByRole("button", { name: /^restore default affidavit of loss$/i }))

		expect(deleteUploadMutateAsyncMock).not.toHaveBeenCalled()
		const dialog = screen.getByRole("alertdialog")
		expect(within(dialog).getByText(/restore default template/i)).toBeInTheDocument()
		await user.click(within(dialog).getByRole("button", { name: /^restore default$/i }))

		expect(deleteUploadMutateAsyncMock).toHaveBeenCalledWith({ formId: "enp-pdf-override" })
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

	it("opens non-DOCX custom uploads through private upload access", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "custom-pdf-form",
					source: "custom",
					title: "Client Intake PDF",
					description: "Private intake template",
					fileName: "client-intake.pdf",
					contentType: "application/pdf",
					sizeBytes: 2048,
					upload: {
						id: "custom-pdf-upload",
						templateFormat: "pdf",
						validationStatus: "pending",
						detectedPlaceholderKeys: [],
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /open uploaded file/i }))

		expect(getUploadAccessMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "custom-pdf-upload" })
		expect(window.open).toHaveBeenCalledWith(
			"https://files.example.test/custom-template.pdf",
			"_blank",
			"noopener,noreferrer"
		)
	})

	it("renders configured custom DOCX fields when opening a valid custom form", async () => {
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
					title: "Custom Agreement",
					description: "Private intake template",
					fileName: "custom-agreement.docx",
					contentType: DOCX_CONTENT_TYPE,
					sizeBytes: 2048,
					upload: {
						id: "custom-upload",
						templateFormat: "docx",
						validationStatus: "valid",
						detectedPlaceholderKeys: ["client_name"],
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})
		useLegalTemplateFieldsQueryMock.mockReturnValue({
			data: [
				{
					id: "field-1",
					key: "client_name",
					label: "Client name",
					type: "text",
					required: true,
					options: [],
					helpText: null,
				},
			],
			isLoading: false,
			isSuccess: true,
		})
		useLegalTemplateFormDraftQueryMock.mockReturnValue({
			data: { formId: "custom-form", draftData: {}, updatedAt: null },
			isLoading: false,
			isSuccess: true,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /open custom agreement/i }))

		expect(screen.getByLabelText(/client name/i)).toBeInTheDocument()
	})

	it("opens DOCX custom forms in the preview editor even when validation metadata is pending", async () => {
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
					title: "Custom Agreement",
					description: "Private intake template",
					fileName: "custom-agreement.docx",
					contentType: DOCX_CONTENT_TYPE,
					sizeBytes: 2048,
					upload: {
						id: "custom-upload",
						templateFormat: "unknown",
						validationStatus: "pending",
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})
		useLegalTemplateFieldsQueryMock.mockReturnValue({
			data: [
				{
					id: "field-1",
					key: "client_name",
					label: "Client name",
					type: "text",
					required: true,
					options: [],
					helpText: null,
				},
			],
			isLoading: false,
			isSuccess: true,
		})
		useLegalTemplateFormDraftQueryMock.mockReturnValue({
			data: { formId: "custom-form", draftData: {}, updatedAt: null },
			isLoading: false,
			isSuccess: true,
		})
		validateUploadMutateAsyncMock.mockResolvedValue({
			validationStatus: "valid",
			detectedPlaceholderKeys: ["client_name"],
			errors: [],
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /open custom agreement/i }))

		await waitFor(() =>
			expect(validateUploadMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "custom-upload" })
		)
		expect(screen.getByRole("heading", { name: "Custom Agreement" })).toBeInTheDocument()
		expect(screen.getByText("Document Preview")).toBeInTheDocument()
		expect(screen.getByText("{{client_name}}")).toBeInTheDocument()
		expect(getUploadAccessMutateAsyncMock).not.toHaveBeenCalled()
		expect(window.open).not.toHaveBeenCalled()
	})

	it("renders the uploaded DOCX body in the custom form live preview", async () => {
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
					title: "Custom Affidavit",
					description: "Private intake template",
					fileName: "affidavit.docx",
					contentType: DOCX_CONTENT_TYPE,
					sizeBytes: 2048,
					upload: {
						id: "custom-upload",
						templateFormat: "docx",
						validationStatus: "valid",
						detectedPlaceholderKeys: ["client_name"],
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})
		useLegalTemplateFieldsQueryMock.mockReturnValue({
			data: [
				{
					id: "field-1",
					key: "client_name",
					label: "Client name",
					type: "text",
					required: true,
					options: [],
					helpText: null,
				},
			],
			isLoading: false,
			isSuccess: true,
		})
		useLegalTemplateFormDraftQueryMock.mockReturnValue({
			data: { formId: "custom-form", draftData: {}, updatedAt: null },
			isLoading: false,
			isSuccess: true,
		})
		useLegalTemplateFormPreviewQueryMock.mockReturnValue({
			data: {
				formId: "custom-form",
				templateText: "AFFIDAVIT OF DISCREPANCY\nI, {{client_name}}, after sworn.",
			},
			isLoading: false,
			isSuccess: true,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /open custom affidavit/i }))

		expect(screen.getByText("AFFIDAVIT OF DISCREPANCY")).toBeInTheDocument()
		expect(screen.getByText(/I, {{client_name}}, after sworn\./)).toBeInTheDocument()
		expect(screen.getByText("Document Preview")).toBeInTheDocument()
		expect(screen.getByText("Live")).toBeInTheDocument()
		expect(document.querySelector("#legal-template-print-area")).toBeInTheDocument()

		await user.type(screen.getByLabelText(/client name/i), "Juan Dela Cruz")

		expect(screen.getByText(/I, Juan Dela Cruz, after sworn\./)).toBeInTheDocument()
	})

	it("opens a custom DOCX upload as a file when validation finds no placeholders", async () => {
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
					title: "Custom Agreement",
					description: "Private intake template",
					fileName: "custom-agreement.docx",
					contentType: DOCX_CONTENT_TYPE,
					sizeBytes: 2048,
					upload: {
						id: "custom-upload",
						templateFormat: "unknown",
						validationStatus: "pending",
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})
		validateUploadMutateAsyncMock.mockResolvedValue({
			validationStatus: "invalid",
			detectedPlaceholderKeys: [],
			errors: ["No placeholders were found in the DOCX template"],
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /open custom agreement/i }))

		await waitFor(() =>
			expect(validateUploadMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "custom-upload" })
		)
		expect(screen.queryByRole("heading", { name: "Custom Agreement" })).not.toBeInTheDocument()
		expect(getUploadAccessMutateAsyncMock).toHaveBeenCalledWith({ uploadId: "custom-upload" })
		expect(window.open).toHaveBeenCalledWith(
			"https://files.example.test/custom-template.pdf",
			"_blank",
			"noopener,noreferrer"
		)
	})

	it("routes valid DOCX ENP overrides to the configured editor", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})
		useLegalTemplateFormsQueryMock.mockReturnValue({
			data: [
				{
					id: "enp-docx-override",
					templateId: "affidavit-of-loss",
					source: "enp_upload",
					title: "ENP Affidavit of Loss",
					fileName: "affidavit-of-loss.docx",
					contentType: DOCX_CONTENT_TYPE,
					sizeBytes: 2048,
					upload: {
						id: "enp-docx-upload",
						templateFormat: "docx",
						validationStatus: "valid",
						detectedPlaceholderKeys: ["client_name"],
					},
					updatedAt: "2026-07-28T01:00:00.000Z",
				},
			],
			isPending: false,
			isError: false,
		})
		useLegalTemplateFieldsQueryMock.mockReturnValue({
			data: [
				{
					id: "field-1",
					key: "client_name",
					label: "Replacement client name",
					type: "text",
					required: true,
					options: [],
					helpText: null,
				},
			],
			isLoading: false,
			isSuccess: true,
		})
		useLegalTemplateFormDraftQueryMock.mockReturnValue({
			data: { formId: "enp-docx-override", draftData: {}, updatedAt: null },
			isLoading: false,
			isSuccess: true,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /^open affidavit of loss$/i }))

		expect(screen.getByRole("heading", { name: "ENP Affidavit of Loss" })).toBeInTheDocument()
		expect(screen.getByLabelText(/replacement client name/i)).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /replace template/i })).not.toBeInTheDocument()
	})

	it("renders every configured field control with hydrated draft values", async () => {
		useLegalTemplateFieldsQueryMock.mockReturnValue({
			data: [
				{
					id: "text",
					key: "client_name",
					label: "Client name",
					type: "text",
					required: false,
					options: [],
					helpText: null,
				},
				{
					id: "textarea",
					key: "notes",
					label: "Notes",
					type: "textarea",
					required: false,
					options: [],
					helpText: null,
				},
				{
					id: "date",
					key: "signed_on",
					label: "Signed on",
					type: "date",
					required: false,
					options: [],
					helpText: null,
				},
				{
					id: "number",
					key: "amount",
					label: "Amount",
					type: "number",
					required: false,
					options: [],
					helpText: null,
				},
				{
					id: "checkbox",
					key: "confirmed",
					label: "Confirmed",
					type: "checkbox",
					required: false,
					options: [],
					helpText: null,
				},
				{
					id: "select",
					key: "status",
					label: "Status",
					type: "select",
					required: false,
					options: ["Single", "Married"],
					helpText: null,
				},
			],
			isLoading: false,
			isSuccess: true,
		})
		useLegalTemplateFormDraftQueryMock.mockReturnValue({
			data: {
				formId: "form-1",
				draftData: {
					client_name: "Ada",
					notes: "Draft notes",
					signed_on: "2026-07-28",
					amount: 42,
					confirmed: true,
					status: "Married",
				},
				updatedAt: null,
			},
			isLoading: false,
			isSuccess: true,
		})

		renderEditor()

		expect(await screen.findByDisplayValue("Ada")).toHaveAttribute("type", "text")
		expect(screen.getByDisplayValue("Draft notes")).toBeInstanceOf(HTMLTextAreaElement)
		expect(screen.getByDisplayValue("2026-07-28")).toHaveAttribute("type", "date")
		expect(screen.getByDisplayValue("42")).toHaveAttribute("type", "number")
		expect(screen.getByRole("checkbox", { name: /confirmed/i })).toBeChecked()
		expect(screen.getByRole("combobox", { name: /status/i })).toHaveTextContent("Married")
		expect(screen.getByText("Document Preview")).toBeInTheDocument()
		expect(screen.getAllByText("Draft notes")).toHaveLength(2)
	})

	it("waits for fields and draft hydration before enabling save or export", async () => {
		useLegalTemplateFieldsQueryMock.mockReturnValue({ data: [], isLoading: true, isSuccess: false })
		useLegalTemplateFormDraftQueryMock.mockReturnValue({
			data: undefined,
			isLoading: true,
			isSuccess: false,
		})

		const { rerender } = renderEditor()
		expect(screen.getByRole("button", { name: /save draft/i })).toBeDisabled()
		expect(screen.getByRole("button", { name: /^export$/i })).toBeDisabled()

		useLegalTemplateFieldsQueryMock.mockReturnValue({
			data: [
				{
					id: "text",
					key: "client_name",
					label: "Client name",
					type: "text",
					required: false,
					options: [],
					helpText: null,
				},
			],
			isLoading: false,
			isSuccess: true,
		})
		useLegalTemplateFormDraftQueryMock.mockReturnValue({
			data: { formId: "form-1", draftData: { client_name: "Ada" }, updatedAt: null },
			isLoading: false,
			isSuccess: true,
		})
		rerender(
			<QueryClientProvider client={new QueryClient()}>
				<CustomDocxTemplateEditor formId="form-1" formName="Custom Agreement" />
			</QueryClientProvider>
		)

		expect(await screen.findByDisplayValue("Ada")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /save draft/i })).toBeEnabled()
		expect(screen.getByRole("button", { name: /^export$/i })).toBeEnabled()
	})

	it("saves hydrated values and prevents stale values when the next form draft fails", async () => {
		const user = userEvent.setup()
		useLegalTemplateFieldsQueryMock.mockImplementation(formId => ({
			data: [
				{
					id: "text",
					key: "client_name",
					label: "Client name",
					type: "text",
					required: false,
					options: [],
					helpText: null,
				},
			],
			isLoading: false,
			isSuccess: true,
		}))
		useLegalTemplateFormDraftQueryMock.mockImplementation(formId =>
			formId === "form-1"
				? {
						data: { formId, draftData: { client_name: "Ada" }, updatedAt: null },
						isLoading: false,
						isSuccess: true,
					}
				: { data: undefined, isLoading: false, isSuccess: false, isError: true }
		)

		const { rerender } = renderEditor()
		expect(await screen.findByDisplayValue("Ada")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /save draft/i }))
		expect(upsertFormDraftMutateAsyncMock).toHaveBeenCalledWith({
			formId: "form-1",
			draftData: { client_name: "Ada" },
		})

		rerender(
			<QueryClientProvider client={new QueryClient()}>
				<CustomDocxTemplateEditor formId="form-2" formName="Second Agreement" />
			</QueryClientProvider>
		)

		await waitFor(() => expect(screen.getByRole("button", { name: /save draft/i })).toBeDisabled())
		expect(screen.getByRole("button", { name: /^export$/i })).toBeDisabled()
	})

	it("validates required fields and forwards the selected export format", async () => {
		const user = userEvent.setup()
		useLegalTemplateFieldsQueryMock.mockReturnValue({
			data: [
				{
					id: "text",
					key: "client_name",
					label: "Client name",
					type: "text",
					required: true,
					options: [],
					helpText: null,
				},
				{
					id: "checkbox",
					key: "confirmed",
					label: "Confirmed",
					type: "checkbox",
					required: true,
					options: [],
					helpText: null,
				},
			],
			isLoading: false,
			isSuccess: true,
		})
		exportCustomLegalTemplateMock.mockResolvedValue(undefined)

		renderEditor()
		await user.click(screen.getByRole("button", { name: /^export$/i }))

		expect(screen.getByRole("radio", { name: /docx/i })).toBeInTheDocument()
		expect(screen.getByRole("radio", { name: /pdf/i })).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /^export$/i }))
		expect(exportCustomLegalTemplateMock).not.toHaveBeenCalled()
		await user.click(screen.getByRole("button", { name: /cancel/i }))

		await user.type(screen.getByLabelText(/client name/i), "Ada")
		await user.click(screen.getByRole("checkbox", { name: /confirmed/i }))
		await user.click(screen.getByRole("button", { name: /^export$/i }))
		await user.click(screen.getByRole("radio", { name: /pdf/i }))
		await user.click(screen.getByRole("button", { name: /^export$/i }))

		await waitFor(() =>
			expect(exportCustomLegalTemplateMock).toHaveBeenCalledWith({
				formId: "form-1",
				format: "pdf",
				values: { client_name: "Ada", confirmed: true },
			})
		)
	})

	it("keeps the export dialog open while export is in flight", async () => {
		const user = userEvent.setup()
		let resolveExport: (() => void) | undefined
		useLegalTemplateFieldsQueryMock.mockReturnValue({ data: [], isLoading: false, isSuccess: true })
		exportCustomLegalTemplateMock.mockReturnValue(
			new Promise<void>(resolve => {
				resolveExport = resolve
			})
		)

		renderEditor()
		await user.click(screen.getByRole("button", { name: /^export$/i }))
		await user.click(screen.getByRole("button", { name: /^export$/i }))
		await screen.findByRole("button", { name: /exporting/i })
		await user.keyboard("{Escape}")

		expect(screen.getByRole("dialog")).toBeInTheDocument()
		resolveExport?.()
		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
	})
})
