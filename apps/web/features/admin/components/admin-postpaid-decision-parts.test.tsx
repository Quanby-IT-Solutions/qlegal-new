import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
	PostpaidAuditFooterNote,
	PostpaidConflictBox,
	postpaidConflictStatus,
} from "./admin-postpaid-decision-parts"

describe("post-paid decision parts (T-008 §7)", () => {
	it("reads currentStatus from a CONFLICT", () => {
		expect(postpaidConflictStatus({ code: "CONFLICT", data: { currentStatus: "paid" } })).toBe(
			"paid"
		)
		expect(postpaidConflictStatus({ code: "CONFLICT" })).toBe("changed")
		expect(postpaidConflictStatus({ code: "FORBIDDEN" })).toBeNull()
		expect(postpaidConflictStatus(new Error("x"))).toBeNull()
	})

	it("renders the audit note and the conflict box copy", () => {
		render(
			<>
				<PostpaidAuditFooterNote />
				<PostpaidConflictBox detail="Someone else updated it to Paid. Nothing was changed by you." />
			</>
		)
		expect(
			screen.getByText("This action is recorded in the audit log with your name.")
		).toBeInTheDocument()
		expect(screen.getByRole("alert")).toHaveTextContent("Statement changed — refresh and retry.")
	})
})
