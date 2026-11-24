import { oc } from "@orpc/contract"

import {
	ClientBillingAccountDetailSchema,
	ClientBillingAccountIdInputSchema,
	ClientBillingAccountSchema,
	ClientBillingEligibilitySchema,
	ClientBillingRetainerSchema,
	ClientBillingStatementDetailSchema,
	ClientBillingStatementIdInputSchema,
	EndClientBillingRetainerInputSchema,
	GetClientBillingEligibilityInputSchema,
	GrantClientBillingAccountInputSchema,
	ListAvailableBillingCompaniesInputSchema,
	ListAvailableBillingCompaniesResultSchema,
	ListClientBillingAccountsInputSchema,
	ListClientBillingAccountsResultSchema,
	ListClientBillingEligibleClientsInputSchema,
	ListClientBillingEligibleClientsResultSchema,
	ListMyClientBillingStatementsInputSchema,
	ListMyClientBillingStatementsResultSchema,
	SetClientBillingRetainerInputSchema,
	UpdateClientBillingAccountInputSchema,
	UpdateClientBillingRetainerCoverageInputSchema,
} from "./client-billing.schema.js"

const tags = ["Client billing"]

export const clientBillingContract = {
	listAccounts: oc
		.route({
			method: "GET",
			path: "/client-billing/accounts",
			summary: "ENP: list billing companies (and legacy client accounts)",
			tags,
		})
		.input(ListClientBillingAccountsInputSchema)
		.output(ListClientBillingAccountsResultSchema),

	getAccount: oc
		.route({
			method: "GET",
			path: "/client-billing/accounts/{accountId}",
			summary: "ENP: company billing detail with retainer usage and statements",
			tags,
		})
		.input(ClientBillingAccountIdInputSchema)
		.output(ClientBillingAccountDetailSchema),

	grantAccount: oc
		.route({
			method: "POST",
			path: "/client-billing/accounts",
			summary: "ENP: grant a billing company (or reactivate a closed one with the same name)",
			tags,
		})
		.input(GrantClientBillingAccountInputSchema)
		.output(ClientBillingAccountSchema),

	updateAccount: oc
		.route({
			method: "PATCH",
			path: "/client-billing/accounts/{accountId}",
			summary: "ENP: change status, terms, company name, or notes",
			tags,
		})
		.input(UpdateClientBillingAccountInputSchema)
		.output(ClientBillingAccountSchema),

	setRetainer: oc
		.route({
			method: "POST",
			path: "/client-billing/accounts/{accountId}/retainer",
			summary: "ENP: set the monthly retainer on a billing company",
			tags,
		})
		.input(SetClientBillingRetainerInputSchema)
		.output(ClientBillingRetainerSchema),

	endRetainer: oc
		.route({
			method: "POST",
			path: "/client-billing/accounts/{accountId}/retainer/end",
			summary: "ENP: end the active retainer. Later months are not billed.",
			tags,
		})
		.input(EndClientBillingRetainerInputSchema)
		.output(ClientBillingRetainerSchema),

	updateRetainerCoverage: oc
		.route({
			method: "PATCH",
			path: "/client-billing/accounts/{accountId}/retainer/coverage",
			summary: "ENP: update what the active retainer covers (without replacing it)",
			tags,
		})
		.input(UpdateClientBillingRetainerCoverageInputSchema)
		.output(ClientBillingRetainerSchema),

	listEligibleClients: oc
		.route({
			method: "GET",
			path: "/client-billing/eligible-clients",
			summary: "ENP: clients they have served (legacy picker; grants use company name)",
			tags,
		})
		.input(ListClientBillingEligibleClientsInputSchema)
		.output(ListClientBillingEligibleClientsResultSchema),

	getClientEligibility: oc
		.route({
			method: "GET",
			path: "/client-billing/eligibility/{clientUserId}",
			summary: "Legacy: per-client eligibility (prefer listAvailableCompanies)",
			tags,
		})
		.input(GetClientBillingEligibilityInputSchema)
		.output(ClientBillingEligibilitySchema),

	listAvailableCompanies: oc
		.route({
			method: "GET",
			path: "/client-billing/available-companies",
			summary: "ENP: active companies with a monthly retainer for billing-arrangement quotes",
			tags,
		})
		.input(ListAvailableBillingCompaniesInputSchema)
		.output(ListAvailableBillingCompaniesResultSchema),

	listMyAccounts: oc
		.route({
			method: "GET",
			path: "/client-billing/me/accounts",
			summary: "Client: legacy billing accounts ENPs granted to me",
			tags,
		})
		.output(ListClientBillingAccountsResultSchema),

	listMyStatements: oc
		.route({
			method: "GET",
			path: "/client-billing/me/statements",
			summary: "Client: my billing statements. Nothing is due on the platform.",
			tags,
		})
		.input(ListMyClientBillingStatementsInputSchema)
		.output(ListMyClientBillingStatementsResultSchema),

	getStatement: oc
		.route({
			method: "GET",
			path: "/client-billing/statements/{statementId}",
			summary: "Statement of outside arrangement fees (client or ENP). Platform amount due is ₱0.",
			tags,
		})
		.input(ClientBillingStatementIdInputSchema)
		.output(ClientBillingStatementDetailSchema),

	listFirmAccounts: oc
		.route({
			method: "GET",
			path: "/client-billing/firm/accounts",
			summary: "Firm admin: list firm-shared billing companies",
			tags,
		})
		.input(ListClientBillingAccountsInputSchema)
		.output(ListClientBillingAccountsResultSchema),

	getFirmAccount: oc
		.route({
			method: "GET",
			path: "/client-billing/firm/accounts/{accountId}",
			summary: "Firm admin: firm-shared company billing detail",
			tags,
		})
		.input(ClientBillingAccountIdInputSchema)
		.output(ClientBillingAccountDetailSchema),

	grantFirmAccount: oc
		.route({
			method: "POST",
			path: "/client-billing/firm/accounts",
			summary: "Firm admin: grant a firm-shared billing company",
			tags,
		})
		.input(GrantClientBillingAccountInputSchema)
		.output(ClientBillingAccountSchema),

	updateFirmAccount: oc
		.route({
			method: "PATCH",
			path: "/client-billing/firm/accounts/{accountId}",
			summary: "Firm admin: change status, terms, company name, or notes",
			tags,
		})
		.input(UpdateClientBillingAccountInputSchema)
		.output(ClientBillingAccountSchema),

	setFirmRetainer: oc
		.route({
			method: "POST",
			path: "/client-billing/firm/accounts/{accountId}/retainer",
			summary: "Firm admin: set the monthly retainer on a firm-shared billing company",
			tags,
		})
		.input(SetClientBillingRetainerInputSchema)
		.output(ClientBillingRetainerSchema),

	endFirmRetainer: oc
		.route({
			method: "POST",
			path: "/client-billing/firm/accounts/{accountId}/retainer/end",
			summary: "Firm admin: end the active retainer on a firm-shared company",
			tags,
		})
		.input(EndClientBillingRetainerInputSchema)
		.output(ClientBillingRetainerSchema),

	updateFirmRetainerCoverage: oc
		.route({
			method: "PATCH",
			path: "/client-billing/firm/accounts/{accountId}/retainer/coverage",
			summary: "Firm admin: update what the active firm retainer covers",
			tags,
		})
		.input(UpdateClientBillingRetainerCoverageInputSchema)
		.output(ClientBillingRetainerSchema),
}
