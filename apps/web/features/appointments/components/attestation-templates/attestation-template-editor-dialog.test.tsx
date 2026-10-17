import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { AttestationTemplateEditorDialog } from "./attestation-template-editor-dialog"

// One object for every render, as React Query returns: a fresh object each call looks like
// new data to the editor's effects, which then re-render forever and exhaust the heap.
const templatesResult = vi.hoisted(() => ({ data: { templates: [] } }))

vi.mock("@/features/appointments/api/ien-attestation.hooks", () => ({
	asAttestationTemplateList: (data: unknown) => data ?? { templates: [] },
	useIenAttestationTemplatesQuery: () => templatesResult,
	useResetIenAttestationTemplateMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
	useUpsertIenAttestationTemplateMutation: () => ({
		isPending: false,
		mutateAsync: vi.fn(),
	}),
}))

vi.mock("sonner", () => ({
	toast: {
		error: vi.fn(),
		success: vi.fn(),
	},
}))

describe("AttestationTemplateEditorDialog", () => {
	it("shows the selected act/session header and editable field controls", () => {
		render(
			<AttestationTemplateEditorDialog
				open
				onOpenChange={vi.fn()}
				initialNotarizationType="jurat"
				initialSessionMode="hybrid"
				initialRole="principal"
				initialSigningMode="pre_signed"
			/>
		)

		expect(screen.getByText("Jurat attestation template")).toBeInTheDocument()
		expect(screen.getByText("Hybrid")).toBeInTheDocument()
		expect(screen.getAllByText("Principal").length).toBeGreaterThan(1)
		expect(screen.getAllByText("Pre-signed document").length).toBeGreaterThan(1)
		expect(screen.getByText("Who sees this statement")).toBeInTheDocument()
		expect(screen.getByText("Signing mode")).toBeInTheDocument()
		expect(screen.getByText("Prefilled fields")).toBeInTheDocument()
		expect(screen.getByText("Editable placeholders")).toBeInTheDocument()
		expect(screen.getByText("Name of ENP")).toBeInTheDocument()
		expect(screen.queryByText("Preview only")).not.toBeInTheDocument()
	})
})
