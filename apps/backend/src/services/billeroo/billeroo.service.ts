import { Injectable, Logger } from "@nestjs/common"
import { and, eq, isNull } from "drizzle-orm"

import { TOKEN_PHP_PER_TOKEN } from "@repo/contracts"
import { enpProfiles, subOrgs, users } from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import type { ActiveWorkspace } from "@/common/session/qlegal-session.types"

import { billerooUpsertCompanies } from "./billeroo-company"
import {
	allocateBillerooCompanyCode,
	allocateBillerooFirmCompanyCode,
	billerooContactFromPhoneE164,
	billerooEnpDisplayName,
	billerooMerchantReferenceFromIntentId,
	isAllocatedEnpBillerooCompanyCode,
	isAllocatedFirmBillerooCompanyCode,
	shouldUseFirmBillerooCompany,
} from "./billeroo-mapping"
import { billerooPurchaseRequest } from "./billeroo-purchase-request"
import { billerooConfigured } from "./billeroo.client"

export type EnsuredBillerooCompany = {
	companyCode: string
	companyName: string
	email: string
	firstName: string
	lastName: string
	contact: string
	phoneE164: string
}

export type BillerooPurchaseForTokenIntent = {
	invoiceReference: string
	companyCode: string
	voucherCount: number
	voucherFee: number
	totalAmount: number
	merchantReference: string
}

export type EnsureBillerooCompanyOpts = {
	activeContext?: ActiveWorkspace | null
	activeSubOrgId?: string | null
}

type BuyerProfile = {
	email: string
	firstName: string
	lastName: string
	phoneE164: string
	enpSubOrgId: string
	enpFirmSubOrgId: string | null
	enpBillerooCompanyCode: string | null
	enpBillerooCompanySyncedAt: Date | null
}

@Injectable()
export class BillerooService {
	private readonly log = new Logger(BillerooService.name)

	isConfigured(): boolean {
		return billerooConfigured()
	}

	/**
	 * Allocate (if needed) and upsert Billeroo company for a Qredit purchase.
	 * Firm workspace + firm membership → firm merchant (`sub_orgs`, name = firm name).
	 * Otherwise → per-ENP merchant (`enp_profiles`, name = ENP display name).
	 * Invoice contact always uses the buying ENP email/phone/names.
	 */
	async ensureCompanyForEnp(
		userId: string,
		opts: EnsureBillerooCompanyOpts = {}
	): Promise<EnsuredBillerooCompany> {
		const buyer = await this.loadBuyerProfile(userId)
		const useFirm = shouldUseFirmBillerooCompany({
			activeContext: opts.activeContext,
			activeSubOrgId: opts.activeSubOrgId,
			enpFirmSubOrgId: buyer.enpFirmSubOrgId,
			enpSubOrgId: buyer.enpSubOrgId,
		})

		if (useFirm && opts.activeSubOrgId?.trim()) {
			return this.ensureFirmCompany(userId, opts.activeSubOrgId.trim(), buyer)
		}
		return this.ensureEnpCompany(userId, buyer)
	}

	private async loadBuyerProfile(userId: string): Promise<BuyerProfile> {
		const [row] = await db
			.select({
				email: users.email,
				firstName: enpProfiles.firstName,
				lastName: enpProfiles.lastName,
				phoneE164: enpProfiles.phoneE164,
				enpSubOrgId: enpProfiles.subOrgId,
				enpFirmSubOrgId: enpProfiles.firmSubOrgId,
				enpBillerooCompanyCode: enpProfiles.billerooCompanyCode,
				enpBillerooCompanySyncedAt: enpProfiles.billerooCompanySyncedAt,
			})
			.from(enpProfiles)
			.innerJoin(users, eq(users.id, enpProfiles.userId))
			.where(eq(enpProfiles.userId, userId))
			.limit(1)

		if (!row) {
			throw new Error("ENP profile not found")
		}
		if (!row.email?.trim()) {
			throw new Error("Email is required for Billeroo purchase")
		}
		const phone = row.phoneE164?.trim()
		if (!phone) {
			throw new Error("Phone number is required for Billeroo Qredit purchase")
		}

		return {
			email: row.email.trim(),
			firstName: row.firstName.trim() || "ENP",
			lastName: row.lastName.trim() || "User",
			phoneE164: phone,
			enpSubOrgId: row.enpSubOrgId,
			enpFirmSubOrgId: row.enpFirmSubOrgId,
			enpBillerooCompanyCode: row.enpBillerooCompanyCode?.trim() || null,
			enpBillerooCompanySyncedAt: row.enpBillerooCompanySyncedAt,
		}
	}

	private buyerContactFields(buyer: BuyerProfile): Pick<
		EnsuredBillerooCompany,
		"email" | "firstName" | "lastName" | "contact" | "phoneE164"
	> {
		return {
			email: buyer.email,
			firstName: buyer.firstName,
			lastName: buyer.lastName,
			contact: billerooContactFromPhoneE164(buyer.phoneE164),
			phoneE164: buyer.phoneE164,
		}
	}

