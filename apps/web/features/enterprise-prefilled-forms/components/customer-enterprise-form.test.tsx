import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { PublicPreparedEnterpriseFormResolve } from "@repo/contracts"

import { CustomerEnterpriseForm } from "./customer-enterprise-form"

const hooks = vi.hoisted(() => ({
	useResolveEnterprisePrefilledFormQuery: vi.fn(),
	useSubmitEnterprisePrefilledFormMutation: vi.fn(),
	useUploadEnterprisePrefilledFormDocumentMutation: vi.fn(),
}))

vi.mock("../api/enterprise-prefilled-forms.hooks", () => hooks)

vi.mock("@/features/appointments/components/meeting/enb-signature-pad", () => {
	const React = require("react")
	return {
		EnbSignaturePad: React.forwardRef(function MockEnbSignaturePad(_props, ref) {
			React.useImperativeHandle(ref, () => ({
				clear: vi.fn(),
				getSignatureDataUrl: () => "data:image/png;base64,signature-image",
			}))
			return <div aria-label="Signature pad" role="img" />
		}),
	}
})

function completeValues() {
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

function documents(present = true): PublicPreparedEnterpriseFormResolve["documents"] {
	return [
		"sec_dti_certificate",
		"articles_of_incorporation",
		"mayors_business_permit",
		"bir_2303",
		"secretary_certificate",
		"signatory_government_id",
	].map(documentType => ({
		documentType,
		present,
		fileName: present ? `${documentType}.pdf` : null,
		mimeType: present ? "application/pdf" : null,
		sizeBytes: present ? 1234 : null,
	})) as PublicPreparedEnterpriseFormResolve["documents"]
}

function resolvedForm(
	overrides: Partial<PublicPreparedEnterpriseFormResolve> = {}
): PublicPreparedEnterpriseFormResolve {
	return {
		status: "active",
		values: completeValues(),
		editableFieldKeys: ["registeredCorporateName", "primaryObjective"],
		documents: documents(true),
		...overrides,
	}
}

function mutation(overrides: Record<string, unknown> = {}) {
	return {
		isPending: false,
		mutateAsync: vi.fn(),
		...overrides,
	}
}

function arrange({
	resolve = resolvedForm(),
	resolveError = null,
	submit = mutation({
		mutateAsync: vi.fn().mockResolvedValue({
			preparedFormId: "prepared_123",
			enterpriseApplicationId: "enterprise_456",
			salesLeadId: 42,
			status: "submitted",
		}),
	}),
	upload = mutation({
		mutateAsync: vi.fn().mockResolvedValue({
			documentType: "sec_dti_certificate",
			fileName: "certificate.pdf",
			mimeType: "application/pdf",
			sizeBytes: 8,
		}),
	}),
}: {
	resolve?: PublicPreparedEnterpriseFormResolve
	resolveError?: unknown
	submit?: ReturnType<typeof mutation>
	upload?: ReturnType<typeof mutation>
} = {}) {
	hooks.useResolveEnterprisePrefilledFormQuery.mockReturnValue({
		data: resolveError ? undefined : resolve,
		isPending: false,
		isError: Boolean(resolveError),
		error: resolveError,
		refetch: vi.fn(),
	})
	hooks.useSubmitEnterprisePrefilledFormMutation.mockReturnValue(submit)
	hooks.useUploadEnterprisePrefilledFormDocumentMutation.mockReturnValue(upload)

	render(<CustomerEnterpriseForm token="raw-token-123" />)

	return { submit, upload }
}

describe("CustomerEnterpriseForm", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("renders the locked signatory full name without an editable control", () => {
		arrange()

		const signatoryField = screen.getByTestId("customer-field-signatoryFullName")

		expect(signatoryField).toHaveTextContent("Ada Santos")
		expect(signatoryField).toHaveTextContent(/locked by verified sales documents/i)
		expect(
			within(signatoryField).queryByRole("textbox", { name: /signatory full name/i })
		).not.toBeInTheDocument()
	})

	it("reviews editable changes and submits only customer-entered overrides", async () => {
		const { submit } = arrange()

		await userEvent.clear(screen.getByLabelText(/registered corporate name/i))
		await userEvent.type(screen.getByLabelText(/registered corporate name/i), "Acme Holdings")
		await userEvent.clear(screen.getByLabelText(/primary objective/i))
		await userEvent.type(screen.getByLabelText(/primary objective/i), "Expand notarization access")
		await userEvent.click(screen.getByRole("checkbox", { name: /terms of use and privacy/i }))
		await userEvent.click(screen.getByRole("button", { name: /review application/i }))

		expect(screen.getByRole("heading", { name: /review and submit/i })).toBeInTheDocument()
		expect(screen.getByText(/locked values/i)).toBeInTheDocument()
		expect(screen.getByText(/customer-entered values/i)).toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: /submit application/i }))

		await waitFor(() => {
			expect(submit.mutateAsync).toHaveBeenCalledWith({
				token: "raw-token-123",
				formValues: expect.objectContaining({
					registeredCorporateName: "Acme Holdings",
					primaryObjective: "Expand notarization access",
					signatureDataUrl: "data:image/png;base64,signature-image",
					acceptedTerms: true,
				}),
			})
		})
		expect(submit.mutateAsync.mock.calls[0][0].formValues).not.toHaveProperty("signatoryFullName")
	})

	it("renders PDF upload controls for missing documents and uploads by token", async () => {
		const upload = mutation({
			mutateAsync: vi.fn().mockResolvedValue({
				documentType: "sec_dti_certificate",
				fileName: "certificate.pdf",
				mimeType: "application/pdf",
				sizeBytes: 8,
			}),
		})
		arrange({
			resolve: resolvedForm({
				documents: documents(true).map(document =>
					document.documentType === "sec_dti_certificate"
						? { ...document, present: false, fileName: null, mimeType: null, sizeBytes: null }
						: document
				),
			}),
			upload,
		})

		const input = screen.getByLabelText(/upload sec \/ dti certificate/i)
		const file = new File(["pdf body"], "certificate.pdf", { type: "application/pdf" })
		fireEvent.change(input, { target: { files: [file] } })

		await waitFor(() => {
			expect(upload.mutateAsync).toHaveBeenCalledWith({
				token: "raw-token-123",
				documentType: "sec_dti_certificate",
				fileName: "certificate.pdf",
				mimeType: "application/pdf",
				sizeBytes: 8,
				fileBase64: "cGRmIGJvZHk=",
			})
		})
	})

	it("shows a receipt after a successful submit", async () => {
		arrange()

		await userEvent.click(screen.getByRole("checkbox", { name: /terms of use and privacy/i }))
		await userEvent.click(screen.getByRole("button", { name: /review application/i }))
		await userEvent.click(screen.getByRole("button", { name: /submit application/i }))

		expect(await screen.findByText(/application received/i)).toBeInTheDocument()
		expect(screen.getByText(/enterprise_456/i)).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /submit application/i })).not.toBeInTheDocument()
	})

	it("shows invalid-link messaging without echoing the raw token", () => {
		arrange({ resolveError: new Error("token raw-token-123 not found") })

		expect(screen.getByRole("alert")).toHaveTextContent(/link is invalid or unavailable/i)
		expect(screen.queryByText(/raw-token-123/i)).not.toBeInTheDocument()
	})
})
