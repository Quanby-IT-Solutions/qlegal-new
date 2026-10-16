import { ORPCError } from "@orpc/server"

import {
	collectNotarialCredentialIssues,
	compareCalendarYmd,
	isCalendarYmd,
	type NotarialCredentialInput,
} from "@repo/contracts"

export function parseProfileCalendarDate(ymd: string, fieldLabel: string): Date {
	const trimmed = ymd.trim()
	if (!isCalendarYmd(trimmed)) {
		throw new ORPCError("BAD_REQUEST", {
			message: `${fieldLabel} must be a valid calendar date (YYYY-MM-DD).`,
		})
	}
	return new Date(`${trimmed}T12:00:00.000Z`)
}

export function assertCommissionExpiryOnOrAfterRollDate(
	rollYmd: string | null | undefined,
	commissionYmd: string | null | undefined
): void {
	const roll = rollYmd?.trim()
	const commission = commissionYmd?.trim()
	if (!roll || !commission) return
	if (!isCalendarYmd(roll) || !isCalendarYmd(commission)) return
	if (compareCalendarYmd(commission, roll) < 0) {
		throw new ORPCError("BAD_REQUEST", {
			message: "Commission valid until must be on or after the commission start date.",
		})
	}
}

export function assertNotarialCredentialInput(input: NotarialCredentialInput): void {
	const definedInput = Object.fromEntries(
		Object.entries(input).filter((entry): entry is [string, string] => entry[1] !== undefined)
	) as NotarialCredentialInput
	if (Object.keys(definedInput).length === 0) return

	const issue = collectNotarialCredentialIssues(definedInput)[0]
	if (issue) {
		throw new ORPCError("BAD_REQUEST", { message: issue.message })
	}
}
