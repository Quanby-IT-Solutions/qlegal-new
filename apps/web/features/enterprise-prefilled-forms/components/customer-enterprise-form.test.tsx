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

async function goToStep(name: string | RegExp) {
	await userEvent.click(screen.getByRole("button", { name }))
}

describe("CustomerEnterpriseForm", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("renders the locked signatory full name without an editable control", async () => {
		arrange()

		await goToStep(/authorized signatory/i)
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
		await goToStep(/scope/i)
		await userEvent.clear(screen.getByLabelText(/primary objective/i))
		await userEvent.type(screen.getByLabelText(/primary objective/i), "Expand notarization access")
		await goToStep(/sign & terms/i)
		await userEvent.click(screen.getByRole("checkbox", { name: /terms of use and privacy/i }))
		await goToStep(/review/i)

		expect(screen.getByRole("heading", { name: /review/i })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: /^company$/i })).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: /^scope$/i })).toBeInTheDocument()
		expect(screen.getAllByText(/customer-entered/i).length).toBeGreaterThan(0)
		expect(screen.getAllByText(/locked/i).length).toBeGreaterThan(0)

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

	it("submits when whitelisted email domains are omitted", async () => {
		const valuesWithoutWhitelist: Partial<ReturnType<typeof completeValues>> = {
			...completeValues(),
		}
		delete valuesWithoutWhitelist.whitelistedEmailDomains
		const { submit } = arrange({
			resolve: resolvedForm({
				values: valuesWithoutWhitelist,
				editableFieldKeys: ["primaryObjective"],
			}),
		})

		await goToStep(/sign & terms/i)
		await userEvent.click(screen.getByRole("checkbox", { name: /terms of use and privacy/i }))
		await goToStep(/review/i)
		await userEvent.click(screen.getByRole("button", { name: /submit application/i }))

		await waitFor(() => {
			expect(submit.mutateAsync).toHaveBeenCalledWith({
				token: "raw-token-123",
				formValues: expect.objectContaining({
					signatureDataUrl: "data:image/png;base64,signature-image",
					acceptedTerms: true,
				}),
			})
		})
		expect(submit.mutateAsync.mock.calls[0][0].formValues).not.toHaveProperty(
			"whitelistedEmailDomains"
		)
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

		await goToStep(/documents/i)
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

		await goToStep(/sign & terms/i)
		await userEvent.click(screen.getByRole("checkbox", { name: /terms of use and privacy/i }))
		await goToStep(/review/i)
		await userEvent.click(screen.getByRole("button", { name: /submit application/i }))

		expect(await screen.findByText(/application received/i)).toBeInTheDocument()
		expect(screen.queryByText(/enterprise_456/i)).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /submit application/i })).not.toBeInTheDocument()
	})

	it("shows invalid-link messaging without echoing the raw token", () => {
		arrange({ resolveError: new Error("token raw-token-123 not found") })

		expect(screen.getByRole("alert")).toHaveTextContent(/link is invalid or unavailable/i)
		expect(screen.queryByText(/raw-token-123/i)).not.toBeInTheDocument()
	})

	it.each(["expired", "revoked", "already submitted"])(
		"uses generic public messaging for %s link errors",
		message => {
			arrange({ resolveError: new Error(message) })

			expect(screen.getByRole("alert")).toHaveTextContent(/link is invalid or unavailable/i)
			expect(screen.getByRole("alert")).not.toHaveTextContent(/expired|revoked|already submitted/i)
		}
	)

	it("sanitizes upload errors that include the raw token", async () => {
		const upload = mutation({
			mutateAsync: vi.fn().mockRejectedValue(new Error("upload failed for raw-token-123")),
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

		await goToStep(/documents/i)
		fireEvent.change(screen.getByLabelText(/upload sec \/ dti certificate/i), {
			target: {
				files: [new File(["pdf body"], "certificate.pdf", { type: "application/pdf" })],
			},
		})

		expect(await screen.findByRole("alert")).not.toHaveTextContent(/raw-token-123/i)
		expect(screen.getByRole("alert")).toHaveTextContent(/could not upload this pdf/i)
	})

	it("sanitizes submit errors that include the raw token", async () => {
		const submit = mutation({
			mutateAsync: vi.fn().mockRejectedValue(new Error("submit failed for raw-token-123")),
		})
		arrange({ submit })

		await goToStep(/sign & terms/i)
		await userEvent.click(screen.getByRole("checkbox", { name: /terms of use and privacy/i }))
		await goToStep(/review/i)
		await userEvent.click(screen.getByRole("button", { name: /submit application/i }))

		await waitFor(() => expect(submit.mutateAsync).toHaveBeenCalledTimes(1))
		expect(screen.getByRole("alert")).not.toHaveTextContent(/raw-token-123/i)
		expect(screen.getByRole("alert")).toHaveTextContent(/could not be submitted/i)
	})

	it("prevents rapid duplicate final submissions", async () => {
		const submit = mutation({
			mutateAsync: vi.fn(
				() =>
					new Promise(resolve => {
						setTimeout(
							() =>
								resolve({
									status: "submitted",
								}),
							50
						)
					})
			),
		})
		arrange({ submit })

		await goToStep(/sign & terms/i)
		await userEvent.click(screen.getByRole("checkbox", { name: /terms of use and privacy/i }))
		await goToStep(/review/i)
		const button = screen.getByRole("button", { name: /submit application/i })
		fireEvent.click(button)
		fireEvent.click(button)

		await waitFor(() => expect(submit.mutateAsync).toHaveBeenCalledTimes(1))
	})

	it("shows applicant training fields only after choosing a schedule option", async () => {
		arrange({
			resolve: resolvedForm({
				values: {
					...completeValues(),
					trainingScheduleOption: undefined,
					standardSlotTuesday: false,
					standardSlotThursday: false,
					standardSlotSaturday: false,
					customSchedule1: "",
					customSchedule2: "",
					customSchedule3: "",
					approximateAttendees: "",
				},
				editableFieldKeys: [
					"trainingScheduleOption",
					"standardSlotTuesday",
					"standardSlotThursday",
					"standardSlotSaturday",
					"customSchedule1",
					"customSchedule2",
					"customSchedule3",
					"approximateAttendees",
				],
			}),
		})

		await goToStep(/training/i)
		expect(screen.getByText(/standard weekly slots/i)).toBeInTheDocument()
		expect(screen.queryByText(/standard training schedule/i)).not.toBeInTheDocument()
		expect(screen.queryByLabelText(/preferred date & time 1/i)).not.toBeInTheDocument()
		expect(screen.queryByLabelText(/approximate attendees/i)).not.toBeInTheDocument()

		await userEvent.click(screen.getByText(/standard weekly slots/i))

		expect(screen.getByText(/standard training schedule/i)).toBeInTheDocument()
		expect(screen.getByText(/tuesday/i)).toBeInTheDocument()
		expect(screen.getByLabelText(/approximate attendees/i)).toHaveAttribute("type", "number")
		expect(screen.queryByLabelText(/preferred date & time 1/i)).not.toBeInTheDocument()

		await userEvent.click(screen.getByText(/propose custom schedule/i))

		expect(screen.queryByText(/standard training schedule/i)).not.toBeInTheDocument()
		expect(screen.getByLabelText(/preferred date & time 1/i)).toHaveTextContent(
			/select date & time/i
		)
		expect(screen.getByLabelText(/preferred date & time 2/i)).toHaveTextContent(
			/select date & time/i
		)
		expect(screen.getByLabelText(/preferred date & time 3/i)).toHaveTextContent(
			/select date & time/i
		)
	})

	it("uses mobile-friendly control types for editable contact and schedule fields", async () => {
		arrange({
			resolve: resolvedForm({
				values: {
					...completeValues(),
					trainingScheduleOption: "custom",
				},
				editableFieldKeys: [
					"signatoryEmail",
					"signatoryPhone",
					"adminEmail",
					"adminPhone",
					"trainingScheduleOption",
					"customSchedule1",
					"approximateAttendees",
				],
			}),
		})

		await goToStep(/authorized signatory/i)
		expect(screen.getByLabelText(/signatory email/i)).toHaveAttribute("type", "email")
		expect(screen.getByLabelText(/signatory phone/i)).toHaveAttribute("type", "tel")
		await goToStep(/company administrator/i)
		expect(screen.getByLabelText(/administrator email/i)).toHaveAttribute("type", "email")
		expect(screen.getByLabelText(/administrator phone/i)).toHaveAttribute("type", "tel")
		await goToStep(/training/i)
		expect(screen.getByLabelText(/preferred date & time 1/i)).toHaveTextContent(
			/select date & time/i
		)
		expect(screen.getByLabelText(/approximate attendees/i)).toHaveAttribute("type", "number")
	})
})
