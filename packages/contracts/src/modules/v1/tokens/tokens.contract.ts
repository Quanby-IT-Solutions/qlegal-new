import { oc } from "@orpc/contract"

import {
	AdminApprovePostpaidReloadRequestInputSchema,
	AdminApprovePostpaidWaiveRequestInputSchema,
	AdminExportEnpPostpaidStatementInputSchema,
	AdminLiftPostpaidSuspensionInputSchema,
	AdminLiftPostpaidSuspensionResultSchema,
	AdminListEnpPostpaidPeriodsInputSchema,
	AdminListEnpPostpaidUsageInputSchema,
	AdminListPostpaidReloadRequestsInputSchema,
	AdminListPostpaidReloadRequestsResultSchema,
	AdminListPostpaidStatementsInputSchema,
	AdminListPostpaidStatementsResultSchema,
	AdminListPostpaidWaiveRequestsInputSchema,
	AdminListPostpaidWaiveRequestsResultSchema,
	AdminMarkPostpaidStatementPaidInputSchema,
	AdminPostpaidStatementActionInputSchema,
	AdminPostpaidWaiveRequestDetailSchema,
	AdminRejectPostpaidReloadRequestInputSchema,
	AdminRejectPostpaidWaiveRequestInputSchema,
	AdminSetPostpaidCreditLimitInputSchema,
	AdminSetPostpaidCreditLimitResultSchema,
	CreatePostpaidReloadRequestInputSchema,
	CreatePostpaidWaiveRequestInputSchema,
	ExportPostpaidStatementInputSchema,
	ExportPostpaidStatementPdfResultSchema,
	ExportPostpaidStatementResultSchema,
	ListPostpaidStatementsInputSchema,
	ListPostpaidStatementsResultSchema,
	ListPostpaidUsageInputSchema,
	ListPostpaidUsageResultSchema,
	OpenPostpaidReloadRequestSchema,
	PostpaidDefaultCreditLimitSchema,
	PostpaidReloadRequestIdInputSchema,
	PostpaidReloadRequestSchema,
	PostpaidStatementSchema,
	PostpaidSummarySchema,
	PostpaidWaiveRequestIdInputSchema,
	PostpaidWaiveRequestSchema,
} from "./postpaid.schema.js"
import {
	AdminExternalTokenPurchaseSchema,
	AdminListExternalTokenPurchasesInputSchema,
	AdminListExternalTokenPurchasesResultSchema,
	ConfirmExternalTokenPurchaseInputSchema,
	CreateTokenPurchaseInputSchema,
	CreateTokenPurchaseResultSchema,
	ExternalTokenPurchaseProofUrlSchema,
	GetDocumentReviewTokenEstimateInputSchema,
	GetSessionTokenChargePreviewInputSchema,
	GetTokenPurchaseStatusInputSchema,
	OpenExternalTokenPurchaseSchema,
	RejectExternalTokenPurchaseInputSchema,
	SessionTokenChargePreviewSchema,
	SubmitExternalTokenPurchaseProofInputSchema,
	TokenApplyToQuoteInputSchema,
	TokenApplyToQuoteResultSchema,
	TokenBalanceSchema,
	TokenListLedgerInputSchema,
	TokenListLedgerResultSchema,
	TokenPaymentBrandsSchema,
	TokenPurchaseIntentIdSchema,
	TokenPurchaseStatusSchema,
	TokenRemoveFromQuoteInputSchema,
	TokenRemoveFromQuoteResultSchema,
} from "./tokens.schema.js"

