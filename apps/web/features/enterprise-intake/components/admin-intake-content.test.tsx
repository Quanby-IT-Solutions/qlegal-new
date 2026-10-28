import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AdminIntakeContent } from "./admin-intake-content"

vi.mock("@/features/enterprise-intake/api/enterprise-intake.hooks", async () => {
	const actual = await vi.importActual("@/features/enterprise-intake/api/enterprise-intake.hooks")
	return {
		...actual,
		useEnterpriseIntakeWorkflowQuery: () => ({
			isPending: false,
			data: {
				documentTitle: "Deed of Absolute Sale",
				defaultEnpUserId: null,
				legalTemplateFormId: "",
				notarizationType: "acknowledgment",
				signerAdmissionMode: "queued_1to1",
				fields: actual.DEFAULT_MOTORCYCLE_INTAKE_FIELDS,
			},
		}),
		useEnterpriseIntakeEnpsQuery: () => ({ isPending: false, data: { items: [] } }),
		useEnterpriseIntakeEnpTemplatesQuery: () => ({ isPending: false, data: { items: [] } }),
		useUpsertEnterpriseIntakeWorkflowMutation: () => ({ mutate: vi.fn(), isPending: false }),
		useEnterpriseIntakeSubmissionsQuery: () => ({
			isPending: false,
			isError: false,
			data: { items: [] },
		}),
		useEnterpriseIntakeTokensQuery: () => ({ isPending: false, data: { items: [] } }),
		useCreateEnterpriseIntakeTokenMutation: () => ({ mutate: vi.fn(), isPending: false }),
		useRevokeEnterpriseIntakeTokenMutation: () => ({ mutate: vi.fn(), isPending: false }),
		useRegisterEnterpriseIntakeTemplateMutation: () => ({ mutate: vi.fn(), isPending: false }),
	}
})

describe("AdminIntakeContent", () => {
	it("shows the shared-session line and no admission picker, even for a legacy queued workflow", () => {
		render(<AdminIntakeContent />)

		expect(screen.getByText("All signers join one shared session.")).toBeVisible()
		expect(screen.queryByLabelText("Signer admission (REN)")).not.toBeInTheDocument()
		expect(screen.queryByText(/queued one-at-a-time/i)).not.toBeInTheDocument()
	})
})
