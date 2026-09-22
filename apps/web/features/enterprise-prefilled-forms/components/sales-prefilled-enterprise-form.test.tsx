import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SalesPrefilledEnterpriseForm } from "./sales-prefilled-enterprise-form"

const hooks = vi.hoisted(() => ({
	useCreateEnterprisePrefilledFormDraftMutation: vi.fn(),
	useCreateEnterprisePrefilledFormLinkMutation: vi.fn(),
	useEnterprisePrefilledFormByConversationQuery: vi.fn(),
	useEnterprisePrefilledFormByIdQuery: vi.fn(),
	useEnterprisePrefilledFormBySalesLeadQuery: vi.fn(),
	useRevokeEnterprisePrefilledFormLinkMutation: vi.fn(),
	useUpdateEnterprisePrefilledFormDraftMutation: vi.fn(),
}))

vi.mock("../api/enterprise-prefilled-forms.hooks", () => hooks)

function completePreparedValues() {
	return {
		registeredCorporateName: "Acme Legal Inc.",
		secDtiRegistrationNumber: "SEC-123",
		tin: "123-456-789-000",
		taxRegistrationType: "vat",
		registeredHeadOfficeAddress: "1 Example Street, Manila",
		whitelistedEmailDomains: "acme.test",
		signatoryFullName: "Ada Santos",
		signatoryCorporateTitle: "President",
		signatoryEmail: "ada@example.com",
		signatoryPhone: "+639171234567",
		signatoryIdTypeAndNumber: "Passport P1234567",
		adminFullName: "Ben Admin",
		adminCorporateTitle: "Operations Manager",
		adminEmail: "ben@example.com",
		adminPhone: "+639181234567",
		primaryObjective: "Digitize legal workflows",
		estimatedMonthlyVolume: "100",
		deploymentMethods: ["web_platform_only"],
		inHouseLegalTeamStatus: "yes_in_house_enps",
		trainingScheduleOption: "standard",
		standardSlotTuesday: true,
		standardSlotThursday: false,
		standardSlotSaturday: false,
		approximateAttendees: "10",
	}
}

function preparedForm(overrides: Record<string, unknown> = {}) {
	return {
		id: "prepared_123",
		salesLeadId: 42,
		conversationId: null,
		customerUserId: null,
		values: completePreparedValues(),
		editableFieldKeys: [],
		status: "draft",
		submittedApplicationId: null,
		createdByUserId: "user_1",
		updatedByUserId: "user_1",
		submittedAt: null,
		createdAt: new Date("2026-09-21T08:00:00Z"),
		updatedAt: new Date("2026-09-21T08:00:00Z"),
		links: [],
		...overrides,
	}
}

function mutation(overrides: Record<string, unknown> = {}) {
	return {
		isPending: false,
		isError: false,
		error: null,
		mutateAsync: vi.fn(),
		...overrides,
	}
}

function arrange({
	form = preparedForm(),
	createLink = mutation(),
	revokeLink = mutation(),
	updateDraft = mutation(),
	createDraft = mutation(),
}: {
	form?: ReturnType<typeof preparedForm> | null
	createLink?: ReturnType<typeof mutation>
	revokeLink?: ReturnType<typeof mutation>
	updateDraft?: ReturnType<typeof mutation>
	createDraft?: ReturnType<typeof mutation>
} = {}) {
	hooks.useEnterprisePrefilledFormBySalesLeadQuery.mockReturnValue({
		data: form,
		isPending: false,
		isError: false,
		error: null,
	})
	hooks.useEnterprisePrefilledFormByConversationQuery.mockReturnValue({
		data: null,
		isPending: false,
		isError: false,
		error: null,
	})
	hooks.useEnterprisePrefilledFormByIdQuery.mockReturnValue({
		data: null,
		isPending: false,
		isError: false,
		error: null,
	})
	hooks.useCreateEnterprisePrefilledFormDraftMutation.mockReturnValue(createDraft)
	hooks.useUpdateEnterprisePrefilledFormDraftMutation.mockReturnValue(updateDraft)
	hooks.useCreateEnterprisePrefilledFormLinkMutation.mockReturnValue(createLink)
	hooks.useRevokeEnterprisePrefilledFormLinkMutation.mockReturnValue(revokeLink)

	render(<SalesPrefilledEnterpriseForm salesLeadId={42} />)
}

