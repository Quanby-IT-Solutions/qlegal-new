import { Controller, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"

import { v1 } from "@/config/api-versions.config"

import { applyCommonScenario, applyDelay, getMockScenario } from "../mock-data/mock-scenario.util"

import { CertExamService } from "./cert-exam.service"

@Controller()
export class CertExamController {
	constructor(private readonly service: CertExamService) {}

	@Implement(v1.certExam.listExams)
	async listExams(@Req() req: any) {
		return implement(v1.certExam.listExams).handler(async () => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Exams")
			return this.service.listExams()
		})
	}

	@Implement(v1.certExam.getAttempts)
	async getAttempts(@Req() req: any) {
		return implement(v1.certExam.getAttempts).handler(async () => {
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Exam Attempts")
			return this.service.getAttempts()
		})
	}

	@Implement(v1.certExam.startExam)
	async startExam(@Req() req: any) {
		return implement(v1.certExam.startExam).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Exam")
			if (scenario === "exam_expired") {
				return {
					attempt: {
						id: "attempt_expired",
						examId: input.examId,
						userId: "usr_enp_001",
						status: "expired" as const,
						score: null,
						startedAt: new Date().toISOString(),
						completedAt: null,
						expiresAt: new Date().toISOString(),
						answers: null,
						createdAt: new Date().toISOString(),
						updatedAt: new Date().toISOString(),
					},
					questions: [],
				}
			}
			await applyDelay(scenario)
			return this.service.startExam(input.examId)
		})
	}

	@Implement(v1.certExam.submitExam)
	async submitExam(@Req() req: any) {
		return implement(v1.certExam.submitExam).handler(async ({ input }) => {
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Exam Submission")
			return this.service.submitExam(input.attemptId, input.answers)
		})
	}
}
