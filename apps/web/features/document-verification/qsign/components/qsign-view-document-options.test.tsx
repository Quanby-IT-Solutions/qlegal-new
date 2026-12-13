import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { QsignViewDocumentOptions } from "./qsign-view-document-options"

const view = {
	mode: "always" as const,
	expiresAt: null,
	allowed: true,
	viewerIsParty: false,
}

describe("QsignViewDocumentOptions", () => {
	it("hides the document password option when the package is passwordless", () => {
		render(
			<QsignViewDocumentOptions
				view={view}
				hasDocumentPassword={false}
				onRequestCode={vi.fn()}
				onUsePassword={vi.fn()}
			/>
		)
		expect(screen.getByRole("button", { name: /email me a one-time code/i })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /use document password/i })).not.toBeInTheDocument()
	})

	it("shows the document password option for legacy packages", () => {
		render(
			<QsignViewDocumentOptions
				view={view}
				hasDocumentPassword
				onRequestCode={vi.fn()}
				onUsePassword={vi.fn()}
			/>
		)
		expect(screen.getByRole("button", { name: /use document password/i })).toBeInTheDocument()
	})
})
