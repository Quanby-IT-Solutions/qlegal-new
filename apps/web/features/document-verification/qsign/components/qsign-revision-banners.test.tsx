import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { QsignRevisionBanners } from "./qsign-revision-banners"

describe("QsignRevisionBanners", () => {
	it("renders nothing for an unrevised document", () => {
		const { container } = render(<QsignRevisionBanners revision={null} />)
		expect(container).toBeEmptyDOMElement()
	})

	it("shows Superseded / replaced by the current code with a link, and no reason or actor", () => {
		const revision = {
			number: 0,
			originalCode: null,
			supersededAt: "2026-11-20T02:00:00.000Z",
			supersededByCode: "QS-BBBBB-BBBBB",
			currentCode: "QS-CCCCC-CCCCC",
			issuedAt: "2026-11-01T02:00:00.000Z",
			// Extra fields a misbehaving API might leak must never be rendered publicly.
			reason: "Typo in signer ID",
			actor: "Platform administrator",
		}
		render(<QsignRevisionBanners revision={revision} />)
		expect(screen.getByText("Superseded / replaced by QS-CCCCC-CCCCC")).toBeInTheDocument()
		expect(screen.getByText(/issued on .+ PHT\. This copy remains on record/)).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "View the current copy" })).toHaveAttribute(
			"href",
			"/verify/document/QS-CCCCC-CCCCC"
		)
		expect(screen.queryByText(/Typo in signer ID/)).not.toBeInTheDocument()
		expect(screen.queryByText(/Platform administrator/)).not.toBeInTheDocument()
		expect(document.body.textContent?.toLowerCase()).not.toContain("maxwell")
	})

	it("marks a corrected copy with its revision number and original code", () => {
		render(
			<QsignRevisionBanners
				revision={{
					number: 1,
					originalCode: "QS-AAAAA-AAAAA",
					supersededAt: null,
					supersededByCode: null,
					currentCode: null,
					issuedAt: "2026-11-20T02:00:00.000Z",
				}}
			/>
		)
		expect(screen.getByText("Corrected copy")).toBeInTheDocument()
		expect(screen.getByText(/This is revision 1 of QS-AAAAA-AAAAA/)).toBeInTheDocument()
		expect(screen.getByText(/reason for the correction is not shown/)).toBeInTheDocument()
		expect(screen.queryByText(/Superseded/)).not.toBeInTheDocument()
	})

	it("an older code in a chain links to the chain head, not the next copy", () => {
		render(
			<QsignRevisionBanners
				revision={{
					number: 0,
					originalCode: null,
					supersededAt: "2026-11-20T02:00:00.000Z",
					supersededByCode: "QS-BBBBB-BBBBB",
					currentCode: "QS-DDDDD-DDDDD",
					issuedAt: "2026-11-01T02:00:00.000Z",
				}}
			/>
		)
		expect(screen.getByRole("link", { name: "View the current copy" })).toHaveAttribute(
			"href",
			"/verify/document/QS-DDDDD-DDDDD"
		)
	})
})
