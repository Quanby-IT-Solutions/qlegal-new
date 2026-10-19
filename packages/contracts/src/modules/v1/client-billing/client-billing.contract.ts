import { oc } from "@orpc/contract"

import {
	ClientBillingAccountDetailSchema,
	ClientBillingAccountIdInputSchema,
	ClientBillingAccountSchema,
	ClientBillingEligibilitySchema,
	ClientBillingStatementDetailSchema,
	ClientBillingStatementIdInputSchema,
	EndClientBillingRetainerInputSchema,
	GetClientBillingEligibilityInputSchema,
	GrantClientBillingAccountInputSchema,
	ListClientBillingAccountsInputSchema,
	ListClientBillingAccountsResultSchema,
	ListClientBillingEligibleClientsInputSchema,
	ListClientBillingEligibleClientsResultSchema,
	ListMyClientBillingStatementsInputSchema,
	ListMyClientBillingStatementsResultSchema,
	SetClientBillingRetainerInputSchema,
	ClientBillingRetainerSchema,
	UpdateClientBillingAccountInputSchema,
} from "./client-billing.schema.js"

const tags = ["Client billing"]

export const clientBillingContract = {
	listAccounts: oc
		.route({
			method: "GET",
			path: "/client-billing/accounts",
			summary: "ENP: list client billing accounts",
			tags,
		})
		.input(ListClientBillingAccountsInputSchema)
		.output(ListClientBillingAccountsResultSchema),

	getAccount: oc
		.route({
			method: "GET",
			path: "/client-billing/accounts/{accountId}",
			summary: "ENP: billing account with unbilled outside fees and statements",
			tags,
		})
		.input(ClientBillingAccountIdInputSchema)
		.output(ClientBillingAccountDetailSchema),

	grantAccount: oc
		.route({
			method: "POST",
			path: "/client-billing/accounts",
			summary: "ENP: grant a client a billing account (or reactivate a closed one)",
			tags,
		})
		.input(GrantClientBillingAccountInputSchema)
		.output(ClientBillingAccountSchema),

	updateAccount: oc
		.route({
			method: "PATCH",
			path: "/client-billing/accounts/{accountId}",
			summary: "ENP: change status, terms, or notes",
			tags,
		})
		.input(UpdateClientBillingAccountInputSchema)
		.output(ClientBillingAccountSchema),

	setRetainer: oc
		.route({
			method: "POST",
			path: "/client-billing/accounts/{accountId}/retainer",
			summary: "ENP: set the monthly retainer on a billing account",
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

	listEligibleClients: oc
		.route({
			method: "GET",
			path: "/client-billing/eligible-clients",
			summary: "ENP: clients they have served, for granting a billing account",
			tags,
		})
		.input(ListClientBillingEligibleClientsInputSchema)
		.output(ListClientBillingEligibleClientsResultSchema),

	getClientEligibility: oc
		.route({
			method: "GET",
			path: "/client-billing/eligibility/{clientUserId}",
			summary: "ENP: whether a quote can use this client's billing arrangement",
			tags,
		})
		.input(GetClientBillingEligibilityInputSchema)
		.output(ClientBillingEligibilitySchema),

	listMyAccounts: oc
		.route({
			method: "GET",
			path: "/client-billing/me/accounts",
			summary: "Client: billing accounts ENPs have granted me",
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
}
