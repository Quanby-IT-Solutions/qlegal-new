import { z } from "zod"

export const EsnappedAccountStatusSchema = z.object({
	/** Server-side feature flag: quotes are billed through e-Snapped. */
	enabled: z.boolean(),
	status: z.enum(["none", "connected", "invalid"]),
	/** Masked login (e.g. `de***@example.com`); never the raw username or secrets. */
	username: z.string().nullable(),
	verifiedAt: z.string().nullable(),
	/** Why e-Snapped rejected the stored credentials (only when `status` is `invalid`). */
	lastError: z.string().nullable(),
})

export const ConnectEsnappedAccountInputSchema = z.object({
	username: z.string().trim().min(1).max(255),
	password: z.string().min(1).max(255),
	hmacSecret: z.string().trim().min(1).max(4096),
})

export type EsnappedAccountStatus = z.infer<typeof EsnappedAccountStatusSchema>
export type ConnectEsnappedAccountInput = z.infer<typeof ConnectEsnappedAccountInputSchema>
