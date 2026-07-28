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
const upsertFieldsMutateAsyncMock = vi.fn()

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => useAuthProfileMeQueryMock(),
}))

vi.mock("@/features/legal-templates/api/legal-templates.hooks", () => ({
	exportCustomLegalTemplate: vi.fn(),
	uploadLegalTemplateFile: vi.fn(),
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

	it("opens field configuration after a DOCX custom form upload validates", async () => {
		const user = userEvent.setup()
		useAuthProfileMeQueryMock.mockReturnValue({
			data: { role: "enp" },
			isPending: false,
		})

		renderHub()
		await user.click(screen.getByRole("button", { name: /create new legal form/i }))

		expect(screen.getByRole("dialog")).toBeInTheDocument()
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
