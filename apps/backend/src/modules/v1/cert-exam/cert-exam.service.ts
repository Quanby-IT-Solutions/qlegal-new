import { Injectable, NotFoundException } from "@nestjs/common"

import { mockExamAttempts, mockExamQuestions, mockExams } from "../mock-data/cert-exam.fixtures"

@Injectable()
export class CertExamService {
	private attempts = [...mockExamAttempts]

	listExams() {
		return mockExams
	}

	getAttempts() {
		return this.attempts
	}

	startExam(examId: string) {
		const exam = mockExams.find(e => e.id === examId)
		if (!exam) throw new NotFoundException(`Exam ${examId} not found`)

		const started = new Date().toISOString()
		const attempt = {
			id: `attempt_${Date.now()}`,
			examId,
			userId: "usr_enp_001",
			status: "in_progress" as const,
			score: null,
			startedAt: started,
			completedAt: null,
			expiresAt: new Date(Date.now() + exam.durationMinutes * 60000).toISOString(),
			answers: null,
			createdAt: started,
			updatedAt: started,
		}
		this.attempts.push(attempt)
		return { attempt, questions: mockExamQuestions }
	}

	submitExam(attemptId: string, answers: Record<string, string>) {
		const attempt = this.attempts.find(a => a.id === attemptId)
		if (!attempt) throw new NotFoundException(`Attempt ${attemptId} not found`)

		const correctAnswers = { q_001: "a", q_002: "b", q_003: "b" }
		let correct = 0
		for (const [qId, answer] of Object.entries(answers)) {
			if (correctAnswers[qId as keyof typeof correctAnswers] === answer) correct++
		}

		const totalQuestions = mockExamQuestions.length
		const score = Math.round((correct / totalQuestions) * 100)
		const passed = score >= 75

		attempt.status = "submitted"
		attempt.score = score
		attempt.completedAt = new Date().toISOString()
		attempt.updatedAt = new Date().toISOString()

		return { attemptId, status: attempt.status, score, passed, totalQuestions, correctAnswers: correct }
	}
}
