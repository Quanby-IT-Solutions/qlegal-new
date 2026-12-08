import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { NotarialRequestDetail } from "@repo/contracts"

import { NotarialRequestQreditNote } from "./notarial-request-enp-review"
import { NotarialRequestFeeBreakdown } from "./notarial-request-payment"

vi.mock("../api/notarial-requests.hooks", () => ({
	useEnpDecideNotarialRequestMutation: () => ({ isPending: false }),
	useEnpUpdateNotarialRequestFeeMutation: () => ({ isPending: false }),
	useSubmitNotarialRequestPaymentMutation: () => ({ isPending: false }),
}))
vi.mock("../api/enp-saved-signature", () => ({ useSavedSignatureDefault: () => null }))
vi.mock("./notarial-signature-field", () => ({ NotarialSignatureField: () => null }))
vi.mock("@/features/signed/components/request-ctc-dialog", () => ({
	SupportingUpload: () => null,
	TextField: () => null,
}))

describe("NotarialRequestFeeBreakdown", () => {
	it("shows only the ENP-set fee: no Qredit line, no fixed total", () => {
		const { container } = render(<NotarialRequestFeeBreakdown fee={{ feePhp: 750 }} />)
		expect(container.textContent).toContain("₱750")
		expect(container.textContent).not.toMatch(/Qredit|550|= ₱50/)
	})
})

function detail(over: Partial<NotarialRequestDetail>): NotarialRequestDetail {
	return {
		viewerRole: "enp",
		enpName: "Atty. Maria Santos",
		qredit: { qredits: 1, chargedAt: null, outcome: null },
		...over,
	} as NotarialRequestDetail
}

describe("NotarialRequestQreditNote", () => {
	it("tells the ENP the Qredit is due at the final decision, then that it was debited", () => {
		const { rerender } = render(<NotarialRequestQreditNote request={detail({})} />)
		expect(screen.getByTestId("nr-qredit-note").textContent).toMatch(
			/1 Qredit will be debited from your wallet/
		)
		rerender(
			<NotarialRequestQreditNote
				request={detail({
					qredit: { qredits: 1, chargedAt: "2026-12-07T05:00:00.000Z", outcome: "declined" },
				})}
			/>
		)
		expect(screen.getByTestId("nr-qredit-note").textContent).toMatch(
			/1 Qredit debited from your wallet .*declined/
		)
	})

	it("names the ENP for the super admin and shows nothing to the client", () => {
		const { rerender, container } = render(
			<NotarialRequestQreditNote request={detail({ viewerRole: "admin" })} />
		)
		expect(screen.getByTestId("nr-qredit-note").textContent).toMatch(/from Atty\. Maria Santos/)
		rerender(<NotarialRequestQreditNote request={detail({ viewerRole: "client", qredit: null })} />)
		expect(container.textContent).toBe("")
	})
})
