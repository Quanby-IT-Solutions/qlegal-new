import { Injectable, Logger } from "@nestjs/common"
import { eq, isNull } from "drizzle-orm"

import { enpProfiles, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { buildLmsUpsertInput } from "./build-lms-upsert-input"
import { chunkForLmsBulkUpdate, LMS_BULK_UPDATE_MAX } from "./lms-bulk-update"
import { LmsClient, type LmsBulkUpdateFailure, type LmsBulkUpdateUserEntry } from "./lms.client"

/** Background QLearn sync (draft §1 + profile PATCH + bulk-update). Interactive handoff lives in `IntegrationService`. */
@Injectable()
export class LmsSyncService {
	private readonly log = new Logger(LmsSyncService.name)

	constructor(private readonly client: LmsClient) {}

	/** Prefer PATCH profile; fall back to upsert when the learner was never provisioned. */
	async syncEnpProfileToQlearn(userId: string): Promise<void> {
		try {
			const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
			if (!userRow) return

			const [enpRow] = await db
				.select()
				.from(enpProfiles)
				.where(eq(enpProfiles.userId, userId))
				.limit(1)
			if (!enpRow) return

			const input = buildLmsUpsertInput(userRow, enpRow)
			try {
				const result = await this.client.updateUserProfile(input)
				this.log.log(
					`QLearn profile PATCH ok user=${userId} lmsUserId=${result.lmsUserId} name=${result.name ?? input.name}`
				)
			} catch (err) {
				const msg = err instanceof Error ? err.message : String(err)
				const missingUser =
					msg.includes("(404") ||
					/no lms user found/i.test(msg) ||
					/run the user upsert first/i.test(msg)
				if (!missingUser) throw err

				const upsert = await this.client.upsertUser(input)
				this.log.log(
					`QLearn upsert fallback ok user=${userId} lmsUserId=${upsert.lmsUserId} action=${upsert.action}`
				)
			}
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err)
			this.log.warn(`QLearn profile sync threw for user=${userId}: ${msg}`)
		}
	}

	/**
	 * Backfill / scheduled sync via `POST /integration/users/bulk-update` (chunks of ≤500).
	 * Rows that fail with “upsert first” are retried individually with upsert.
	 */
	async bulkSyncEnpProfilesToQlearn(opts?: {
		userIds?: string[]
		chunkSize?: number
	}): Promise<{ sent: number; updated: number; failed: LmsBulkUpdateFailure[]; upserted: number }> {
		const chunkSize = opts?.chunkSize ?? LMS_BULK_UPDATE_MAX
		const entries = await this.loadBulkEntries(opts?.userIds)
		if (entries.length === 0) {
			return { sent: 0, updated: 0, failed: [], upserted: 0 }
		}

		let updated = 0
		let upserted = 0
		const failed: LmsBulkUpdateFailure[] = []

		for (const chunk of chunkForLmsBulkUpdate(entries, chunkSize)) {
			const result = await this.client.bulkUpdateUsers(chunk)
			updated += result.updated

			for (const row of result.failed) {
				const needsUpsert = /no lms user found|upsert first/i.test(row.message)
				if (!needsUpsert) {
					failed.push(row)
					continue
				}
				try {
					const entry = chunk.find(u => u.id === row.id)
					if (!entry) {
						failed.push(row)
						continue
					}
					const [userRow] = await db.select().from(users).where(eq(users.id, row.id)).limit(1)
					const [enpRow] = await db
						.select()
						.from(enpProfiles)
						.where(eq(enpProfiles.userId, row.id))
						.limit(1)
					if (!userRow || !enpRow) {
						failed.push(row)
						continue
					}
					await this.client.upsertUser(buildLmsUpsertInput(userRow, enpRow))
					upserted += 1
				} catch (err) {
					failed.push({
						id: row.id,
						message: err instanceof Error ? err.message : String(err),
					})
				}
			}
		}

		this.log.log(
			`QLearn bulk sync done sent=${entries.length} updated=${updated} upserted=${upserted} failed=${failed.length}`
		)
		return { sent: entries.length, updated, failed, upserted }
	}

	private async loadBulkEntries(userIds?: string[]): Promise<LmsBulkUpdateUserEntry[]> {
		if (userIds?.length) {
			const entries: LmsBulkUpdateUserEntry[] = []
			for (const userId of userIds) {
				const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1)
				if (!userRow || userRow.deletedAt) continue
				const [enpRow] = await db
					.select()
					.from(enpProfiles)
					.where(eq(enpProfiles.userId, userId))
					.limit(1)
				if (!enpRow) continue
				entries.push(this.client.toBulkUpdateUserEntry(buildLmsUpsertInput(userRow, enpRow)))
			}
			return entries
		}

		const rows = await db
			.select({
				user: users,
				enp: enpProfiles,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(isNull(users.deletedAt))

		return rows.map(({ user, enp }) =>
			this.client.toBulkUpdateUserEntry(buildLmsUpsertInput(user, enp))
		)
	}

	/** @deprecated Prefer `syncEnpProfileToQlearn` (PATCH + upsert fallback). */
	async syncEnpLearnerSilently(userId: string): Promise<void> {
		await this.syncEnpProfileToQlearn(userId)
	}
}
