import {
	BadRequestException,
	Injectable,
	InternalServerErrorException,
	NotFoundException,
} from "@nestjs/common"
import { and, eq, inArray, isNull, lt } from "drizzle-orm"

import {
	ENTERPRISE_APPLICATION_DOCUMENT_TYPES,
	type CreateEnterpriseApplicationInput,
	type EnterpriseApplication,
	type EnterpriseApplicationDocumentType,
	type EnterpriseApplicationDocumentUploadResult,
} from "@repo/contracts"
import { enterpriseApplicationDocuments, enterpriseApplications, salesLeads } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024
const STAGING_TTL_MS = 24 * 60 * 60 * 1000
const ENTERPRISE_APP_MARKER = "[Enterprise trial application]"

function splitName(fullName: string): { firstName: string; lastName: string } {
	const parts = fullName.trim().split(/\s+/).filter(Boolean)
	if (parts.length === 0) return { firstName: "Unknown", lastName: "Signatory" }
	if (parts.length === 1) return { firstName: parts[0]!, lastName: parts[0]! }
	return { firstName: parts[0]!, lastName: parts.slice(1).join(" ") }
}

@Injectable()
export class EnterpriseApplicationsService {
	async uploadDocument(args: {
		documentType: EnterpriseApplicationDocumentType
		file: Express.Multer.File
	}): Promise<EnterpriseApplicationDocumentUploadResult> {
		const mime = args.file.mimetype?.toLowerCase() ?? ""
		if (mime !== "application/pdf") {
			throw new BadRequestException("Documents must be PDF files")
		}
		if (args.file.size <= 0 || args.file.size > MAX_DOCUMENT_BYTES) {
			throw new BadRequestException("Each PDF must be between 1 byte and 8MB")
		}

		const contentBase64 = args.file.buffer.toString("base64")
		const expiresAt = new Date(Date.now() + STAGING_TTL_MS)

		const [row] = await db
			.insert(enterpriseApplicationDocuments)
			.values({
				applicationId: null,
				documentType: args.documentType,
				fileName: args.file.originalname?.trim() || `${args.documentType}.pdf`,
				mimeType: "application/pdf",
				sizeBytes: args.file.size,
				contentBase64,
				expiresAt,
			})
			.returning({
				id: enterpriseApplicationDocuments.id,
				documentType: enterpriseApplicationDocuments.documentType,
				fileName: enterpriseApplicationDocuments.fileName,
				mimeType: enterpriseApplicationDocuments.mimeType,
				sizeBytes: enterpriseApplicationDocuments.sizeBytes,
			})

		if (!row) throw new InternalServerErrorException("Document upload failed")

		return {
			stagingId: row.id,
			documentType: row.documentType,
			fileName: row.fileName,
			mimeType: row.mimeType,
			sizeBytes: row.sizeBytes,
		}
	}

