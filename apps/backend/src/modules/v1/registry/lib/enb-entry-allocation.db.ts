import { and, eq, gte, isNotNull, lt, sql } from "drizzle-orm"

import { manilaMonthBounds, manilaYearMonth } from "@repo/contracts"
import {
	appointmentDocuments,
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	registryActs,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { buildAllocationCursor, type EnbAllocationCursor } from "./enb-entry-allocation"

type EntryExecutor = Pick<typeof db, "select" | "execute" | "update">

/** Serialize entry allocation for one ENP. The lock lasts until the surrounding transaction commits. */
export async function lockEnpEntryAllocation(
	executor: EntryExecutor,
	enpUserId: string
): Promise<void> {
	await executor.execute(sql`select pg_advisory_xact_lock(hashtext(${enpUserId}))`)
}

export async function loadLockedEdstEntryNumbers(
	enpUserId: string,
	executor: EntryExecutor = db
): Promise<string[]> {
	const appointmentRows = await executor
		.select({ entryNumber: appointmentDocuments.edstEntryNumber })
		.from(appointmentDocuments)
		.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
		.where(
			and(eq(appointments.enpUserId, enpUserId), isNotNull(appointmentDocuments.edstEntryNumber))
		)
	const reviewRows = await executor
		.select({ entryNumber: documentReviewRequestFiles.edstEntryNumber })
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(
				eq(documentReviewRequests.enpUserId, enpUserId),
				isNotNull(documentReviewRequestFiles.edstEntryNumber)
			)
		)

	const numbers = new Set<string>()
	for (const row of [...appointmentRows, ...reviewRows]) {
		const entry = row.entryNumber?.trim()
		if (entry) numbers.add(entry)
	}
	return [...numbers]
}

export async function lookupLockedEdstEntryNumber(
	enpUserId: string,
	fileObjectId: string,
	executor: EntryExecutor = db
): Promise<string | null> {
	const fileId = fileObjectId.trim()
	if (!fileId) return null

	const [appointmentRow] = await executor
		.select({ entryNumber: appointmentDocuments.edstEntryNumber })
		.from(appointmentDocuments)
		.innerJoin(appointments, eq(appointments.id, appointmentDocuments.appointmentId))
		.where(
			and(
				eq(appointments.enpUserId, enpUserId),
				eq(appointmentDocuments.fileObjectId, fileId),
				isNotNull(appointmentDocuments.edstEntryNumber)
			)
		)
		.limit(1)
	const fromAppointment = appointmentRow?.entryNumber?.trim()
	if (fromAppointment) return fromAppointment

	const [reviewRow] = await executor
		.select({ entryNumber: documentReviewRequestFiles.edstEntryNumber })
		.from(documentReviewRequestFiles)
		.innerJoin(
			documentReviewRequests,
			eq(documentReviewRequests.id, documentReviewRequestFiles.reviewRequestId)
		)
		.where(
			and(
				eq(documentReviewRequests.enpUserId, enpUserId),
				eq(documentReviewRequestFiles.fileObjectId, fileId),
				isNotNull(documentReviewRequestFiles.edstEntryNumber)
			)
		)
		.limit(1)
	return reviewRow?.entryNumber?.trim() || null
}

/** Yearly act count and monthly page high, including eDST entries locked before a registry act exists. */
export async function loadAllocationCursor(
	enpUserId: string,
	referenceDate: Date,
	executor: EntryExecutor = db
): Promise<EnbAllocationCursor> {
	const { year, month } = manilaYearMonth(referenceDate)
	const yearStart = manilaMonthBounds(year, 1).start
	const yearEnd = manilaMonthBounds(year + 1, 1).start
	const { start: monthStart, end: monthEnd } = manilaMonthBounds(year, month)

	const yearlyActs = await executor
		.select({
			actNumber: registryActs.actNumber,
			entryNumber: registryActs.entryNumber,
		})
		.from(registryActs)
		.where(
			and(
				eq(registryActs.enpUserId, enpUserId),
				gte(registryActs.createdAt, yearStart),
				lt(registryActs.createdAt, yearEnd)
			)
		)
	const monthActs = await executor
		.select({
			pageNo: registryActs.pageNo,
			entryNumber: registryActs.entryNumber,
		})
		.from(registryActs)
		.where(
			and(
				eq(registryActs.enpUserId, enpUserId),
				gte(registryActs.executedAt, monthStart),
				lt(registryActs.executedAt, monthEnd)
			)
		)
	const lockedEntryNumbers = await loadLockedEdstEntryNumbers(enpUserId, executor)

	return buildAllocationCursor({
		referenceDate,
		yearlyActCount: yearlyActs.length,
		yearlyActNumbers: yearlyActs.map(row => row.actNumber),
		yearlyActEntryNumbers: yearlyActs.map(row => row.entryNumber),
		monthPageNos: monthActs.map(row => row.pageNo),
		monthEntryNumbers: monthActs.map(row => row.entryNumber),
		lockedEntryNumbers,
	})
}