describe("SalesPrefilledEnterpriseForm", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("does not allow the locked signatory full name to be toggled customer-editable", async () => {
		arrange()

		await userEvent.click(screen.getByRole("button", { name: "Authorized signatory" }))

		const signatoryField = screen.getByTestId("enterprise-field-signatoryFullName")

		expect(signatoryField).toHaveTextContent("Permanently locked")
		expect(signatoryField).not.toHaveRole("checkbox", { name: /customer can't edit/i })
	})

	it("does not include applicant training schedule in the sales preparation steps", () => {
		arrange()

		expect(screen.queryByRole("button", { name: "Training" })).not.toBeInTheDocument()
		expect(screen.queryByTestId("enterprise-field-trainingScheduleOption")).not.toBeInTheDocument()
	})

	it("renders a generated customer link only after create-link succeeds", async () => {
		const createLink = mutation({
			mutateAsync: vi.fn().mockResolvedValue({
				url: "https://qlegal.test/enterprise/application/token-123",
				link: {
					id: "link_1",
					status: "active",
					expiresAt: new Date("2026-09-28T08:00:00Z"),
					revokedAt: null,
					lastOpenedAt: null,
					submittedAt: null,
					createdAt: new Date("2026-09-21T08:30:00Z"),
					updatedAt: new Date("2026-09-21T08:30:00Z"),
					customerPath: "/enterprise/application/token-123",
				},
			}),
		})
		arrange({ createLink })

		expect(screen.queryByDisplayValue(/token-123/)).not.toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: "Customer link" }))
		await userEvent.click(screen.getByRole("button", { name: /generate link/i }))

		expect(createLink.mutateAsync).toHaveBeenCalledWith({ id: "prepared_123" })
		expect(
			await screen.findByDisplayValue("https://qlegal.test/enterprise/application/token-123")
		).toBeInTheDocument()
	})

	it("blocks link generation when locked required fields are missing", async () => {
		const createLink = mutation({ mutateAsync: vi.fn() })
		arrange({
			createLink,
			form: preparedForm({
				values: { signatoryFullName: "Ada Santos" },
				editableFieldKeys: [],
			}),
		})

		await userEvent.click(screen.getByRole("button", { name: "Customer link" }))
		await userEvent.click(screen.getByRole("button", { name: /generate link/i }))

		expect(createLink.mutateAsync).not.toHaveBeenCalled()
		expect(screen.getByRole("alert")).toHaveTextContent(
			/fill these locked required fields or uncheck "Customer can't edit" on them/i
		)
		expect(screen.getByRole("alert")).toHaveTextContent(/registered corporate name/i)
	})

	it("hides revoke when the latest link is not active", async () => {
		arrange({
			form: preparedForm({
				status: "sent",
				links: [
					{
						id: "link_1",
						status: "revoked",
						expiresAt: new Date("2026-09-28T08:00:00Z"),
						revokedAt: new Date("2026-09-21T09:00:00Z"),
						lastOpenedAt: null,
						submittedAt: null,
						createdAt: new Date("2026-09-21T08:30:00Z"),
						updatedAt: new Date("2026-09-21T09:00:00Z"),
						customerPath: "/enterprise/application/token-123",
					},
				],
			}),
		})

		await userEvent.click(screen.getByRole("button", { name: "Customer link" }))

		expect(screen.queryByRole("button", { name: /revoke link/i })).not.toBeInTheDocument()
		expect(screen.getByText(/revoked/i)).toBeInTheDocument()
	})

	it("shows save errors without losing unsaved field values", async () => {
		const updateDraft = mutation({
			mutateAsync: vi.fn().mockRejectedValue(new Error("Draft validation failed")),
		})
		arrange({ updateDraft })

		const companyInput = screen.getByLabelText(/registered corporate name/i)
		fireEvent.change(companyInput, { target: { value: "Acme Legal Holdings" } })

		await userEvent.click(screen.getByRole("button", { name: /save draft/i }))

		await waitFor(() => {
			expect(screen.getByText("Draft validation failed")).toBeInTheDocument()
		})
		expect(companyInput).toHaveValue("Acme Legal Holdings")
		expect(screen.queryByText(/while the customer cannot edit/i)).not.toBeInTheDocument()
	})

	it("blocks saving invalid enterprise field values before calling the API", async () => {
		const updateDraft = mutation({ mutateAsync: vi.fn() })
		arrange({ updateDraft })

		fireEvent.change(screen.getByLabelText(/^TIN$/i), { target: { value: "123" } })
		expect(screen.getByText(/enter a valid tin/i)).toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: /save draft/i }))

		expect(updateDraft.mutateAsync).not.toHaveBeenCalled()
		expect(screen.getByText(/enter a valid tin/i)).toBeInTheDocument()
	})
})
