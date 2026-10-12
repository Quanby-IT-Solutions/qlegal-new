import { Injectable, Logger } from "@nestjs/common"
import { and, desc, eq, isNull, sql } from "drizzle-orm"

import { TOKEN_PHP_PER_TOKEN } from "@repo/contracts"
import { enpProfiles, enterpriseApplications, subOrgs, users } from "@repo/db/schema"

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
	normalizeBillerooPhoneE164,
	shouldUseFirmBillerooCompany,
	splitBillerooDisplayName,
} from "./billeroo-mapping"
import { billerooPurchaseRequest } from "./billeroo-purchase-request"
import { billerooConfigured } from "./billeroo.client"

export type EnsuredQuoteBillerooCompany = EnsuredBillerooCompany & {
	owner: "enp" | "firm"
	firmSubOrgId: string | null
}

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

type FirmAdminContact = {
	email: string
	firstName: string
	lastName: string
	phoneE164: string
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

	/**
	 * Firm-admin Restock: always use the firm merchant (`sub_orgs`).
	 * Invoice contact = logged-in admin (email/name from `users`; phone from ENP profile
	 * or matching enterprise_applications.adminPhone).
	 */
	async ensureCompanyForFirmRestock(
		adminUserId: string,
		firmSubOrgId: string
	): Promise<EnsuredBillerooCompany> {
		const contact = await this.loadFirmAdminContact(adminUserId)
		return this.ensureFirmCompanyForRestock(adminUserId, firmSubOrgId.trim(), contact)
	}

	/**
	 * Company that collects a client quote paid through an e-Snapped e-invoice (AltPayNet
	 * "Case 2"). Firm-workspace quote by a firm member → firm company; otherwise the ENP's own.
	 * Same codes as Qredit purchases. When Billeroo is not configured, codes are allocated
	 * locally and the remote upsert is skipped.
	 */
	async ensureCompanyForQuote(
		enpUserId: string,
		workspaceSubOrgId: string | null | undefined
	): Promise<EnsuredQuoteBillerooCompany> {
		const buyer = await this.loadBuyerProfile(enpUserId)
		const workspaceId = workspaceSubOrgId?.trim() || null
		let firmSubOrgId: string | null = null
		if (
			workspaceId &&
			(buyer.enpFirmSubOrgId === workspaceId || buyer.enpSubOrgId === workspaceId)
		) {
			const [org] = await db
				.select({ kind: subOrgs.kind })
				.from(subOrgs)
				.where(and(eq(subOrgs.id, workspaceId), isNull(subOrgs.deletedAt)))
				.limit(1)
			if (org?.kind === "firm") firmSubOrgId = workspaceId
		}

		if (!billerooConfigured()) {
			return this.localCompanyForQuote(enpUserId, buyer, firmSubOrgId)
		}
		// Quote e-invoices are issued by e-Snapped; the Billeroo company code is only a reference,
		// so a failed Billeroo upsert must not block sending the quote.
		const company = firmSubOrgId
			? await this.ensureFirmCompany(enpUserId, firmSubOrgId, buyer, { tolerateUpsertFailure: true })
			: await this.ensureEnpCompany(enpUserId, buyer, { tolerateUpsertFailure: true })
		const isFirm =
			Boolean(firmSubOrgId) &&
			company.companyCode === allocateBillerooFirmCompanyCode(firmSubOrgId!)
		return {
			...company,
			owner: isFirm ? "firm" : "enp",
			firmSubOrgId: isFirm ? firmSubOrgId : null,
		}
	}

	private async localCompanyForQuote(
		enpUserId: string,
		buyer: BuyerProfile,
		firmSubOrgId: string | null
	): Promise<EnsuredQuoteBillerooCompany> {
		if (firmSubOrgId) {
			const [firm] = await db
				.select({ name: subOrgs.name, code: subOrgs.billerooCompanyCode })
				.from(subOrgs)
				.where(eq(subOrgs.id, firmSubOrgId))
				.limit(1)
			const companyCode = allocateBillerooFirmCompanyCode(firmSubOrgId)
			if (firm && firm.code !== companyCode) {
				await db
					.update(subOrgs)
					.set({
						billerooCompanyCode: companyCode,
						billerooCompanySyncedAt: null,
						updatedAt: new Date(),
					})
					.where(eq(subOrgs.id, firmSubOrgId))
			}
			return {
				companyCode,
				companyName: firm?.name.trim() || "Firm",
				...this.buyerContactFields(buyer),
				owner: "firm",
				firmSubOrgId,
			}
		}
		const companyCode = allocateBillerooCompanyCode(enpUserId)
		if (buyer.enpBillerooCompanyCode !== companyCode) {
			await db
				.update(enpProfiles)
				.set({
					billerooCompanyCode: companyCode,
					billerooCompanySyncedAt: null,
					updatedAt: new Date(),
				})
				.where(eq(enpProfiles.userId, enpUserId))
		}
		return {
			companyCode,
			companyName: billerooEnpDisplayName(buyer.firstName, buyer.lastName),
			...this.buyerContactFields(buyer),
			owner: "enp",
			firmSubOrgId: null,
		}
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

	/** Firm-admin contact for restock invoices (does not require an ENP profile). */
	private async loadFirmAdminContact(adminUserId: string): Promise<FirmAdminContact> {
		const [userRow] = await db
			.select({
				email: users.email,
				name: users.name,
				userPhoneE164: users.phoneE164,
				enpPhoneE164: enpProfiles.phoneE164,
			})
			.from(users)
			.leftJoin(enpProfiles, eq(enpProfiles.userId, users.id))
			.where(eq(users.id, adminUserId))
			.limit(1)

		if (!userRow) {
			throw new Error("User not found")
		}
		const email = userRow.email?.trim()
		if (!email) {
			throw new Error("Email is required for Billeroo restock")
		}

		const { firstName, lastName } = splitBillerooDisplayName(userRow.name ?? "")

		let phoneE164 =
			normalizeBillerooPhoneE164(userRow.userPhoneE164?.trim() ?? "") ||
			normalizeBillerooPhoneE164(userRow.enpPhoneE164?.trim() ?? "")
		if (!phoneE164) {
			const [appRow] = await db
				.select({ adminPhone: enterpriseApplications.adminPhone })
				.from(enterpriseApplications)
				.where(sql`lower(${enterpriseApplications.adminEmail}) = ${email.toLowerCase()}`)
				.orderBy(desc(enterpriseApplications.createdAt))
				.limit(1)
			phoneE164 = normalizeBillerooPhoneE164(appRow?.adminPhone?.trim() ?? "")
		}

		if (!phoneE164) {
			throw new Error(
				"A phone number is required for Billeroo restock. Save a phone number on your Profile page, then try again."
			)
		}

		return { email, firstName, lastName, phoneE164 }
	}

	private buyerContactFields(buyer: {
		email: string
		firstName: string
		lastName: string
		phoneE164: string
	}): Pick<EnsuredBillerooCompany, "email" | "firstName" | "lastName" | "contact" | "phoneE164"> {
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
		buyer: BuyerProfile,
		opts: { tolerateUpsertFailure?: boolean } = {}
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
			if (
				opts.tolerateUpsertFailure ||
				(isAllocatedEnpBillerooCompanyCode(buyer.enpBillerooCompanyCode) && !needsAllocate)
			) {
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
		buyer: BuyerProfile,
		opts: { tolerateUpsertFailure?: boolean } = {}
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
			return this.ensureEnpCompany(userId, buyer, opts)
		}

		const expectedCode = allocateBillerooFirmCompanyCode(firmSubOrgId)
		const storedCode = firm.billerooCompanyCode?.trim() || null
		const needsAllocate = storedCode !== expectedCode
		// Both paths land on `expectedCode` — `needsAllocate` is exactly "the stored code is not it",
		// so when it is false the stored code already equals it. Non-null, as the type requires.
		const companyCode = expectedCode
		if (needsAllocate) {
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
			if (
				opts.tolerateUpsertFailure ||
				(isAllocatedFirmBillerooCompanyCode(firm.billerooCompanyCode) && !needsAllocate)
			) {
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

	/**
	 * Firm restock path: firm merchant only (no ENP fallback). Contact = firm admin.
	 */
	private async ensureFirmCompanyForRestock(
		adminUserId: string,
		firmSubOrgId: string,
		contact: FirmAdminContact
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
			throw new Error("Firm sub-organization not found for Billeroo restock")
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
			companyCode: companyCode!,
			companyName,
			...this.buyerContactFields(contact),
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
					code: companyCode!,
					email: contact.email,
					name: companyName,
					status: 1,
				},
			])
		} catch (e) {
			const msg = e instanceof Error ? e.message : String(e)
			if (isAllocatedFirmBillerooCompanyCode(firm.billerooCompanyCode) && !needsAllocate) {
				this.log.warn(
					`Billeroo company upsert failed for firm ${firmSubOrgId}; continuing with local company: ${msg}`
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
			`Billeroo company upserted for firm ${firmSubOrgId} (admin ${adminUserId}) code=${companyCode} name=${companyName}`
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
