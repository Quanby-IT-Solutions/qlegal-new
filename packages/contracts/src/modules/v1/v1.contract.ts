import { oc } from "@orpc/contract"

import { accountSessionsContract } from "./account-sessions/account-sessions.contract.js"
import { adminContract } from "./admin/admin.contract.js"
import { appointmentsContract } from "./appointments/appointments.contract.js"
import { authProfileContract } from "./auth-profile/auth-profile.contract.js"
import { certExamContract } from "./cert-exam/cert-exam.contract.js"
import { chatbotContract } from "./chatbot/chatbot.contract.js"
import { clientBillingContract } from "./client-billing/client-billing.contract.js"
import { commissionHearingsContract } from "./commission-hearings/commission-hearings.contract.js"
import { complianceAuditContract } from "./compliance-audit/compliance-audit.contract.js"
import { consultationLogsContract } from "./consultation-logs/consultation-logs.schema.js"
import { contentFilterContract } from "./content-filter/content-filter.contract.js"
import { contractAiContract } from "./contract-ai/contract-ai.contract.js"
import { contractCopilotContract } from "./contract-copilot/contract-copilot.contract.js"
import { doconchainCreditUsageContract } from "./doconchain-credit-usage/doconchain-credit-usage.contract.js"
import { doconchainInviteContract } from "./doconchain-invite/doconchain-invite.contract.js"
import { documentReviewRequestsContract } from "./document-review-requests/document-review-requests.contract.js"
import { emailMfaContract } from "./email-mfa/email-mfa.contract.js"
import { emailVerificationContract } from "./email-verification/email-verification.contract.js"
import { enbAccessContract } from "./enb-access/enb-access.contract.js"
import { enpClientInviteContract } from "./enp-client-invite/enp-client-invite.contract.js"
import { enpCommissionApplicationsContract } from "./enp-commission-applications/enp-commission-applications.contract.js"
import { enpDocumentTypesContract } from "./enp-document-types/enp-document-types.contract.js"
import { enpPartnerApplicationContract } from "./enp-partner-applications/enp-partner-applications.contract.js"
import { enpSavedAddressesContract } from "./enp-saved-addresses/enp-saved-addresses.contract.js"
import { enterpriseApplicationContract } from "./enterprise-applications/enterprise-applications.contract.js"
import { enterpriseIntakeContract } from "./enterprise-intake/enterprise-intake.contract.js"
import { enterprisePrefilledFormsContract } from "./enterprise-prefilled-forms/enterprise-prefilled-forms.contract.js"
import { enterprisesContract } from "./enterprises/enterprises.contract.js"
import { esnappedAccountContract } from "./esnapped/esnapped-account.contract.js"
import { v1Example } from "./examples/v1.example.js"
import { externalApiContract } from "./external-api/external-api.contract.js"
import { firmClientInviteContract } from "./firm-client-invite/firm-client-invite.contract.js"
import { googleCalendarContract } from "./google-calendar/google-calendar.contract.js"
import { healthContract } from "./health/health.contract.js"
import { homeContract } from "./home/home.contract.js"
import { ienAttestationContract } from "./ien-attestation/ien-attestation.contract.js"
import { integrationContract } from "./integration/integration.contract.js"
import { legalTemplatesContract } from "./legal-templates/legal-templates.contract.js"
import { livekitUsageContract } from "./livekit-usage/livekit-usage.contract.js"
import { maintenanceContract } from "./maintenance/maintenance.contract.js"
import { messagesContract } from "./messages/messages.contract.js"
import { notarioBillingContract } from "./notario-billing/notario-billing.contract.js"
import { notarizationLogsContract } from "./notarization-logs/notarization-logs.contract.js"
import { notarizedRevisionsContract } from "./notarized-revisions/notarized-revisions.contract.js"
import { notificationReadStateContract } from "./notification-read-state/notification-read-state.contract.js"
import { onboardingPartnersContract } from "./onboarding-partners/onboarding-partners.contract.js"
import { onboardingContract } from "./onboarding/onboarding.contract.js"
import { partnerOrderContract } from "./partner-orders/partner-orders.contract.js"
import {
	partnerLinkConsentContract,
	partnerLinkingContract,
} from "./partner/partner-linking.contract.js"
import { partnerConnectContract, partnerContract } from "./partner/partner.contract.js"
import { paymentsContract } from "./payments/payments.contract.js"
import { paymongoChildAccountContract } from "./paymongo/paymongo-child-account.contract.js"
import { pushSubscriptionContract } from "./push/push-subscription.contract.js"
import { platformModulesContract } from "./platform-modules/platform-modules.contract.js"
import { publicProfileContract } from "./public-profile/public-profile.contract.js"
import { qsignSigningContract } from "./qsign-signing/qsign-signing.contract.js"
import { quicksignContract } from "./quicksign/quicksign.contract.js"
import { registryContract } from "./registry/registry.contract.js"
import { salesEventContract } from "./sales-events/sales-events.contract.js"
import { salesLeadContract } from "./sales-leads/sales-leads.contract.js"
import { secretaryContract } from "./secretary/secretary.contract.js"
import { staffConsultationsContract } from "./staff-consultations/staff-consultations.contract.js"
import { sessionsContract } from "./sessions/sessions.contract.js"
import { notarialRecordRequestsContract } from "./notarial-record-requests/notarial-record-requests.contract.js"
import { notarialRequestsContract } from "./notarial-requests/notarial-requests.contract.js"
import { signedContract } from "./signed/signed.contract.js"
import { subOrgAdminInviteContract } from "./sub-org-admin-invite/sub-org-admin-invite.contract.js"
import { subOrgTokensContract } from "./sub-org-tokens/sub-org-tokens.contract.js"
import { subOrgsContract } from "./sub-orgs/sub-orgs.contract.js"
import { tokensContract } from "./tokens/tokens.contract.js"
import { verifyContract } from "./verify/verify.contract.js"
import { vouchersContract } from "./vouchers/vouchers.contract.js"
import { walletContract } from "./wallet/wallet.contract.js"
import { warehouseTokensContract } from "./warehouse-tokens/warehouse-tokens.contract.js"

