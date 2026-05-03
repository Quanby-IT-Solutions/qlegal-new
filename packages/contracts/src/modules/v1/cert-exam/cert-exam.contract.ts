import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ExamAttemptSchema,
	ExamQuestionSchema,
	ExamResultSchema,
	ExamSchema,
	StartExamInputSchema,
	SubmitExamInputSchema,
} from "./cert-exam.schema.js"

export const certExamContract = {
	listExams: oc
		.route({
			method: "GET",
			path: "/cert-exam/exams",
			summary: "List available certification exams",
			tags: ["Certification Exam"],
		})
		.output(z.array(ExamSchema)),

	getAttempts: oc
		.route({
			method: "GET",
			path: "/cert-exam/attempts",
			summary: "Get user exam attempts",
			tags: ["Certification Exam"],
		})
		.output(z.array(ExamAttemptSchema)),

	startExam: oc
		.route({
			method: "POST",
			path: "/cert-exam/start",
			summary: "Start an exam attempt",
			tags: ["Certification Exam"],
		})
		.input(StartExamInputSchema)
		.output(
			z.object({
				attempt: ExamAttemptSchema,
				questions: z.array(ExamQuestionSchema),
			})
		),

	submitExam: oc
		.route({
			method: "POST",
			path: "/cert-exam/submit",
			summary: "Submit exam answers",
			tags: ["Certification Exam"],
		})
		.input(SubmitExamInputSchema)
		.output(ExamResultSchema),
}
