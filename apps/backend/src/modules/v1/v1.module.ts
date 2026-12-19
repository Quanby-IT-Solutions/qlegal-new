import { Module } from "@nestjs/common"

import { AccountSessionsModule } from "./account-sessions/account-sessions.module"
import { AdminModule } from "./admin/admin.module"
import { AppointmentsModule } from "./appointments/appointments.module"
import { AuthProfileModule } from "./auth-profile/auth-profile.module"
import { CertExamModule } from "./cert-exam/cert-exam.module"
import { ChatbotModule } from "./chatbot/chatbot.module"
import { ClientBillingModule } from "./client-billing/client-billing.module"
import { CommissionHearingsModule } from "./commission-hearings/commission-hearings.module"
import { ComplianceAuditModule } from "./compliance-audit/compliance-audit.module"
import { ConsultationLogsModule } from "./consultation-logs/consultation-logs.module"
import { ContentFilterAdminModule } from "./content-filter/content-filter-admin.module"
import { ContractAiModule } from "./contract-ai/contract-ai.module"
// Contract Agent is temporarily disabled on the public branch.
// import { ContractCopilotModule } from "./contract-copilot/contract-copilot.module"
import { DoconchainCreditUsageModule } from "./doconchain-credit-usage/doconchain-credit-usage.module"
import { DoconchainInviteModule } from "./doconchain-invite/doconchain-invite.module"
import { DoconchainWebhooksModule } from "./doconchain-webhooks/doconchain-webhooks.module"
import { DocumentReviewRequestsModule } from "./document-review-requests/document-review-requests.module"
import { EmailMfaModule } from "./email-mfa/email-mfa.module"
import { EmailVerificationModule } from "./email-verification/email-verification.module"
import { EnbAccessModule } from "./enb-access/enb-access.module"
import { EnpClientInviteModule } from "./enp-client-invite/enp-client-invite.module"
import { EnpCommissionApplicationsModule } from "./enp-commission-applications/enp-commission-applications.module"
import { EnpDocumentTypesModule } from "./enp-document-types/enp-document-types.module"
import { EnpPartnerApplicationsModule } from "./enp-partner-applications/enp-partner-applications.module"
import { EnpSavedAddressesModule } from "./enp-saved-addresses/enp-saved-addresses.module"
import { EnterpriseApplicationsModule } from "./enterprise-applications/enterprise-applications.module"
import { EnterpriseIntakeModule } from "./enterprise-intake/enterprise-intake.module"
import { EnterprisePrefilledFormsModule } from "./enterprise-prefilled-forms/enterprise-prefilled-forms.module"
import { EnterprisesModule } from "./enterprises/enterprises.module"
import { EsnappedAccountsModule } from "./esnapped-accounts/esnapped-accounts.module"
import { PaymongoChildAccountsModule } from "./paymongo-child-accounts/paymongo-child-accounts.module"
import { PushSubscriptionsModule } from "./push-subscriptions/push-subscriptions.module"
import { EventsModule } from "./events/events.module"
import { ExternalApiModule } from "./external-api/external-api.module"
import { FilesModule } from "./files/files.module"
import { FirmClientInviteModule } from "./firm-client-invite/firm-client-invite.module"
import { GoogleCalendarModule } from "./google-calendar/google-calendar.module"
import { HealthModule } from "./health/health.module"
import { HomeModule } from "./home/home.module"
import { IntegrationModule } from "./integration/integration.module"
import { LegalTemplatesModule } from "./legal-templates/legal-templates.module"
import { LivekitUsageModule } from "./livekit-usage/livekit-usage.module"
import { MaintenanceModule } from "./maintenance/maintenance.module"
import { MessagesModule } from "./messages/messages.module"
import { NotarioBillingModule } from "./notario-billing/notario-billing.module"
import { NotarizationLogsModule } from "./notarization-logs/notarization-logs.module"
import { NotarizedRevisionsModule } from "./notarized-revisions/notarized-revisions.module"
import { NotificationReadStateModule } from "./notification-read-state/notification-read-state.module"
import { OnboardingPartnersModule } from "./onboarding-partners/onboarding-partners.module"
import { OnboardingModule } from "./onboarding/onboarding.module"
import { PartnerOrdersModule } from "./partner-orders/partner-orders.module"
import { PartnerModule } from "./partner/partner.module"
import { PaymentsModule } from "./payments/payments.module"
import { PkiModule } from "./pki/pki.module"
import { PlatformModulesModule } from "./platform-modules/platform-modules.module"
import { PostpaidModule } from "./postpaid/postpaid.module"
import { PublicProfileModule } from "./public-profile/public-profile.module"
import { QsignDocumentAccessModule } from "./qsign-document-access/qsign-document-access.module"
import { QsignSigningModule } from "./qsign-signing/qsign-signing.module"
import { QuicksignModule } from "./quicksign/quicksign.module"
import { QuoteEinvoiceSyncModule } from "./quote-einvoice/quote-einvoice-sync.module"
import { RegistryModule } from "./registry/registry.module"
import { SalesEventsModule } from "./sales-events/sales-events.module"
import { SalesLeadsModule } from "./sales-leads/sales-leads.module"
import { StaffConsultationsModule } from "./staff-consultations/staff-consultations.module"
import { SecretaryModule } from "./secretary/secretary.module"
import { SessionsModule } from "./sessions/sessions.module"
import { NotarialRecordRequestsModule } from "./notarial-record-requests/notarial-record-requests.module"
import { NotarialRequestsModule } from "./notarial-requests/notarial-requests.module"
import { BatchNotarizationModule } from "./batch-notarization/batch-notarization.module"
import { SignedModule } from "./signed/signed.module"
import { SubOrgAdminInviteModule } from "./sub-org-admin-invite/sub-org-admin-invite.module"
import { SubOrgTokensModule } from "./sub-org-tokens/sub-org-tokens.module"
import { SubOrgsModule } from "./sub-orgs/sub-orgs.module"
import { TokensModule } from "./tokens/tokens.module"
import { VerifyModule } from "./verify/verify.module"
import { VouchersModule } from "./vouchers/vouchers.module"
import { WalletModule } from "./wallet/wallet.module"
import { WarehouseTokensModule } from "./warehouse-tokens/warehouse-tokens.module"

