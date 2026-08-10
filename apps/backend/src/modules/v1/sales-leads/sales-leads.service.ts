import { Injectable, InternalServerErrorException } from "@nestjs/common"

import { salesLeads } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { type V1Inputs } from "@/config/contract-types"

type CreateSalesLeadInput = V1Inputs["salesLead"]["submit"]

@Injectable()
export class SalesLeadsService {
	async submit({ payload }: { payload: CreateSalesLeadInput }) {
		const phone = payload.phone?.trim() || null
		const helpDetails = payload.helpDetails?.trim() || null

		const [lead] = await db
			.insert(salesLeads)
			.values({
				firstName: payload.firstName.trim(),
				lastName: payload.lastName.trim(),
				companyName: payload.companyName.trim(),
				title: payload.title.trim(),
				email: payload.email.trim().toLowerCase(),
				phone,
				helpTopic: payload.helpTopic,
				helpDetails,
			})
			.returning()

		if (!lead) throw new InternalServerErrorException("Sales lead not created")
		return lead
	}
}