export const tokensContract = {
	get: oc
		.route({
			method: "GET",
			path: "/tokens",
			summary: "Get token balance and recent ledger (ENP / Lawyer portal only)",
			tags: ["Tokens"],
		})
		.output(TokenBalanceSchema),

	listLedger: oc
		.route({
			method: "GET",
			path: "/tokens/ledger",
			summary: "List token ledger entries",
			tags: ["Tokens"],
		})
		.input(TokenListLedgerInputSchema)
		.output(TokenListLedgerResultSchema),

	applyToQuote: oc
		.route({
			method: "POST",
			path: "/tokens/apply-to-quote",
			summary: "Apply cancelled-booking token credit toward a booking quote",
			tags: ["Tokens"],
		})
		.input(TokenApplyToQuoteInputSchema)
		.output(TokenApplyToQuoteResultSchema),

	removeFromQuote: oc
		.route({
			method: "POST",
			path: "/tokens/remove-from-quote",
			summary: "Remove cancelled-booking token credit from a booking quote",
			tags: ["Tokens"],
		})
		.input(TokenRemoveFromQuoteInputSchema)
		.output(TokenRemoveFromQuoteResultSchema),

	listPaymentBrands: oc
		.route({
			method: "GET",
			path: "/tokens/payment-brands",
			summary: "List AltPayNet TLPE brands for token purchase",
			tags: ["Tokens"],
		})
		.output(TokenPaymentBrandsSchema),

	purchase: oc
		.route({
			method: "POST",
			path: "/tokens/purchase",
			summary: "Create AltPayNet checkout to buy tokens (₱50 = 1 token)",
			tags: ["Tokens"],
		})
		.input(CreateTokenPurchaseInputSchema)
		.output(CreateTokenPurchaseResultSchema),

	getPurchaseStatus: oc
		.route({
			method: "GET",
			path: "/tokens/purchase/{paymentIntentId}",
			summary: "Get token purchase payment status (optional TLPE sync)",
			tags: ["Tokens"],
		})
		.input(GetTokenPurchaseStatusInputSchema)
		.output(TokenPurchaseStatusSchema),

	getOpenExternalPurchase: oc
		.route({
			method: "GET",
			path: "/tokens/external-purchase/open",
			summary: "ENP's unfinished bank-transfer Qredit purchase, if any",
			tags: ["Tokens"],
		})
		.output(OpenExternalTokenPurchaseSchema),

	submitExternalPurchaseProof: oc
		.route({
			method: "POST",
			path: "/tokens/purchase/{paymentIntentId}/external/proof",
			summary: "ENP submits proof of a bank transfer to Quanby for a Qredit purchase",
			tags: ["Tokens"],
		})
		.input(SubmitExternalTokenPurchaseProofInputSchema)
		.output(TokenPurchaseStatusSchema),

	cancelExternalPurchase: oc
		.route({
			method: "POST",
			path: "/tokens/purchase/{paymentIntentId}/external/cancel",
			summary: "ENP cancels a bank-transfer Qredit purchase that has no proof under review",
			tags: ["Tokens"],
		})
		.input(TokenPurchaseIntentIdSchema)
		.output(TokenPurchaseStatusSchema),

	getExternalPurchaseProofUrl: oc
		.route({
			method: "GET",
			path: "/tokens/purchase/{paymentIntentId}/external/proof",
			summary: "Short-lived URL to view the proof of a bank-transfer Qredit purchase",
			tags: ["Tokens"],
		})
		.input(TokenPurchaseIntentIdSchema)
		.output(ExternalTokenPurchaseProofUrlSchema),

	adminListExternalPurchases: oc
		.route({
			method: "GET",
			path: "/tokens/admin/external-purchases",
			summary: "List Qredit purchases paid by bank transfer to Quanby (super_admin, accounting)",
			tags: ["Tokens"],
		})
		.input(AdminListExternalTokenPurchasesInputSchema)
		.output(AdminListExternalTokenPurchasesResultSchema),

	adminConfirmExternalPurchase: oc
		.route({
			method: "POST",
			path: "/tokens/admin/external-purchases/{paymentIntentId}/confirm",
			summary:
				"Confirm a bank transfer — Qredit credit or pesos toward a postpaid statement (super_admin, accounting)",
			tags: ["Tokens"],
		})
		.input(ConfirmExternalTokenPurchaseInputSchema)
		.output(AdminExternalTokenPurchaseSchema),

	adminRejectExternalPurchase: oc
		.route({
			method: "POST",
			path: "/tokens/admin/external-purchases/{paymentIntentId}/reject",
			summary: "Reject the proof of a bank-transfer Qredit purchase (super_admin, accounting)",
			tags: ["Tokens"],
		})
		.input(RejectExternalTokenPurchaseInputSchema)
		.output(AdminExternalTokenPurchaseSchema),

	getSessionChargePreview: oc
		.route({
			method: "GET",
			path: "/tokens/session-charge/{appointmentId}",
			summary: "Preview ENP session token charge (liveness + documents)",
			tags: ["Tokens"],
		})
		.input(GetSessionTokenChargePreviewInputSchema)
		.output(SessionTokenChargePreviewSchema),

	getDocumentReviewTokenEstimate: oc
		.route({
			method: "GET",
			path: "/tokens/review-request-estimate/{reviewRequestId}",
			summary: "Preview ENP session Qredits from a document review request before appointment",
			tags: ["Tokens"],
		})
		.input(GetDocumentReviewTokenEstimateInputSchema)
		.output(SessionTokenChargePreviewSchema),

	getPostpaidSummary: oc
		.route({
			method: "GET",
			path: "/tokens/postpaid",
			summary: "ENP postpaid state: unbilled usage, open statement, suspension",
			tags: ["Tokens"],
		})
		.output(PostpaidSummarySchema),

	listPostpaidStatements: oc
		.route({
			method: "GET",
			path: "/tokens/postpaid/statements",
			summary: "List the ENP's monthly postpaid statements",
			tags: ["Tokens"],
		})
		.input(ListPostpaidStatementsInputSchema)
		.output(ListPostpaidStatementsResultSchema),

	listPostpaidUsage: oc
		.route({
			method: "GET",
			path: "/tokens/postpaid/usage",
			summary: "Itemized postpaid usage for a statement or the current unbilled period",
			tags: ["Tokens"],
		})
		.input(ListPostpaidUsageInputSchema)
		.output(ListPostpaidUsageResultSchema),

	startPostpaidBankTransfer: oc
		.route({
			method: "POST",
			path: "/tokens/postpaid/statements/{statementId}/bank-transfer",
			summary: "Pay an open postpaid statement by bank transfer to Quanby",
			tags: ["Tokens"],
		})
		.input(ExportPostpaidStatementInputSchema)
		.output(TokenPurchaseStatusSchema),

	exportPostpaidStatement: oc
		.route({
			method: "GET",
			path: "/tokens/postpaid/statements/{statementId}/export",
			summary: "Postpaid Qredit invoice as CSV",
			tags: ["Tokens"],
		})
		.input(ExportPostpaidStatementInputSchema)
		.output(ExportPostpaidStatementResultSchema),

	exportPostpaidStatementPdf: oc
		.route({
			method: "GET",
			path: "/tokens/postpaid/statements/{statementId}/export.pdf",
			summary: "Postpaid Qredit invoice as PDF",
			tags: ["Tokens"],
		})
		.input(ExportPostpaidStatementInputSchema)
		.output(ExportPostpaidStatementPdfResultSchema),

	adminListPostpaidStatements: oc
		.route({
			method: "GET",
			path: "/admin/postpaid/statements",
			summary: "List ENP postpaid billing statements (super_admin, accounting)",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminListPostpaidStatementsInputSchema)
		.output(AdminListPostpaidStatementsResultSchema),

	adminListEnpPostpaidPeriods: oc
		.route({
			method: "GET",
			path: "/admin/postpaid/enp/{userId}/periods",
			summary: "Monthly postpaid periods for one ENP (super_admin, accounting)",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminListEnpPostpaidPeriodsInputSchema)
		.output(ListPostpaidStatementsResultSchema),

	adminListEnpPostpaidUsage: oc
		.route({
			method: "GET",
			path: "/admin/postpaid/enp/{userId}/usage",
			summary: "Itemized postpaid usage for one ENP period (super_admin, accounting)",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminListEnpPostpaidUsageInputSchema)
		.output(ListPostpaidUsageResultSchema),

	adminExportEnpPostpaidStatement: oc
		.route({
			method: "GET",
			path: "/admin/postpaid/enp/{userId}/statements/{statementId}/export",
			summary: "ENP postpaid invoice CSV for accounting (super_admin, accounting)",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminExportEnpPostpaidStatementInputSchema)
		.output(ExportPostpaidStatementResultSchema),

	adminExportEnpPostpaidStatementPdf: oc
		.route({
			method: "GET",
			path: "/admin/postpaid/enp/{userId}/statements/{statementId}/export.pdf",
			summary: "ENP postpaid invoice PDF for accounting (super_admin, accounting)",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminExportEnpPostpaidStatementInputSchema)
		.output(ExportPostpaidStatementPdfResultSchema),

	adminVoidPostpaidStatement: oc
		.route({
			method: "POST",
			path: "/admin/postpaid/statements/{statementId}/void",
			summary: "Super-admin: void a postpaid statement",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminPostpaidStatementActionInputSchema)
		.output(PostpaidStatementSchema),

	adminMarkPostpaidStatementPaid: oc
		.route({
			method: "POST",
			path: "/admin/postpaid/statements/{statementId}/mark-paid",
			summary: "Settle a postpaid statement paid offline (staff with post-paid settle access)",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminMarkPostpaidStatementPaidInputSchema)
		.output(PostpaidStatementSchema),

	adminLiftPostpaidSuspension: oc
		.route({
			method: "POST",
			path: "/admin/postpaid/lift-suspension",
			summary: "Super-admin: restore postpaid billing for a suspended wallet",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminLiftPostpaidSuspensionInputSchema)
		.output(AdminLiftPostpaidSuspensionResultSchema),

	adminSetPostpaidCreditLimit: oc
		.route({
			method: "POST",
			path: "/admin/postpaid/credit-limit",
			summary: "Super-admin: set or reset an ENP wallet's postpaid credit limit",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminSetPostpaidCreditLimitInputSchema)
		.output(AdminSetPostpaidCreditLimitResultSchema),

	adminGetPostpaidDefaultCreditLimit: oc
		.route({
			method: "GET",
			path: "/admin/postpaid/default-credit-limit",
			summary: "Super-admin: platform default postpaid credit limit",
			tags: ["Tokens", "Admin"],
		})
		.output(PostpaidDefaultCreditLimitSchema),

	adminSetPostpaidDefaultCreditLimit: oc
		.route({
			method: "PUT",
			path: "/admin/postpaid/default-credit-limit",
			summary: "Super-admin: set the platform default postpaid credit limit",
			tags: ["Tokens", "Admin"],
		})
		.input(PostpaidDefaultCreditLimitSchema)
		.output(PostpaidDefaultCreditLimitSchema),

	createPostpaidReloadRequest: oc
		.route({
			method: "POST",
			path: "/tokens/postpaid/reload-requests",
			summary: "ENP asks a super admin to raise their postpaid limit",
			tags: ["Tokens"],
		})
		.input(CreatePostpaidReloadRequestInputSchema)
		.output(PostpaidReloadRequestSchema),

	getOpenPostpaidReloadRequest: oc
		.route({
			method: "GET",
			path: "/tokens/postpaid/reload-requests/open",
			summary: "The ENP's pending postpaid reload request, if any",
			tags: ["Tokens"],
		})
		.output(OpenPostpaidReloadRequestSchema),

	cancelPostpaidReloadRequest: oc
		.route({
			method: "POST",
			path: "/tokens/postpaid/reload-requests/{requestId}/cancel",
			summary: "ENP cancels their pending postpaid reload request",
			tags: ["Tokens"],
		})
		.input(PostpaidReloadRequestIdInputSchema)
		.output(PostpaidReloadRequestSchema),

	adminListPostpaidReloadRequests: oc
		.route({
			method: "GET",
			path: "/admin/postpaid/reload-requests",
			summary: "Super-admin: list postpaid reload requests",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminListPostpaidReloadRequestsInputSchema)
		.output(AdminListPostpaidReloadRequestsResultSchema),

	adminApprovePostpaidReloadRequest: oc
		.route({
			method: "POST",
			path: "/admin/postpaid/reload-requests/{requestId}/approve",
			summary: "Super-admin: approve a reload and raise the ENP's postpaid limit",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminApprovePostpaidReloadRequestInputSchema)
		.output(PostpaidReloadRequestSchema),

	adminRejectPostpaidReloadRequest: oc
		.route({
			method: "POST",
			path: "/admin/postpaid/reload-requests/{requestId}/reject",
			summary: "Super-admin: reject a postpaid reload request",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminRejectPostpaidReloadRequestInputSchema)
		.output(PostpaidReloadRequestSchema),

	createPostpaidWaiveRequest: oc
		.route({
			method: "POST",
			path: "/tokens/postpaid/waive-requests",
			summary: "ENP requests a waive of one open postpaid usage row",
			tags: ["Tokens"],
		})
		.input(CreatePostpaidWaiveRequestInputSchema)
		.output(PostpaidWaiveRequestSchema),

	cancelPostpaidWaiveRequest: oc
		.route({
			method: "POST",
			path: "/tokens/postpaid/waive-requests/{requestId}/cancel",
			summary: "ENP cancels their pending postpaid waive request",
			tags: ["Tokens"],
		})
		.input(PostpaidWaiveRequestIdInputSchema)
		.output(PostpaidWaiveRequestSchema),

	adminListPostpaidWaiveRequests: oc
		.route({
			method: "GET",
			path: "/admin/postpaid/waive-requests",
			summary: "Super-admin / accounting: list postpaid waive requests",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminListPostpaidWaiveRequestsInputSchema)
		.output(AdminListPostpaidWaiveRequestsResultSchema),

	adminGetPostpaidWaiveRequestDetail: oc
		.route({
			method: "GET",
			path: "/admin/postpaid/waive-requests/{requestId}",
			summary: "Super-admin / accounting: waive request with appointment session context",
			tags: ["Tokens", "Admin"],
		})
		.input(PostpaidWaiveRequestIdInputSchema)
		.output(AdminPostpaidWaiveRequestDetailSchema),

	adminApprovePostpaidWaiveRequest: oc
		.route({
			method: "POST",
			path: "/admin/postpaid/waive-requests/{requestId}/approve",
			summary:
				"Super-admin / accounting: approve a waive and remove the row from open postpaid debt",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminApprovePostpaidWaiveRequestInputSchema)
		.output(PostpaidWaiveRequestSchema),

	adminRejectPostpaidWaiveRequest: oc
		.route({
			method: "POST",
			path: "/admin/postpaid/waive-requests/{requestId}/reject",
			summary: "Super-admin / accounting: reject a postpaid waive request",
			tags: ["Tokens", "Admin"],
		})
		.input(AdminRejectPostpaidWaiveRequestInputSchema)
		.output(PostpaidWaiveRequestSchema),
}