@Module({
	imports: [
		HealthModule,
		GoogleCalendarModule,
		HomeModule,
		IntegrationModule,
		ExternalApiModule,
		NotarioBillingModule,
		PartnerModule,
		SalesLeadsModule,
		SalesEventsModule,
		StaffConsultationsModule,
		EnterpriseApplicationsModule,
		EnterprisesModule,
		EnterprisePrefilledFormsModule,
		SecretaryModule,
		PartnerOrdersModule,
		EnpPartnerApplicationsModule,
		OnboardingPartnersModule,
		AuthProfileModule,
		EmailMfaModule,
		AccountSessionsModule,
		EsnappedAccountsModule,
		PaymongoChildAccountsModule,
		PushSubscriptionsModule,
		EmailVerificationModule,
		OnboardingModule,
		CertExamModule,
		ClientBillingModule,
		PaymentsModule,
		SubOrgsModule,
		AppointmentsModule,
		SessionsModule,
		QuicksignModule,
		QsignSigningModule,
		RegistryModule,
		EnbAccessModule,
		BatchNotarizationModule,
		SignedModule,
		NotarialRecordRequestsModule,
		NotarialRequestsModule,
		MessagesModule,
		MaintenanceModule,
		PlatformModulesModule,
		ContractAiModule,
		// Contract Agent is temporarily disabled on the public branch.
		// ContractCopilotModule,
		ChatbotModule,
		AdminModule,
		DoconchainCreditUsageModule,
		DoconchainInviteModule,
		DoconchainWebhooksModule,
		SubOrgAdminInviteModule,
		FirmClientInviteModule,
		EnpClientInviteModule,
		EnterpriseIntakeModule,
		SubOrgTokensModule,
		VouchersModule,
		WarehouseTokensModule,
		ContentFilterAdminModule,
		ComplianceAuditModule,
		VerifyModule,
		PkiModule,
		QsignDocumentAccessModule,
		PublicProfileModule,
		EventsModule,
		FilesModule,
		DocumentReviewRequestsModule,
		EnpCommissionApplicationsModule,
		CommissionHearingsModule,
		EnpDocumentTypesModule,
		EnpSavedAddressesModule,
		NotificationReadStateModule,
		LegalTemplatesModule,
		LivekitUsageModule,
		ConsultationLogsModule,
		NotarizationLogsModule,
		NotarizedRevisionsModule,
		WalletModule,
		TokensModule,
		PostpaidModule,
		QuoteEinvoiceSyncModule,
	],
})
export class V1Module {}
