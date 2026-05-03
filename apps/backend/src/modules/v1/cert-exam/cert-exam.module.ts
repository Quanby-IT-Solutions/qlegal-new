import { Module } from "@nestjs/common"

import { CertExamController } from "./cert-exam.controller"
import { CertExamService } from "./cert-exam.service"

@Module({
	controllers: [CertExamController],
	providers: [CertExamService],
})
export class CertExamModule {}
