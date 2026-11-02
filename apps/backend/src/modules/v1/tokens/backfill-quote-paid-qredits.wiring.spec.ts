import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("backfill-quote-paid-qredits script wiring", () => {
	const script = readFileSync(
		join(__dirname, "../../../../scripts/backfill-quote-paid-qredits.mts"),
		"utf8"
	)
	const tokensSource = readFileSync(join(__dirname, "tokens.service.ts"), "utf8")

	it("selects confirmed appointments missing session ledger rows", () => {
		expect(script).toContain("a.confirmed_at IS NOT NULL")
		expect(script).toContain("NOT EXISTS")
		expect(script).toContain("client_token_ledger")
		expect(script).toContain("session_fee")
		expect(script).toContain("APPOINTMENT_IDS")
		expect(script).toContain("DRY_RUN")
	})

	it("charges via TokensService with quote_paid_backfill phase", () => {
		expect(script).toContain("chargeEnpQreditsForPaidQuote")
		expect(script).toContain('chargePhase: "quote_paid_backfill"')
		expect(script).toContain("TokensService")
		expect(tokensSource).toMatch(
			/async chargeEnpQreditsForPaidQuote\(\s*appointmentId: string,\s*opts\?: \{ chargePhase\?: string \}/
		)
		expect(tokensSource).toContain('opts?.chargePhase?.trim() || "quote_paid"')
	})
})
