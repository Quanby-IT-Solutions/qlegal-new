import { oc } from "@orpc/contract"

import {
	AddClientBillingAdjustmentInputSchema,
	ClientBillingAccountDetailSchema,
	ClientBillingAccountIdInputSchema,
	ClientBillingAccountSchema,
	ClientBillingEligibilitySchema,
	ClientBillingPaymentIdInputSchema,
	ClientBillingPaymentProofUrlSchema,
	ClientBillingPaymentSchema,
	ClientBillingStatementDetailSchema,
	ClientBillingStatementIdInputSchema,
	ClientBillingStatementSchema,
	GetClientBillingEligibilityInputSchema,
	GrantClientBillingAccountInputSchema,
	ListClientBillingAccountsInputSchema,
	ListClientBillingAccountsResultSchema,
	ListClientBillingEligibleClientsInputSchema,
	ListClientBillingEligibleClientsResultSchema,
	ListMyClientBillingStatementsInputSchema,
	ListMyClientBillingStatementsResultSchema,
	RecordClientBillingPaymentInputSchema,
	RejectClientBillingPaymentInputSchema,
	SubmitClientBillingPaymentInputSchema,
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
			summary: "ENP: billing account with unbilled charges, statements, and payments",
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
			summary: "ENP: change status, terms, credit limit, or notes",
			tags,
		})
		.input(UpdateClientBillingAccountInputSchema)
		.output(ClientBillingAccountSchema),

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
			summary: "ENP: whether a quote can be billed to this client's account",
			tags,
		})
		.input(GetClientBillingEligibilityInputSchema)
		.output(ClientBillingEligibilitySchema),

	addAdjustment: oc
		.route({
			method: "POST",
			path: "/client-billing/accounts/{accountId}/adjustments",
			summary: "ENP: add a manual charge (positive) or credit (negative) to the next statement",
			tags,
		})
		.input(AddClientBillingAdjustmentInputSchema)
		.output(ClientBillingAccountDetailSchema),

	confirmPayment: oc
		.route({
			method: "POST",
			path: "/client-billing/payments/{paymentId}/confirm",
			summary: "ENP: confirm a client's submitted statement payment",
			tags,
		})
		.input(ClientBillingPaymentIdInputSchema)
		.output(ClientBillingPaymentSchema),

	rejectPayment: oc
		.route({
			method: "POST",
			path: "/client-billing/payments/{paymentId}/reject",
			summary: "ENP: reject a client's submitted statement payment",
			tags,
		})
		.input(RejectClientBillingPaymentInputSchema)
		.output(ClientBillingPaymentSchema),

	recordManualPayment: oc
		.route({
			method: "POST",
			path: "/client-billing/statements/{statementId}/payments",
			summary: "ENP: record a payment received outside QLegal (cash, cheque, transfer)",
			tags,
		})
		.input(RecordClientBillingPaymentInputSchema)
		.output(ClientBillingPaymentSchema),

	voidStatement: oc
		.route({
			method: "POST",
			path: "/client-billing/statements/{statementId}/void",
			summary: "ENP: void a statement with no confirmed payments; its charges return to unbilled",
			tags,
		})
		.input(ClientBillingStatementIdInputSchema)
		.output(ClientBillingStatementSchema),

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
			summary: "Client: my statements of account",
			tags,
		})
		.input(ListMyClientBillingStatementsInputSchema)
		.output(ListMyClientBillingStatementsResultSchema),

	getStatement: oc
		.route({
			method: "GET",
			path: "/client-billing/statements/{statementId}",
			summary: "Statement detail with line items and payments (client or ENP)",
			tags,
		})
		.input(ClientBillingStatementIdInputSchema)
		.output(ClientBillingStatementDetailSchema),

	submitStatementPayment: oc
		.route({
			method: "POST",
			path: "/client-billing/statements/{statementId}/submit-payment",
			summary: "Client: submit proof of a statement payment for the ENP to confirm",
			tags,
		})
		.input(SubmitClientBillingPaymentInputSchema)
		.output(ClientBillingPaymentSchema),

	getPaymentProofUrl: oc
		.route({
			method: "GET",
			path: "/client-billing/payments/{paymentId}/proof-url",
			summary: "Short-lived URL for a statement payment proof (client or ENP)",
			tags,
		})
		.input(ClientBillingPaymentIdInputSchema)
		.output(ClientBillingPaymentProofUrlSchema),
}
