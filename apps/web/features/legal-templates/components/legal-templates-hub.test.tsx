import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LegalTemplatesHub } from "@/features/legal-templates/components/legal-templates-hub"

const useAuthProfileMeQueryMock = vi.fn()
const useLegalTemplateFormsQueryMock = vi.fn()
const getUploadAccessMutateAsyncMock = vi.fn()
const registerUploadMutateAsyncMock = vi.fn()
const createCustomFormMutateAsyncMock = vi.fn()
const validateUploadMutateAsyncMock = vi.fn()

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
}))

describe("LegalTemplatesHub ENP template manager", () => {
	beforeEach(() => {
		useAuthProfileMeQueryMock.mockReset()
		useLegalTemplateFormsQueryMock.mockReset()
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

	it("does not show the template manager to non-ENP users", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "client" },
			isPending: false,
		})

		renderHub()

		expect(screen.queryByRole("heading", { name: /template manager/i })).not.toBeInTheDocument()
	})

	it("shows the template manager to ENP users", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()

		expect(screen.getByRole("heading", { name: /template manager/i })).toBeInTheDocument()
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
		expect(screen.getAllByText("Default")).toHaveLength(3)
		expect(screen.queryByRole("button", { name: /contract of services/i })).not.toBeInTheDocument()
	})

	it("shows 10 default templates for firm / sub-org accounts", () => {
		useAuthProfileMeQueryMock.mockReturnValue({
			data: {
				role: "enp",
				firmBranding: { subOrgId: "firm-1", name: "Acme Law" },
			},
			isPending: false,
		})

		renderHub()

		expect(screen.getAllByText("Default")).toHaveLength(10)
		expect(screen.getByRole("button", { name: /contract of lease/i })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /contract of services/i })).not.toBeInTheDocument()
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

		expect(screen.getByRole("heading", { name: /my uploaded forms/i })).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: /affidavit of loss/i }))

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
