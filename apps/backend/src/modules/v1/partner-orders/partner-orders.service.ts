import { Injectable, InternalServerErrorException } from "@nestjs/common"

import { partnerOrders } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { type V1Inputs } from "@/config/contract-types"

type CreatePartnerOrderInput = V1Inputs["partnerOrder"]["submit"]

@Injectable()
export class PartnerOrdersService {
	async submit({ payload }: { payload: CreatePartnerOrderInput }) {
		const [order] = await db
			.insert(partnerOrders)
			.values({
				fullLegalBusinessName: payload.fullLegalBusinessName.trim(),
				businessType: payload.businessType,
				businessTypeOther:
					payload.businessType === "other" ? payload.businessTypeOther.trim() || null : null,
				address: payload.address.trim(),
				authorizedRepresentative: payload.authorizedRepresentative.trim(),
				email: payload.email.trim().toLowerCase(),
				mobile: payload.mobile.trim(),
				effectiveDate: payload.effectiveDate.trim(),
				initialTerm: payload.initialTerm,
				initialTermOther:
					payload.initialTerm === "other" ? payload.initialTermOther.trim() || null : null,
				includeWhiteLabel: payload.includeWhiteLabel,
				whiteLabelPreferredDomain: payload.includeWhiteLabel
					? payload.whiteLabelPreferredDomain.trim() || null
					: null,
				whiteLabelDomainManagement: payload.includeWhiteLabel
					? (payload.whiteLabelDomainManagement ?? null)
					: null,
				whiteLabelServiceDescription: payload.includeWhiteLabel
					? payload.whiteLabelServiceDescription.trim() || null
					: null,
				includeApiIntegration: payload.includeApiIntegration,
				apiSystemForIntegration: payload.includeApiIntegration
					? payload.apiSystemForIntegration.trim() || null
					: null,
				apiHostingType: payload.includeApiIntegration
					? (payload.apiHostingType ?? null)
					: null,
				apiPreferredDomain: payload.includeApiIntegration
					? payload.apiPreferredDomain.trim() || null
					: null,
				apiDomainManagement: payload.includeApiIntegration
					? (payload.apiDomainManagement ?? null)
					: null,
				apiServiceDescription: payload.includeApiIntegration
					? payload.apiServiceDescription.trim() || null
					: null,
			})
			.returning()

		if (!order) throw new InternalServerErrorException("Partner order not created")
		return order
	}
}