/**
 * V1 contract router (versioned paths: /v1/*)
 * Assembles all v1 feature contracts and applies the /v1 prefix
 */
export type V1Contract = {
	health: typeof healthContract
	googleCalendar: typeof googleCalendarContract
	home: typeof homeContract
	example: typeof v1Example
	salesLead: typeof salesLeadContract
	salesEvent: typeof salesEventContract
	staffConsultations: typeof staffConsultationsContract
	enterpriseApplication: typeof enterpriseApplicationContract
	enterprise: typeof enterprisesContract
	enterprisePrefilledForms: typeof enterprisePrefilledFormsContract
	secretary: typeof secretaryContract
	partnerOrder: typeof partnerOrderContract
	enpPartnerApplication: typeof enpPartnerApplicationContract
	onboardingPartners: typeof onboardingPartnersContract
	maintenance: typeof maintenanceContract
	platformModules: typeof platformModulesContract
	authProfile: typeof authProfileContract
	emailMfa: typeof emailMfaContract
	accountSessions: typeof accountSessionsContract
	emailVerification: typeof emailVerificationContract
	onboarding: typeof onboardingContract
	certExam: typeof certExamContract
	clientBilling: typeof clientBillingContract
	payment: typeof paymentsContract
	subOrg: typeof subOrgsContract
	appointment: typeof appointmentsContract
	ienAttestation: typeof ienAttestationContract
	session: typeof sessionsContract
	quicksign: typeof quicksignContract
	qsignSigning: typeof qsignSigningContract
	registry: typeof registryContract
	enbAccess: typeof enbAccessContract
	signed: typeof signedContract
	notarialRecordRequests: typeof notarialRecordRequestsContract
	notarialRequests: typeof notarialRequestsContract
	message: typeof messagesContract
	contractAi: typeof contractAiContract
	contractCopilot: typeof contractCopilotContract
	chatbot: typeof chatbotContract
	admin: typeof adminContract
	doconchainCreditUsage: typeof doconchainCreditUsageContract
	doconchainInvite: typeof doconchainInviteContract
	subOrgAdminInvite: typeof subOrgAdminInviteContract
	firmClientInvite: typeof firmClientInviteContract
	enpClientInvite: typeof enpClientInviteContract
	enterpriseIntake: typeof enterpriseIntakeContract
	subOrgTokens: typeof subOrgTokensContract
	warehouseTokens: typeof warehouseTokensContract
	contentFilter: typeof contentFilterContract
	complianceAudit: typeof complianceAuditContract
	verify: typeof verifyContract
	publicProfile: typeof publicProfileContract
	documentReviewRequest: typeof documentReviewRequestsContract
	enpCommissionApplication: typeof enpCommissionApplicationsContract
	commissionHearing: typeof commissionHearingsContract
	enpDocumentType: typeof enpDocumentTypesContract
	enpSavedAddress: typeof enpSavedAddressesContract
	notificationReadState: typeof notificationReadStateContract
	integration: typeof integrationContract
	externalApi: typeof externalApiContract
	partnerLinking: typeof partnerLinkingContract
	partnerLinkConsent: typeof partnerLinkConsentContract
	partner: typeof partnerContract
	partnerConnect: typeof partnerConnectContract
	legalTemplates: typeof legalTemplatesContract
	livekitUsage: typeof livekitUsageContract
	consultationLogs: typeof consultationLogsContract
	notarizationLogs: typeof notarizationLogsContract
	notarizedRevisions: typeof notarizedRevisionsContract
	notarioBilling: typeof notarioBillingContract
	wallet: typeof walletContract
	tokens: typeof tokensContract
	vouchers: typeof vouchersContract
	esnappedAccount: typeof esnappedAccountContract
	paymongoChildAccount: typeof paymongoChildAccountContract
	pushSubscription: typeof pushSubscriptionContract
}

