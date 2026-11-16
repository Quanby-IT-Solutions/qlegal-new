/**
 * Single runtime read of the government-ID expiry grace length.
 *
 * Call sites must use {@link governmentIdExpiryGracePeriodDays}. Do not pass a
 * numeric literal. The value is `GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS`
 * (see `env.config.ts`), default {@link GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS_DEFAULT}.
 *
 * Owner decision (Nov 10, 2026, 9:01 PM ET): grace period of 3 days.
 *
 * Legal confirmation pending — Rule VII, Section 2(u) of the Rules on Electronic
 * Notarization (A.M. No. 24-10-14-SC), as stated on the Supreme Court e-notary FAQ:
 * an accredited facility "restricts access of ENPs with expired, canceled, or
 * revoked commissions and access of principals and witnesses with expired or
 * invalid competent evidence of identity"
 * (https://sc.judiciary.gov.ph/enotary-services/faqs/; official PDF
 * https://sc.judiciary.gov.ph/wp-content/uploads/2025/03/A.M.-No.-24-10-14-SC-Feb.-4-2025-published-3.9.25.pdf).
 * A grace period that still allows new notarial transactions after the ID expiry
 * date may be in tension with that restriction. This is not legal advice. The
 * notary/legal team should confirm both the Rule VII § 2(u) reading and whether
 * any grace is acceptable before the length is treated as legally settled.
 */
export const GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS_ENV = "GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS"

/** Manila calendar days after the printed expiry date. Inclusive of the last grace day. */
export const GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS_DEFAULT = 3

const MAX_GRACE_DAYS = 366

/**
 * Clients use the configured grace. An ENP's own government ID keeps the
 * pre-change rule: blocked on the Manila day after the printed expiry (no grace).
 */
export function governmentIdGraceDaysForRole(role: "client" | "enp"): number {
	if (role === "enp") return 0
	return governmentIdExpiryGracePeriodDays()
}

export function governmentIdExpiryGracePeriodDays(
	raw: string | undefined = process.env[GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS_ENV]
): number {
	if (raw === undefined || raw.trim() === "") {
		return GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS_DEFAULT
	}
	const parsed = Number(raw)
	if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_GRACE_DAYS) {
		return GOVERNMENT_ID_EXPIRY_GRACE_PERIOD_DAYS_DEFAULT
	}
	return parsed
}
