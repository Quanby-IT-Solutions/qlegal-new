import { z } from "zod"

import { ExamAttemptStatusEnum } from "../shared/enums.js"
import { TimestampFields } from "../shared/schemas.js"

export const ExamSchema = z.object({
	id: z.string(),
	title: z.string(),
	description: z.string(),
	durationMinutes: z.number().int().positive(),
	passingScore: z.number().int().min(0).max(100),
	totalQuestions: z.number().int().positive(),
	isActive: z.boolean(),
})

export const ExamAttemptSchema = z.object({
	id: z.string(),
	examId: z.string(),
	userId: z.string(),
	status: ExamAttemptStatusEnum,
	score: z.number().nullable(),
	startedAt: z.string().nullable(),
	completedAt: z.string().nullable(),
	expiresAt: z.string().nullable(),
	answers: z.record(z.string(), z.string()).nullable(),
	...TimestampFields,
})

export const ExamQuestionSchema = z.object({
	id: z.string(),
	questionText: z.string(),
	choices: z.array(z.object({ key: z.string(), text: z.string() })),
	order: z.number().int(),
})

export const StartExamInputSchema = z.object({
	examId: z.string(),
})

export const SubmitExamInputSchema = z.object({
	attemptId: z.string(),
	answers: z.record(z.string(), z.string()),
})

export const ExamResultSchema = z.object({
	attemptId: z.string(),
	status: ExamAttemptStatusEnum,
	score: z.number(),
	passed: z.boolean(),
	totalQuestions: z.number(),
	correctAnswers: z.number(),
})

export type Exam = z.infer<typeof ExamSchema>
export type ExamAttempt = z.infer<typeof ExamAttemptSchema>
export type ExamQuestion = z.infer<typeof ExamQuestionSchema>
export type ExamResult = z.infer<typeof ExamResultSchema>
