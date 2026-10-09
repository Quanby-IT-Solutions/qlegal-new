import { Injectable } from "@nestjs/common"
import { and, eq, isNull } from "drizzle-orm"

import { pushDeviceTokens } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Inputs } from "@/config/contract-types"

type RegisterInput = V1Inputs["push"]["register"]
type DeregisterInput = V1Inputs["push"]["deregister"]

/**
 * Device registration for push notifications (BEN-2, FR-NOT-01, INT-08).
 *
 * The client half is already built and has been waiting behind a registrar that refuses:
 * permission policy, delivery rules, the notification centre and deep-link resolution for
 * all three app states. This is the association the app cannot make for itself — the token
 * is the device's, but who it belongs to is the server's to know.
 *
 * The full contract, including the two load-bearing constraints on payloads, is
 * `docs/integrations/not-1-push-contract.md`.
 */
@Injectable()
export class PushService {
	/**
	 * Registers or refreshes this device's token.
	 *
	 * **One row per device, never accumulating.** The upsert is on `(userId, deviceId)`, so
	 * a phone whose FCM token rotates replaces its row rather than adding one. Accumulating
	 * rows is how a user ends up receiving four copies of every notification.
	 *
	 * A device that registers again after being retired is **un-retired**, because that is
	 * what signing back in on the same handset means.
	 */
	async register(userId: string, input: RegisterInput): Promise<{ ok: true }> {
		const now = new Date()
		await db
			.insert(pushDeviceTokens)
			.values({
				userId,
				deviceId: input.deviceId,
				platform: input.platform,
				token: input.token,
				retiredAt: null,
				createdAt: now,
				updatedAt: now,
			})
			.onConflictDoUpdate({
				target: [pushDeviceTokens.userId, pushDeviceTokens.deviceId],
				set: {
					platform: input.platform,
					token: input.token,
					retiredAt: null,
					updatedAt: now,
				},
			})
		return { ok: true }
	}

	/**
	 * Retires this device's token on sign-out.
	 *
	 * **Idempotent, and deliberately so.** A token already retired is a success, not a 404:
	 * the app treats this call as best-effort and clears its local drawer either way, so a
	 * second attempt reporting failure would be noise about something already done.
	 *
	 * Retirement is not a delete. On a shared handset a surviving token means the next
	 * person receives the last person's "Your notarized document is ready", and a row that
	 * records *when* it was retired is the only way to tell a retired device from one that
	 * was never seen.
	 */
	async deregister(userId: string, input: DeregisterInput): Promise<{ ok: true }> {
		await db
			.update(pushDeviceTokens)
			.set({ retiredAt: new Date(), updatedAt: new Date() })
			.where(
				and(
					eq(pushDeviceTokens.userId, userId),
					eq(pushDeviceTokens.deviceId, input.deviceId),
					isNull(pushDeviceTokens.retiredAt)
				)
			)
		return { ok: true }
	}

	/** The live tokens a fan-out would send to. Retired rows are never returned. */
	async activeTokensFor(userId: string): Promise<Array<{ token: string; platform: string }>> {
		const rows = await db
			.select({ token: pushDeviceTokens.token, platform: pushDeviceTokens.platform })
			.from(pushDeviceTokens)
			.where(and(eq(pushDeviceTokens.userId, userId), isNull(pushDeviceTokens.retiredAt)))
		return rows
	}
}
