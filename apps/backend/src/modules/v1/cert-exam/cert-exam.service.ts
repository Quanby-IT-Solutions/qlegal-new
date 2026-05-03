import { createHash, randomBytes, randomUUID } from "node:crypto"

import { Inject, Injectable, Logger } from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { and, asc, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm"
import { PDFDocument, StandardFonts } from "pdf-lib"

import {
	auditEvents,
	enpProfiles,
	examAttemptAnswers,
	examAttempts,
	examQuestionRevisions,
	examQuestions,
	examVersions,
	paymentIntents,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { V1Outputs } from "@/config/contract-types"
import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"

const CHOICE_KEYS = ["a", "b", "c", "d"] as const

type ExamQuestionDto = V1Outputs["certExam"]["startExam"]["questions"][number]
type ExamAttemptDto = V1Outputs["certExam"]["startExam"]["attempt"]
type ExamResultDto = V1Outputs["certExam"]["submitExam"]
type ExamDto = V1Outputs["certExam"]["listExams"][number]

function hashResumeToken(token: string): string {
	return createHash("sha256").update(token, "utf8").digest("hex")
}

function choiceKeyToIndex(key: string): number {
	const k = key.trim().toLowerCase()
	const i = CHOICE_KEYS.indexOf(k as (typeof CHOICE_KEYS)[number])
	if (i < 0) throw new ORPCError("BAD_REQUEST", { message: `Invalid choice key: ${key}` })
	return i
}

function choiceKeyToIndexSafe(key: string): number {
	const k = key.trim().toLowerCase()
	return CHOICE_KEYS.indexOf(k as (typeof CHOICE_KEYS)[number])
}

@Injectable()
export class CertExamService {
	private readonly log = new Logger(CertExamService.name)

	constructor(@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter) {}

	async listExams(): Promise<ExamDto[]> {
		const rows = await db.select().from(examVersions).where(eq(examVersions.isActive, true)).orderBy(asc(examVersions.createdAt))
		return rows.map(v => ({
			id: v.id,
			title: v.title,
			description: "Official ENP certification examination (sectioned).",
			durationMinutes: v.durationMinutes,
			passingScore: v.passingScorePct,
			totalQuestions: v.sectionCount * v.questionsPerSection,
			sectionCount: v.sectionCount,
			questionsPerSection: v.questionsPerSection,
			isActive: v.isActive,
		}))
	}

	async getAttempts(userId: string): Promise<ExamAttemptDto[]> {
		const rows = await db
			.select()
			.from(examAttempts)
			.where(eq(examAttempts.userId, userId))
			.orderBy(desc(examAttempts.startedAt))

		return rows.map(a => this.toAttemptDto(a))
	}

	private toAttemptDto(a: typeof examAttempts.$inferSelect): ExamAttemptDto {
		return {
			id: a.id,
			examId: a.examVersionId,
			userId: a.userId,
			status: a.status,
			score: a.score ?? null,
			startedAt: a.startedAt.toISOString(),
			completedAt: a.completedAt?.toISOString() ?? null,
			expiresAt: a.expiresAt.toISOString(),
			sectionsCompleted: a.sectionsCompleted,
			answers: null,
			createdAt: a.createdAt,
			updatedAt: a.updatedAt,
		}
	}

	private async assertEnp(userId: string) {
		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		if (!enp) {
			throw new ORPCError("FORBIDDEN", { message: "ENP profile required to take the certification exam" })
		}
	}

	private async loadVersion(examVersionId: string) {
		const [v] = await db.select().from(examVersions).where(eq(examVersions.id, examVersionId)).limit(1)
		if (!v || !v.isActive) throw new ORPCError("NOT_FOUND", { message: "Exam not found" })
		return v
	}

	private async assertCanStart(userId: string, version: typeof examVersions.$inferSelect) {
		await this.assertEnp(userId)

		const passed = await db
			.select({ id: examAttempts.id })
			.from(examAttempts)
			.where(
				and(
					eq(examAttempts.userId, userId),
					eq(examAttempts.examVersionId, version.id),
					eq(examAttempts.status, "submitted"),
					eq(examAttempts.passed, true)
				)
			)
			.limit(1)

		if (passed.length > 0) {
			throw new ORPCError("FORBIDDEN", { message: "You have already passed this exam" })
		}

		const failedOrSubmitted = await db
			.select({ id: examAttempts.id })
			.from(examAttempts)
			.where(
				and(
					eq(examAttempts.userId, userId),
					eq(examAttempts.examVersionId, version.id),
					eq(examAttempts.status, "submitted"),
					eq(examAttempts.passed, false)
				)
			)
			.limit(1)

		if (failedOrSubmitted.length === 0) return { paymentIntentId: null as string | null }

		const [intent] = await db
			.select()
			.from(paymentIntents)
			.where(
				and(
					eq(paymentIntents.userId, userId),
					eq(paymentIntents.purpose, "exam_retake"),
					eq(paymentIntents.status, "succeeded"),
					isNull(paymentIntents.consumedAt)
				)
			)
			.limit(1)

		if (!intent) {
			throw new ORPCError("FORBIDDEN", {
				message: "Exam retake requires a successful payment or admin override",
			})
		}

		return { paymentIntentId: intent.id }
	}

	private async latestRevisionsForQuestions(questionIds: string[]) {
		if (questionIds.length === 0) return new Map<string, typeof examQuestionRevisions.$inferSelect>()
		const revs = await db
			.select()
			.from(examQuestionRevisions)
			.where(inArray(examQuestionRevisions.questionId, questionIds))
			.orderBy(desc(examQuestionRevisions.createdAt))

		const map = new Map<string, typeof examQuestionRevisions.$inferSelect>()
		for (const r of revs) {
			if (!map.has(r.questionId)) map.set(r.questionId, r)
		}
		return map
	}

	private async questionsForSection(
		versionId: string,
		sectionIndex: number
	): Promise<ExamQuestionDto[]> {
		const qs = await db
			.select()
			.from(examQuestions)
			.where(and(eq(examQuestions.examVersionId, versionId), eq(examQuestions.sectionIndex, sectionIndex)))
			.orderBy(asc(examQuestions.displayOrder))

		const revMap = await this.latestRevisionsForQuestions(qs.map(q => q.id))
		return qs.map((q, idx) => {
			const rev = revMap.get(q.id)
			if (!rev) throw new ORPCError("BAD_REQUEST", { message: `Missing revision for ${q.id}` })
			const choices = rev.choicesJson.map((text: string, i: number) => ({
				key: CHOICE_KEYS[i]!,
				text,
			}))
			return {
				id: q.id,
				questionText: rev.promptText,
				choices,
				order: idx + 1,
				sectionIndex,
			}
		})
	}

	async startExam(userId: string, examVersionId: string) {
		const version = await this.loadVersion(examVersionId)
		const { paymentIntentId } = await this.assertCanStart(userId, version)

		const now = new Date()
		const [open] = await db
			.select()
			.from(examAttempts)
			.where(
				and(
					eq(examAttempts.userId, userId),
					eq(examAttempts.examVersionId, version.id),
					eq(examAttempts.status, "in_progress")
				)
			)
			.limit(1)
		if (open && open.expiresAt > now) {
			throw new ORPCError("BAD_REQUEST", {
				message: "You already have an in-progress exam attempt for this version",
			})
		}

		const resumeToken = randomBytes(24).toString("hex")
		const resumeHash = hashResumeToken(resumeToken)
		const startedAt = now
		const expiresAt = new Date(startedAt.getTime() + version.durationMinutes * 60_000)

		const [attempt] = await db.transaction(async tx => {
			if (paymentIntentId) {
				await tx
					.update(paymentIntents)
					.set({ consumedAt: new Date(), updatedAt: new Date() })
					.where(eq(paymentIntents.id, paymentIntentId))
			}

			return tx
				.insert(examAttempts)
				.values({
					userId,
					examVersionId: version.id,
					status: "in_progress",
					startedAt,
					expiresAt,
					resumeTokenHash: resumeHash,
					sectionsCompleted: 0,
					paymentIntentId,
				})
				.returning()
		})

		if (!attempt) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to start exam" })

		const questions = await this.questionsForSection(version.id, 1)

		return {
			attempt: this.toAttemptDto(attempt),
			questions,
			resumeToken,
		}
	}

	async resumeExam(userId: string, attemptId: string, resumeToken: string) {
		const [attempt] = await db.select().from(examAttempts).where(eq(examAttempts.id, attemptId)).limit(1)
		if (!attempt || attempt.userId !== userId) {
			throw new ORPCError("NOT_FOUND", { message: "Attempt not found" })
		}
		if (attempt.status !== "in_progress") {
			throw new ORPCError("BAD_REQUEST", { message: "Attempt is not resumable" })
		}
		if (attempt.resumeUsed) {
			throw new ORPCError("FORBIDDEN", { message: "Resume grace already used" })
		}
		const now = new Date()
		if (now > attempt.expiresAt) {
			throw new ORPCError("BAD_REQUEST", { message: "Exam attempt has expired" })
		}
		if (!attempt.resumeTokenHash || attempt.resumeTokenHash !== hashResumeToken(resumeToken)) {
			throw new ORPCError("FORBIDDEN", { message: "Invalid resume token" })
		}

		const newExpires = new Date(attempt.expiresAt.getTime() + 15 * 60_000)

		const [updated] = await db
			.update(examAttempts)
			.set({
				resumeUsed: true,
				expiresAt: newExpires,
				updatedAt: now,
			})
			.where(eq(examAttempts.id, attemptId))
			.returning()

		if (!updated) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Resume failed" })

		return { expiresAt: updated.expiresAt.toISOString() }
	}

	private assertNotExpired(attempt: typeof examAttempts.$inferSelect) {
		if (new Date() > attempt.expiresAt) {
			throw new ORPCError("BAD_REQUEST", { message: "Exam attempt has expired" })
		}
	}

	async submitSection(
		userId: string,
		attemptId: string,
		sectionIndex: number,
		answers: Record<string, string>
	): Promise<{ nextQuestions: ExamQuestionDto[] | null; result: ExamResultDto | null }> {
		const [attempt] = await db.select().from(examAttempts).where(eq(examAttempts.id, attemptId)).limit(1)
		if (!attempt || attempt.userId !== userId) {
			throw new ORPCError("NOT_FOUND", { message: "Attempt not found" })
		}
		if (attempt.status !== "in_progress") {
			throw new ORPCError("BAD_REQUEST", { message: "Attempt is not in progress" })
		}
		this.assertNotExpired(attempt)

		const version = await this.loadVersion(attempt.examVersionId)
		const expectedSection = attempt.sectionsCompleted + 1
		if (sectionIndex !== expectedSection) {
			throw new ORPCError("BAD_REQUEST", {
				message: `Expected section ${expectedSection}, got ${sectionIndex}`,
			})
		}

		const sectionQs = await db
			.select({ id: examQuestions.id })
			.from(examQuestions)
			.where(
				and(eq(examQuestions.examVersionId, version.id), eq(examQuestions.sectionIndex, sectionIndex))
			)

		const ids = new Set(sectionQs.map(q => q.id))
		for (const qid of ids) {
			if (answers[qid] === undefined) {
				throw new ORPCError("BAD_REQUEST", { message: `Missing answer for question ${qid}` })
			}
		}
		for (const k of Object.keys(answers)) {
			if (!ids.has(k)) {
				throw new ORPCError("BAD_REQUEST", { message: `Unexpected answer key for this section: ${k}` })
			}
		}

		const now = new Date()
		await db.transaction(async tx => {
			for (const qid of ids) {
				const key = answers[qid]
				if (key === undefined) {
					throw new ORPCError("BAD_REQUEST", { message: `Missing answer for question ${qid}` })
				}
				choiceKeyToIndex(key)
				const ck = key.trim().toLowerCase()
				await tx
					.insert(examAttemptAnswers)
					.values({
						attemptId,
						questionId: qid,
						choiceKey: ck,
						updatedAt: now,
					})
					.onConflictDoUpdate({
						target: [examAttemptAnswers.attemptId, examAttemptAnswers.questionId],
						set: { choiceKey: ck, updatedAt: now },
					})
			}

			await tx
				.update(examAttempts)
				.set({
					sectionsCompleted: sectionIndex,
					updatedAt: now,
				})
				.where(eq(examAttempts.id, attemptId))
		})

		if (sectionIndex >= version.sectionCount) {
			const result = await this.finalizeAttempt(userId, attemptId, version)
			return { nextQuestions: null, result }
		}

		const nextQuestions = await this.questionsForSection(version.id, sectionIndex + 1)
		return { nextQuestions, result: null }
	}

	private async gradeAttempt(attemptId: string, version: typeof examVersions.$inferSelect) {
		const ans = await db
			.select({
				questionId: examAttemptAnswers.questionId,
				choiceKey: examAttemptAnswers.choiceKey,
			})
			.from(examAttemptAnswers)
			.where(eq(examAttemptAnswers.attemptId, attemptId))

		const revMap = await this.latestRevisionsForQuestions(ans.map(a => a.questionId))
		let correct = 0
		for (const row of ans) {
			const rev = revMap.get(row.questionId)
			if (!rev) continue
			const idx = choiceKeyToIndexSafe(row.choiceKey)
			if (idx >= 0 && idx === rev.correctChoiceIndex) correct++
		}

		const total = version.sectionCount * version.questionsPerSection
		const score = total === 0 ? 0 : Math.round((correct / total) * 100)
		const passed = score >= version.passingScorePct
		return { score, passed, correct, total }
	}

	private async finalizeAttempt(
		userId: string,
		attemptId: string,
		version: typeof examVersions.$inferSelect
	): Promise<ExamResultDto> {
		const { score, passed, correct, total } = await this.gradeAttempt(attemptId, version)
		const now = new Date()

		await db
			.update(examAttempts)
			.set({
				status: "submitted",
				score,
				passed,
				completedAt: now,
				updatedAt: now,
			})
			.where(eq(examAttempts.id, attemptId))

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, userId)).limit(1)
		const [urow] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1)
		const email = urow?.email

		if (passed && enp) {
			const certificateId = `QL-ENP-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`
			const fullName = `${enp.firstName} ${enp.lastName}`.trim()
			const pdfBytes = await this.buildCertificatePdf({ name: fullName, certificateId })

			await db
				.update(enpProfiles)
				.set({
					certificateId,
					certificateStatus: "certified",
					updatedAt: now,
				})
				.where(eq(enpProfiles.userId, userId))

			await db.insert(auditEvents).values({
				actorUserId: userId,
				subOrgId: enp.subOrgId,
				eventType: "certificate_issued",
				targetTable: "enp_profiles",
				targetId: userId,
				payload: {
					certificateId,
					attemptId,
					score,
					pdfBytesLength: pdfBytes.length,
				},
			})

			if (email) {
				await this.email.sendTransactional(email, "certificate_issued", {
					name: fullName,
					certificateId,
				})
				await this.email.sendTransactional(email, "exam_pass", {
					score: String(score),
					certificateId,
				})
			}
		} else if (!passed && email) {
			await this.email.sendTransactional(email, "exam_fail", {
				score: String(score),
				passingScore: String(version.passingScorePct),
			})
		}

		if (!passed && enp) {
			await db
				.update(enpProfiles)
				.set({ retakeCount: enp.retakeCount + 1, updatedAt: now })
				.where(eq(enpProfiles.userId, userId))
		}

		await db.insert(auditEvents).values({
			actorUserId: userId,
			subOrgId: enp?.subOrgId ?? null,
			eventType: "exam_submitted",
			targetTable: "exam_attempts",
			targetId: attemptId,
			payload: { score, passed, correct, total },
		})

		return {
			attemptId,
			status: "submitted",
			score,
			passed,
			totalQuestions: total,
			correctAnswers: correct,
		}
	}

	private async buildCertificatePdf(opts: { name: string; certificateId: string }): Promise<Uint8Array> {
		const doc = await PDFDocument.create()
		const page = doc.addPage([612, 792])
		const font = await doc.embedFont(StandardFonts.Helvetica)
		page.drawText("qLegal — Electronic Notary Public Certificate", {
			x: 50,
			y: 720,
			size: 18,
			font,
		})
		page.drawText(opts.name, { x: 50, y: 680, size: 14, font })
		page.drawText(`Certificate ID: ${opts.certificateId}`, { x: 50, y: 650, size: 12, font })
		return doc.save()
	}

	/** G1: close attempts past `expires_at` (cron, ~every minute). */
	async sweepExpiredExamAttempts(): Promise<void> {
		const now = new Date()
		const expiredInProgress = await db
			.select()
			.from(examAttempts)
			.where(and(eq(examAttempts.status, "in_progress"), lt(examAttempts.expiresAt, now)))

		for (const attempt of expiredInProgress) {
			try {
				await this.sweepOneExpiredInProgress(attempt)
			} catch (err) {
				this.log.warn(`exam_in_progress_sweep_failed attemptId=${attempt.id} err=${String(err)}`)
			}
		}

		const staleAbandoned = await db
			.select()
			.from(examAttempts)
			.where(
				and(
					eq(examAttempts.status, "abandoned"),
					eq(examAttempts.resumeUsed, false),
					lt(examAttempts.expiresAt, now)
				)
			)

		for (const attempt of staleAbandoned) {
			try {
				await this.finalizeAbandonedAsFailed(attempt, new Date())
			} catch (err) {
				this.log.warn(`exam_abandoned_sweep_failed attemptId=${attempt.id} err=${String(err)}`)
			}
		}
	}

	private async answerCountForAttempt(attemptId: string): Promise<number> {
		const [row] = await db
			.select({ n: sql<number>`count(*)::int` })
			.from(examAttemptAnswers)
			.where(eq(examAttemptAnswers.attemptId, attemptId))
		return Number(row?.n ?? 0)
	}

	private async sweepOneExpiredInProgress(attempt: typeof examAttempts.$inferSelect) {
		const n = await this.answerCountForAttempt(attempt.id)
		const now = new Date()
		if (n === 0) {
			await db
				.update(examAttempts)
				.set({ status: "expired", updatedAt: now })
				.where(eq(examAttempts.id, attempt.id))

			const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, attempt.userId)).limit(1)
			await db.insert(auditEvents).values({
				id: randomUUID(),
				actorUserId: attempt.userId,
				subOrgId: enp?.subOrgId ?? null,
				eventType: "exam_attempt_expired_by_sweeper",
				targetTable: "exam_attempts",
				targetId: attempt.id,
				payload: { sectionsCompleted: attempt.sectionsCompleted },
			})
			return
		}

		const version = await this.loadVersion(attempt.examVersionId)
		await this.finalizeAttempt(attempt.userId, attempt.id, version)
	}

	private async finalizeAbandonedAsFailed(attempt: typeof examAttempts.$inferSelect, now: Date) {
		await db
			.update(examAttempts)
			.set({
				status: "submitted",
				score: 0,
				passed: false,
				completedAt: now,
				updatedAt: now,
			})
			.where(eq(examAttempts.id, attempt.id))

		const [enp] = await db.select().from(enpProfiles).where(eq(enpProfiles.userId, attempt.userId)).limit(1)
		if (enp) {
			await db
				.update(enpProfiles)
				.set({ retakeCount: enp.retakeCount + 1, updatedAt: now })
				.where(eq(enpProfiles.userId, attempt.userId))
		}

		await db.insert(auditEvents).values({
			id: randomUUID(),
			actorUserId: attempt.userId,
			subOrgId: enp?.subOrgId ?? null,
			eventType: "exam_abandoned_finalized_by_sweeper",
			targetTable: "exam_attempts",
			targetId: attempt.id,
			payload: {},
		})
	}

	async submitExamLegacy(userId: string, attemptId: string, answers: Record<string, string>) {
		const [attempt] = await db.select().from(examAttempts).where(eq(examAttempts.id, attemptId)).limit(1)
		if (!attempt || attempt.userId !== userId) {
			throw new ORPCError("NOT_FOUND", { message: "Attempt not found" })
		}
		if (attempt.status !== "in_progress") {
			throw new ORPCError("BAD_REQUEST", { message: "Attempt is not in progress" })
		}
		this.assertNotExpired(attempt)
		if (attempt.sectionsCompleted > 0) {
			throw new ORPCError("BAD_REQUEST", {
				message: "Use submit-section for attempts started with the sectioned flow",
			})
		}

		const version = await this.loadVersion(attempt.examVersionId)
		const allQs = await db
			.select({ id: examQuestions.id })
			.from(examQuestions)
			.where(eq(examQuestions.examVersionId, version.id))

		const idSet = new Set(allQs.map(q => q.id))
		if (Object.keys(answers).length !== idSet.size) {
			throw new ORPCError("BAD_REQUEST", { message: `Expected ${idSet.size} answers` })
		}
		for (const k of Object.keys(answers)) {
			if (!idSet.has(k)) throw new ORPCError("BAD_REQUEST", { message: `Unknown question ${k}` })
		}

		const now = new Date()
		await db.transaction(async tx => {
			for (const qid of idSet) {
				const key = answers[qid]
				if (key === undefined) {
					throw new ORPCError("BAD_REQUEST", { message: `Missing answer for question ${qid}` })
				}
				choiceKeyToIndex(key)
				const ck = key.trim().toLowerCase()
				await tx
					.insert(examAttemptAnswers)
					.values({
						attemptId,
						questionId: qid,
						choiceKey: ck,
						updatedAt: now,
					})
					.onConflictDoUpdate({
						target: [examAttemptAnswers.attemptId, examAttemptAnswers.questionId],
						set: { choiceKey: ck, updatedAt: now },
					})
			}
			await tx
				.update(examAttempts)
				.set({
					sectionsCompleted: version.sectionCount,
					updatedAt: now,
				})
				.where(eq(examAttempts.id, attemptId))
		})

		return this.finalizeAttempt(userId, attemptId, version)
	}
}