	async submit(payload: CreateEnterpriseApplicationInput): Promise<{
		id: string
		salesLeadId: number | null
	}> {
		await this.purgeExpiredStagingDocuments()

		const stagingIds = ENTERPRISE_APPLICATION_DOCUMENT_TYPES.map(
			type => payload.documentStagingIds[type]
		)
		const uniqueIds = new Set(stagingIds)
		if (uniqueIds.size !== ENTERPRISE_APPLICATION_DOCUMENT_TYPES.length) {
			throw new BadRequestException("Each mandatory document must be a distinct upload")
		}

		const staged = await db
			.select({
				id: enterpriseApplicationDocuments.id,
				documentType: enterpriseApplicationDocuments.documentType,
				applicationId: enterpriseApplicationDocuments.applicationId,
				expiresAt: enterpriseApplicationDocuments.expiresAt,
			})
			.from(enterpriseApplicationDocuments)
			.where(
				and(
					isNull(enterpriseApplicationDocuments.applicationId),
					inArray(enterpriseApplicationDocuments.id, [...uniqueIds])
				)
			)

		if (staged.length !== ENTERPRISE_APPLICATION_DOCUMENT_TYPES.length) {
			throw new BadRequestException(
				"One or more uploaded documents expired or were not found. Please re-upload."
			)
		}

		for (const doc of staged) {
			const expectedType = Object.entries(payload.documentStagingIds).find(
				([, id]) => id === doc.id
			)?.[0]
			if (expectedType && doc.documentType !== expectedType) {
				throw new BadRequestException(
					`Document type mismatch for ${expectedType.replace(/_/g, " ")}`
				)
			}
			if (doc.expiresAt && doc.expiresAt.getTime() < Date.now()) {
				throw new BadRequestException("One or more uploaded documents expired. Please re-upload.")
			}
		}

		const { firstName, lastName } = splitName(payload.signatoryFullName)
		const helpDetails = [
			ENTERPRISE_APP_MARKER,
			`TIN: ${payload.tin} (${payload.taxRegistrationType.toUpperCase()})`,
			`SEC/DTI: ${payload.secDtiRegistrationNumber}`,
			`Website: ${payload.primaryCorporateWebsite?.trim() || "—"}`,
			`Domains: ${payload.whitelistedEmailDomains}`,
			`Volume: ${payload.estimatedMonthlyVolume}`,
			`Deployment: ${payload.deploymentMethods.join(", ")}`,
			`In-house legal: ${payload.inHouseLegalTeamStatus}`,
		].join("\n")

		const result = await db.transaction(async tx => {
			const [lead] = await tx
				.insert(salesLeads)
				.values({
					firstName,
					lastName,
					companyName: payload.registeredCorporateName.trim(),
					title: payload.signatoryCorporateTitle.trim(),
					email: payload.signatoryEmail.trim().toLowerCase(),
					phone: payload.signatoryPhone.trim(),
					helpTopic: "enterprise",
					helpDetails,
				})
				.returning({ id: salesLeads.id })

			if (!lead) throw new InternalServerErrorException("Sales lead not created")

			const [app] = await tx
				.insert(enterpriseApplications)
				.values({
					salesLeadId: lead.id,
					registeredCorporateName: payload.registeredCorporateName.trim(),
					tradeDbaName: payload.tradeDbaName?.trim() || null,
					secDtiRegistrationNumber: payload.secDtiRegistrationNumber.trim(),
					tin: payload.tin.trim(),
					taxRegistrationType: payload.taxRegistrationType,
					registeredHeadOfficeAddress: payload.registeredHeadOfficeAddress.trim(),
					primaryCorporateWebsite: payload.primaryCorporateWebsite?.trim() || "",
					whitelistedEmailDomains: payload.whitelistedEmailDomains.trim(),
					signatoryFullName: payload.signatoryFullName.trim(),
					signatoryCorporateTitle: payload.signatoryCorporateTitle.trim(),
					signatoryEmail: payload.signatoryEmail.trim().toLowerCase(),
					signatoryPhone: payload.signatoryPhone.trim(),
					signatoryIdTypeAndNumber: payload.signatoryIdTypeAndNumber.trim(),
					adminFullName: payload.adminFullName.trim(),
					adminCorporateTitle: payload.adminCorporateTitle.trim(),
					adminEmail: payload.adminEmail.trim().toLowerCase(),
					adminPhone: payload.adminPhone.trim(),
					primaryObjective: payload.primaryObjective.trim(),
					estimatedMonthlyVolume: payload.estimatedMonthlyVolume.trim(),
					deploymentMethodsJson: payload.deploymentMethods,
					inHouseLegalTeamStatus: payload.inHouseLegalTeamStatus,
					trainingScheduleOption: payload.trainingScheduleOption,
					standardSlotTuesday: payload.standardSlotTuesday,
					standardSlotThursday: payload.standardSlotThursday,
					standardSlotSaturday: payload.standardSlotSaturday,
					customSchedule1: payload.customSchedule1?.trim() || null,
					customSchedule2: payload.customSchedule2?.trim() || null,
					customSchedule3: payload.customSchedule3?.trim() || null,
					approximateAttendees: payload.approximateAttendees.trim(),
					signatureDataUrl: payload.signatureDataUrl,
					signatoryPrintedName: payload.signatoryPrintedName.trim(),
					designatedCorporateTitle: payload.designatedCorporateTitle.trim(),
					signedAtDate: payload.signedAtDate.trim(),
					acceptedTermsAt: new Date(),
				})
				.returning({ id: enterpriseApplications.id })

			if (!app) throw new InternalServerErrorException("Enterprise application not created")

			for (const type of ENTERPRISE_APPLICATION_DOCUMENT_TYPES) {
				const stagingId = payload.documentStagingIds[type]
				await tx
					.update(enterpriseApplicationDocuments)
					.set({
						applicationId: app.id,
						expiresAt: null,
					})
					.where(
						and(
							eq(enterpriseApplicationDocuments.id, stagingId),
							isNull(enterpriseApplicationDocuments.applicationId)
						)
					)
			}

			return { id: app.id, salesLeadId: lead.id }
		})

		return result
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

	private async purgeExpiredStagingDocuments() {
		await db
			.delete(enterpriseApplicationDocuments)
			.where(
				and(
					isNull(enterpriseApplicationDocuments.applicationId),
					lt(enterpriseApplicationDocuments.expiresAt, new Date())
				)
			)
	}
}
