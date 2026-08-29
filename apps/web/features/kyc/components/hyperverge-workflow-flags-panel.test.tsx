import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { HypervergeWorkflowFlagsPanel } from "@/features/kyc/components/hyperverge-workflow-flags-panel"

describe("HypervergeWorkflowFlagsPanel", () => {
	it("renders user-friendly workflow flags", () => {
		render(
			<HypervergeWorkflowFlagsPanel
				flags={["Selfie Id Match Api: Face match failed with high confidence"]}
			/>
		)

		expect(
			screen.getByText(/selfie did not match the photo on your ID/i)
		).toBeInTheDocument()
		expect(screen.queryByText("Why verification was declined")).not.toBeInTheDocument()
	})
})