export const v1Contract: V1Contract = oc.prefix("/v1").router(
	oc.router({
		health: healthContract,
		googleCalendar: googleCalendarContract,
		home: homeContract,
		example: v1Example,
		salesLead: salesLeadContract,
		salesEvent: salesEventContract,
		staffConsultations: staffConsultationsContract,
		enterpriseApplication: enterpriseApplicationContract,
		enterprise: enterprisesContract,
		enterprisePrefilledForms: enterprisePrefilledFormsContract,
		secretary: secretaryContract,
		partnerOrder: partnerOrderContract,
		enpPartnerApplication: enpPartnerApplicationContract,
		onboardingPartners: onboardingPartnersContract,
		maintenance: maintenanceContract,
		platformModules: platformModulesContract,
		authProfile: authProfileContract,
		emailMfa: emailMfaContract,
		accountSessions: accountSessionsContract,
		emailVerification: emailVerificationContract,
		onboarding: onboardingContract,
		certExam: certExamContract,
		clientBilling: clientBillingContract,
		payment: paymentsContract,
		subOrg: subOrgsContract,
		appointment: appointmentsContract,
		ienAttestation: ienAttestationContract,
		session: sessionsContract,
		quicksign: quicksignContract,
		qsignSigning: qsignSigningContract,
		registry: registryContract,
		enbAccess: enbAccessContract,
		signed: signedContract,
		notarialRecordRequests: notarialRecordRequestsContract,
		notarialRequests: notarialRequestsContract,
		message: messagesContract,
		contractAi: contractAiContract,
		contractCopilot: contractCopilotContract,
		chatbot: chatbotContract,
		admin: adminContract,
		doconchainCreditUsage: doconchainCreditUsageContract,
		doconchainInvite: doconchainInviteContract,
		subOrgAdminInvite: subOrgAdminInviteContract,
		firmClientInvite: firmClientInviteContract,
		enpClientInvite: enpClientInviteContract,
		enterpriseIntake: enterpriseIntakeContract,
		subOrgTokens: subOrgTokensContract,
		warehouseTokens: warehouseTokensContract,
		contentFilter: contentFilterContract,
		complianceAudit: complianceAuditContract,
		verify: verifyContract,
		publicProfile: publicProfileContract,
		documentReviewRequest: documentReviewRequestsContract,
		enpCommissionApplication: enpCommissionApplicationsContract,
		commissionHearing: commissionHearingsContract,
		enpDocumentType: enpDocumentTypesContract,
		enpSavedAddress: enpSavedAddressesContract,
		notificationReadState: notificationReadStateContract,
		integration: integrationContract,
		externalApi: externalApiContract,
		partnerLinking: partnerLinkingContract,
		partnerLinkConsent: partnerLinkConsentContract,
		partner: partnerContract,
		partnerConnect: partnerConnectContract,
		legalTemplates: legalTemplatesContract,
		livekitUsage: livekitUsageContract,
		consultationLogs: consultationLogsContract,
		notarizationLogs: notarizationLogsContract,
		notarizedRevisions: notarizedRevisionsContract,
		notarioBilling: notarioBillingContract,
		wallet: walletContract,
		tokens: tokensContract,
		vouchers: vouchersContract,
		esnappedAccount: esnappedAccountContract,
		paymongoChildAccount: paymongoChildAccountContract,
		pushSubscription: pushSubscriptionContract,
	})
) as unknown as V1Contract
