import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { resolveIenDocumentSteps } from "../lib/ien-enp-signing-steps"
import { IenSessionStepper } from "./ien-session-stepper"

describe("IenSessionStepper", () => {
	it("renders the four IEN stages and only selects completed or current stages", () => {
		const onSelectedStageChange = vi.fn()
		const steps = resolveIenDocumentSteps({
			isPreSigned: false,
			signersReady: true,
			plotDone: true,
			linksSent: false,
			partiesDone: false,
			enpSigned: false,
		})

		render(<IenSessionStepper {...steps} onSelectedStageChange={onSelectedStageChange} />)

		expect(screen.getByText("Witnesses")).toBeInTheDocument()
		expect(screen.getByText("Plot fields")).toBeInTheDocument()
		expect(screen.getByText("Parties sign")).toBeInTheDocument()
		expect(screen.getByText("ENP seal")).toBeInTheDocument()

		const stages = screen.getAllByRole("button")
		expect(stages).toHaveLength(4)
		expect(stages[0]).not.toBeDisabled()
		expect(stages[1]).not.toBeDisabled()
		expect(stages[2]).not.toBeDisabled()
		expect(stages[3]).toBeDisabled()

		fireEvent.click(stages[0]!)
		fireEvent.click(stages[2]!)
		expect(onSelectedStageChange).toHaveBeenNthCalledWith(1, "witnesses")
		expect(onSelectedStageChange).toHaveBeenNthCalledWith(2, "parties")
	})
})
