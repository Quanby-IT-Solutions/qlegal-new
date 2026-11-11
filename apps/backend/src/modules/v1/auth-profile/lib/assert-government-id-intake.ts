import { ORPCError } from "@orpc/server"

import { assertGovernmentIdAllowsNotarialActs } from "./assert-government-id-allows-notarial-acts"

/** Refuse new notarial intake when the user's government ID is past grace, in review, or rejected. */
export async function assertGovernmentIdAllowsIntake(userId: string): Promise<void> {
	const result = await assertGovernmentIdAllowsNotarialActs(userId)
	if (!result.ok) {
		throw new ORPCError("FORBIDDEN", { message: result.detail })
	}
}