	private async ensureEnpCompany(
		userId: string,
		buyer: BuyerProfile
	): Promise<EnsuredBillerooCompany> {
		const expectedCode = allocateBillerooCompanyCode(userId)
		let companyCode = buyer.enpBillerooCompanyCode
		const needsAllocate = companyCode !== expectedCode
		if (needsAllocate) {
			companyCode = expectedCode
			await db
				.update(enpProfiles)
				.set({
					billerooCompanyCode: companyCode,
					/** Force re-PUT with real code + ENP display name (drop test stubs like ABC). */
					billerooCompanySyncedAt: null,
					updatedAt: new Date(),
				})
				.where(eq(enpProfiles.userId, userId))
			buyer = { ...buyer, enpBillerooCompanyCode: companyCode, enpBillerooCompanySyncedAt: null }
		}

		const companyName = billerooEnpDisplayName(buyer.firstName, buyer.lastName)
		const localCompany: EnsuredBillerooCompany = {
			companyCode: companyCode!,
			companyName,
			...this.buyerContactFields(buyer),
		}

		if (buyer.enpBillerooCompanySyncedAt) {
			this.log.log(
				`Billeroo company already synced for ENP ${userId} code=${companyCode} — skipping PUT`
			)
			return localCompany
		}

		try {
			await billerooUpsertCompanies([
				{
					code: companyCode!,
					email: buyer.email,
					name: companyName,
					status: 1,
				},
			])
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (isAllocatedEnpBillerooCompanyCode(buyer.enpBillerooCompanyCode) && !needsAllocate) {
				this.log.warn(
					`Billeroo company upsert failed for ENP ${userId} code=${companyCode}; continuing with local company: ${msg}`
				)
				return localCompany
			}
			throw e
		}

		await db
			.update(enpProfiles)
			.set({ billerooCompanySyncedAt: new Date(), updatedAt: new Date() })
			.where(eq(enpProfiles.userId, userId))

		this.log.log(
			`Billeroo company upserted for ENP ${userId} code=${companyCode} name=${companyName}`
		)
		return localCompany
	}

	private async ensureFirmCompany(
		userId: string,
		firmSubOrgId: string,
		buyer: BuyerProfile
	): Promise<EnsuredBillerooCompany> {
		const [firm] = await db
			.select({
				id: subOrgs.id,
				name: subOrgs.name,
				kind: subOrgs.kind,
				billerooCompanyCode: subOrgs.billerooCompanyCode,
				billerooCompanySyncedAt: subOrgs.billerooCompanySyncedAt,
			})
			.from(subOrgs)
			.where(and(eq(subOrgs.id, firmSubOrgId), isNull(subOrgs.deletedAt)))
			.limit(1)

		if (!firm || firm.kind !== "firm") {
			this.log.warn(
				`Billeroo firm company fallback to ENP for user=${userId}: firm ${firmSubOrgId} missing or not firm`
			)
			return this.ensureEnpCompany(userId, buyer)
		}

		const expectedCode = allocateBillerooFirmCompanyCode(firmSubOrgId)
		let companyCode = firm.billerooCompanyCode?.trim() || null
		const needsAllocate = companyCode !== expectedCode
		if (needsAllocate) {
			companyCode = expectedCode
			await db
				.update(subOrgs)
				.set({
					billerooCompanyCode: companyCode,
					billerooCompanySyncedAt: null,
					updatedAt: new Date(),
				})
				.where(eq(subOrgs.id, firmSubOrgId))
		}

		const companyName = firm.name.trim() || "Firm"
		const localCompany: EnsuredBillerooCompany = {
			companyCode,
			companyName,
			...this.buyerContactFields(buyer),
		}

		if (!needsAllocate && firm.billerooCompanySyncedAt) {
			this.log.log(
				`Billeroo company already synced for firm ${firmSubOrgId} code=${companyCode} — skipping PUT`
			)
			return localCompany
		}

		try {
			await billerooUpsertCompanies([
				{
					code: companyCode,
					email: buyer.email,
					name: companyName,
					status: 1,
				},
			])
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (isAllocatedFirmBillerooCompanyCode(firm.billerooCompanyCode) && !needsAllocate) {
				this.log.warn(
					`Billeroo company upsert failed for firm ${firmSubOrgId} code=${companyCode}; continuing with local company: ${msg}`
				)
				return localCompany
			}
			throw e
		}

		await db
			.update(subOrgs)
			.set({ billerooCompanySyncedAt: new Date(), updatedAt: new Date() })
			.where(eq(subOrgs.id, firmSubOrgId))

		this.log.log(
			`Billeroo company upserted for firm ${firmSubOrgId} (buyer ENP ${userId}) code=${companyCode} name=${companyName}`
		)
		return localCompany
	}

	async createPurchaseRequestForTokenIntent(input: {
		company: EnsuredBillerooCompany
		paymentIntentId: string
		amountPhp: number
		tokensToCredit: number
	}): Promise<BillerooPurchaseForTokenIntent> {
		const voucherFee = TOKEN_PHP_PER_TOKEN
		const voucherCount = input.tokensToCredit
		const totalAmount = input.amountPhp

		const merchantReference = billerooMerchantReferenceFromIntentId(input.paymentIntentId)

		const data = await billerooPurchaseRequest({
			companyCode: input.company.companyCode,
			companyName: input.company.companyName,
			contact: input.company.contact,
			email: input.company.email,
			firstName: input.company.firstName,
			lastName: input.company.lastName,
			reference: merchantReference,
			totalAmount,
			voucherCount,
			voucherFee,
		})

		const invoiceReference = data.reference.trim()
		if (!invoiceReference) {
			throw new Error("Billeroo purchase-request returned empty invoice reference")
		}

		this.log.log(
			`Billeroo purchase-request ok intent=${input.paymentIntentId} merchantRef=${merchantReference} invoice=${invoiceReference} count=${voucherCount}`
		)

		return {
			invoiceReference,
			companyCode: input.company.companyCode,
			voucherCount,
			voucherFee,
			totalAmount,
			merchantReference: data.merchantReference?.trim() || merchantReference,
		}
	}
}
