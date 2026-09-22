import { GoneException, Injectable, NotFoundException } from "@nestjs/common"
import { and, eq } from "drizzle-orm"

import {
	type CreateEnterpriseApplicationInput,
	type EnterpriseApplication,
	type EnterpriseApplicationDocumentType,
	type EnterpriseApplicationDocumentUploadResult,
} from "@repo/contracts"
import { enterpriseApplicationDocuments, enterpriseApplications } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

export const LEGACY_ENTERPRISE_APPLICATION_DISABLED_MESSAGE =
	"Enterprise applications are now prepared by QLegal sales. Please contact sales for a secure application link."

@Injectable()
export class EnterpriseApplicationsService {
	async uploadDocument(_args: {
		documentType: EnterpriseApplicationDocumentType
		file: Express.Multer.File
	}): Promise<EnterpriseApplicationDocumentUploadResult> {
		throw new GoneException(LEGACY_ENTERPRISE_APPLICATION_DISABLED_MESSAGE)
	}

	async submit(_payload: CreateEnterpriseApplicationInput): Promise<{
		id: string
		salesLeadId: number | null
	}> {
		throw new GoneException(LEGACY_ENTERPRISE_APPLICATION_DISABLED_MESSAGE)
	}

	async getById(id: string): Promise<EnterpriseApplication> {
		const [row] = await db
			.select()
			.from(enterpriseApplications)
			.where(eq(enterpriseApplications.id, id))
			.limit(1)

		if (!row) throw new NotFoundException("Enterprise application not found")

		const documents = await db
			.select({
				id: enterpriseApplicationDocuments.id,
				documentType: enterpriseApplicationDocuments.documentType,
				fileName: enterpriseApplicationDocuments.fileName,
				mimeType: enterpriseApplicationDocuments.mimeType,
				sizeBytes: enterpriseApplicationDocuments.sizeBytes,
				createdAt: enterpriseApplicationDocuments.createdAt,
			})
			.from(enterpriseApplicationDocuments)
			.where(eq(enterpriseApplicationDocuments.applicationId, id))

		return {
			id: row.id,
			salesLeadId: row.salesLeadId,
			status: row.status,
			registeredCorporateName: row.registeredCorporateName,
			tradeDbaName: row.tradeDbaName,
			secDtiRegistrationNumber: row.secDtiRegistrationNumber,
			tin: row.tin,
			taxRegistrationType: row.taxRegistrationType,
			registeredHeadOfficeAddress: row.registeredHeadOfficeAddress,
			primaryCorporateWebsite: row.primaryCorporateWebsite,
			whitelistedEmailDomains: row.whitelistedEmailDomains,
			signatoryFullName: row.signatoryFullName,
			signatoryCorporateTitle: row.signatoryCorporateTitle,
			signatoryEmail: row.signatoryEmail,
			signatoryPhone: row.signatoryPhone,
			signatoryIdTypeAndNumber: row.signatoryIdTypeAndNumber,
			adminFullName: row.adminFullName,
			adminCorporateTitle: row.adminCorporateTitle,
			adminEmail: row.adminEmail,
			adminPhone: row.adminPhone,
			primaryObjective: row.primaryObjective,
			estimatedMonthlyVolume: row.estimatedMonthlyVolume,
			deploymentMethods: row.deploymentMethodsJson as EnterpriseApplication["deploymentMethods"],
			inHouseLegalTeamStatus: row.inHouseLegalTeamStatus,
			trainingScheduleOption: row.trainingScheduleOption,
			standardSlotTuesday: row.standardSlotTuesday,
			standardSlotThursday: row.standardSlotThursday,
			standardSlotSaturday: row.standardSlotSaturday,
			customSchedule1: row.customSchedule1,
			customSchedule2: row.customSchedule2,
			customSchedule3: row.customSchedule3,
			approximateAttendees: row.approximateAttendees,
			signatureDataUrl: row.signatureDataUrl,
			signatoryPrintedName: row.signatoryPrintedName,
			designatedCorporateTitle: row.designatedCorporateTitle,
			signedAtDate: row.signedAtDate,
			acceptedTermsAt: row.acceptedTermsAt,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
			documents,
		}
	}

	async getBySalesLeadId(salesLeadId: number): Promise<EnterpriseApplication | null> {
		const [row] = await db
			.select({ id: enterpriseApplications.id })
			.from(enterpriseApplications)
			.where(eq(enterpriseApplications.salesLeadId, salesLeadId))
			.limit(1)
		if (!row) return null
		return this.getById(row.id)
	}

	async getDocumentContent(args: {
		applicationId: string
		documentId: string
	}): Promise<{ fileName: string; mimeType: string; contentBase64: string }> {
		const [row] = await db
			.select({
				fileName: enterpriseApplicationDocuments.fileName,
				mimeType: enterpriseApplicationDocuments.mimeType,
				contentBase64: enterpriseApplicationDocuments.contentBase64,
			})
			.from(enterpriseApplicationDocuments)
			.where(
				and(
					eq(enterpriseApplicationDocuments.id, args.documentId),
					eq(enterpriseApplicationDocuments.applicationId, args.applicationId)
				)
			)
			.limit(1)

		if (!row) throw new NotFoundException("Document not found")
		return row
	}
}
