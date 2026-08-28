import { BadRequestException, Injectable, InternalServerErrorException } from "@nestjs/common"

import { enpPartnerApplications } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { type V1Inputs } from "@/config/contract-types"
import { OnboardingPartnersService } from "@/modules/v1/onboarding-partners/onboarding-partners.service"

type CreateEnpPartnerApplicationInput = V1Inputs["enpPartnerApplication"]["submit"]

@Injectable()
export class EnpPartnerApplicationsService {
	constructor(private readonly onboardingPartners: OnboardingPartnersService) {}

	async submit({ payload }: { payload: CreateEnpPartnerApplicationInput }) {
		const slugOrId = payload.onboardingPartnerId?.trim() || payload.onboardingPartnerSlug?.trim()
		if (!slugOrId) {
			throw new BadRequestException("Partner group is required")
		}
		const partner = await this.onboardingPartners.findActiveBySlugOrId(slugOrId)
		if (!partner) {
			throw new BadRequestException(`Unknown or inactive onboarding partner: ${slugOrId}`)
		}

		const [application] = await db
			.insert(enpPartnerApplications)
			.values({
				fullName: payload.fullName.trim(),
				commissionName: payload.commissionName.trim(),
				dateOfBirth: payload.dateOfBirth.trim(),
				mobileNumber: payload.mobileNumber.trim(),
				email: payload.email.trim().toLowerCase(),
				residentialAddress: payload.residentialAddress.trim(),
				rollNumber: payload.rollNumber.trim(),
				ibpChapter: payload.ibpChapter.trim(),
				ibpMembershipNo: payload.ibpMembershipNo.trim(),
				ptrNo: payload.ptrNo.trim(),
				mcleComplianceNo: payload.mcleComplianceNo.trim(),
				lawOffice: payload.lawOffice.trim(),
				lawOfficeAddress: payload.lawOfficeAddress.trim(),
				yearsInPractice: payload.yearsInPractice.trim(),
				commissionedNotary: payload.commissionedNotary,
				electronicNotaryStatus: payload.electronicNotaryStatus,
				notarialCommissionNo: payload.notarialCommissionNo.trim() || null,
				commissionDateIssued: payload.commissionDateIssued.trim() || null,
				commissionValidUntil: payload.commissionValidUntil.trim() || null,
				affiliatedWithEnf: payload.affiliatedWithEnf,
				enfName: payload.affiliatedWithEnf === "yes" ? payload.enfName.trim() || null : null,
				enfAccreditation:
					payload.affiliatedWithEnf === "yes" ? payload.enfAccreditation.trim() || null : null,
				onboardingPartnerId: partner.id,
				hasElectronicSeal: payload.hasElectronicSeal,
				serviceCoverageJson: payload.serviceCoverage,
				availabilityJson: payload.availability,
				interestsJson: payload.interests,
				interestOther: payload.interests.includes("other")
					? payload.interestOther.trim() || null
					: null,
				clientCoverageJson: payload.clientCoverage,
				clientCoverageOther: payload.clientCoverage.includes("other")
					? payload.clientCoverageOther.trim() || null
					: null,
				documentsJson: payload.documents,
				documentsOther: payload.documents.includes("other")
					? payload.documentsOther.trim() || null
					: null,
				applicantFullName: payload.applicantFullName.trim(),
				signature: payload.signature.trim(),
				declarationDate: payload.declarationDate.trim(),
				acceptedDeclaration: payload.acceptedDeclaration,
			})
			.returning()

		if (!application) {
			throw new InternalServerErrorException("ENP partner application not created")
		}

		return this.toApplication(application, {
			slug: partner.slug,
			displayName: partner.displayName,
		})
	}

	private toApplication(
		row: typeof enpPartnerApplications.$inferSelect,
		partner?: { slug: string; displayName: string } | null
	) {
		return {
			id: row.id,
			fullName: row.fullName,
			commissionName: row.commissionName,
			dateOfBirth: row.dateOfBirth,
			mobileNumber: row.mobileNumber,
			email: row.email,
			residentialAddress: row.residentialAddress,
			rollNumber: row.rollNumber,
			ibpChapter: row.ibpChapter,
			ibpMembershipNo: row.ibpMembershipNo,
			ptrNo: row.ptrNo,
			mcleComplianceNo: row.mcleComplianceNo,
			lawOffice: row.lawOffice,
			lawOfficeAddress: row.lawOfficeAddress,
			yearsInPractice: row.yearsInPractice,
			commissionedNotary: row.commissionedNotary,
			electronicNotaryStatus: row.electronicNotaryStatus,
			notarialCommissionNo: row.notarialCommissionNo ?? "",
			commissionDateIssued: row.commissionDateIssued ?? "",
			commissionValidUntil: row.commissionValidUntil ?? "",
			affiliatedWithEnf: row.affiliatedWithEnf,
			enfName: row.enfName ?? "",
			enfAccreditation: row.enfAccreditation ?? "",
			onboardingPartnerId: row.onboardingPartnerId ?? undefined,
			onboardingPartnerSlug: partner?.slug ?? "",
			onboardingPartnerDisplayName: partner?.displayName ?? null,
			hasElectronicSeal: row.hasElectronicSeal,
			serviceCoverage: row.serviceCoverageJson,
			availability: row.availabilityJson,
			interests: row.interestsJson,
			interestOther: row.interestOther ?? "",
			clientCoverage: row.clientCoverageJson,
			clientCoverageOther: row.clientCoverageOther ?? "",
			documents: row.documentsJson,
			documentsOther: row.documentsOther ?? "",
			applicantFullName: row.applicantFullName,
			signature: row.signature,
			declarationDate: row.declarationDate,
			acceptedDeclaration: row.acceptedDeclaration,
			status: row.status,
			createdAt: row.createdAt,
			updatedAt: row.updatedAt,
		}
	}
}
