import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/presence_client.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_screen.dart';
import 'package:mobile/features/delivery/presentation/screens/scan_document_code_screen.dart';
import 'package:mobile/features/request/data/enp_client_invite.dart';
import 'package:mobile/features/request/presentation/screens/enp_client_invite_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/security_notice/security_notice_barrel.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/features/onboarding/presentation/screens/camera_permission_screens.dart';
import 'package:mobile/features/onboarding/presentation/screens/id_capture_screen.dart';
import 'package:mobile/features/onboarding/domain/accepted_id.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_intro_screen.dart';
import 'package:mobile/features/ops/domain/operational_state.dart';
import 'package:mobile/features/ops/presentation/screens/feature_gate.dart';
import 'package:mobile/features/ops/presentation/screens/maintenance_screen.dart';
import 'package:mobile/features/ops/presentation/screens/operational_gate.dart';
import 'package:mobile/features/settings/presentation/screens/appearance_screen.dart';
import 'package:mobile/features/payment/domain/external_payment.dart';
import 'package:mobile/features/payment/presentation/screens/external_payment_route.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/fee_breakdown.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_screen.dart';
import 'package:mobile/features/settings/data/legal_content.dart';
import 'package:mobile/features/settings/domain/legal_document.dart';
import 'package:mobile/features/settings/presentation/screens/language_screen.dart';
import 'package:mobile/features/settings/presentation/screens/legal_document_screen.dart';
import 'package:mobile/features/settings/presentation/screens/legal_screen.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/presentation/screens/terms_acceptance_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/notification_preferences_screen.dart';
import 'package:mobile/features/settings/presentation/screens/profile_screen.dart';
import 'package:mobile/features/settings/presentation/screens/settings_screen.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/features/help/presentation/screens/support_ticket_screen.dart';

import 'notario_screen_entry.dart';
import 'notario_shell_fixture.dart';

const SupportContact _support = SupportContact(
  hotline: '(02) 8888 1234',
  hours: 'Mon-Fri 8AM-5PM',
);

List<NotarioScreenEntry> notarioSettingsStateScreens(
  SharedPreferences preferences,
) => <NotarioScreenEntry>[
  _entry(
    'settings',
    '51-settings-main-final.png',
    (_) => ProviderScope(
      overrides: [sharedPreferencesProvider.overrideWithValue(preferences)],
      child: SettingsScreen(
        onOpenProfile: () {},
        releaseVersion: '1.0.0',
        releaseBuild: '42',
        accountName: 'Juan Dela Cruz',
        accountEmail: 'juan@example.ph',
        isVerified: true,
        onBack: _noop,
        onAppearance: _noop,
        onLanguage: _noop,
        onNotifications: _noop,
        onLegal: _noop,
        onContact: _noop,
        onSignOut: _noop,
        onVerifyIdentity: _noop,
        hapticEnabled: true,
        soundEnabled: true,
        onHapticChanged: _ignoreBool,
        onSoundChanged: _ignoreBool,
      ),
    ),
  ),
  _entry(
    'settingsAppearance',
    '52-settings-appearance-final.png',
    (_) => AppearanceScreen(
      selected: ThemeMode.light,
      onSelect: _ignoreTheme,
      onBack: _noop,
    ),
  ),
  _entry(
    'settingsLanguage',
    '53-settings-language-final.png',
    (_) => LanguageScreen(
      locales: AppLocale.selectable,
      selected: AppLocale.english,
      onSelect: _ignoreLocale,
      onBack: _noop,
      nameOf: _localeName,
    ),
  ),
  _entry(
    'settingsNotifications',
    '54-settings-notifications-final.png',
    (_) => NotificationPreferencesScreen(
      preferences: const NotificationPreferences(
        quietHours: QuietHours.nightly,
      ),
      onCategoryChanged: _ignoreCategory,
      onQuietHoursChanged: _ignoreQuietHours,
      onOverrideChanged: _ignoreBool,
      onBack: _noop,
    ),
  ),
  _entry(
    'onboarding_id_capture',
    '55-state-camera-permission-denied-final.png',
    (_) => CameraDeniedScreen(onOpenSettings: _openSettings, onBack: _noop),
  ),
  _entry(
    'onboarding_id_capture',
    '56-state-id-capture-rejected-final.png',
    (_) => IdCaptureScreen(
      side: IdCaptureSide.front,
      onCapture: _noop,
      onBack: _noop,
      rejection: IdRejectionReason.blurry,
    ),
  ),
  _entry(
    'home',
    '57-state-loading-final.png',
    (context) => _homeState(QLoadingView.standard(context)),
  ),
  _entry(
    'home',
    '58-state-error-final.png',
    (_) => _homeState(
      QErrorView(failure: FailureMapper.of(FailureKind.server), onRetry: _noop),
    ),
  ),
  _entry(
    'home',
    '59-state-connection-required-final.png',
    (_) => _homeState(QConnectionRequiredView(onRetry: _retryConnection)),
  ),
  _entry(
    'home',
    '60-state-timeout-warning-final.png',
    (_) => _homeState(QTimeoutWarning(onExtend: _noop)),
  ),
  _entry(
    'home',
    '61-state-timeout-expired-final.png',
    (_) => _homeState(
      QTimeoutExpiredView(
        resumeLabel: 'Continue where I left off',
        onResume: _noop,
      ),
    ),
  ),
  _entry(
    'request_payment',
    '62-state-feature-unavailable-final.png',
    (_) => ProviderScope(
      overrides: [
        isFeatureEnabledProvider(FeatureFlag.payments).overrideWithValue(false),
      ],
      child: FeatureGate(
        flag: FeatureFlag.payments,
        onGetHelp: _noop,
        child: const Text('Payment'),
      ),
    ),
  ),
  _entry(
    'home',
    '63-state-maintenance-final.png',
    (_) => MaintenanceScreen(contact: _support, onRetry: _noop, onCall: _noop),
  ),
  _entry(
    'onboarding_identity_intro',
    '64-state-security-notice-final.png',
    (_) => IdentityIntroScreen(
      noticeVersion: 'Privacy notice v1.0',
      acceptedIds: const <AcceptedId>[
        AcceptedId(label: 'Philippine passport', art: AcceptedIdArt.passport),
        AcceptedId(label: 'UMID'),
      ],
      onConsent: _ignoreString,
      onBack: _noop,
      onLearnMoreAboutSecurity: _noop,
    ),
  ),
  _entry(
    'onboarding_identity_intro',
    '65-state-security-explainer-final.png',
    (_) => SecurityExplainerPage(
      content: const SecurityExplainerContent.awaitingCopyDeck(),
      onBack: _noop,
      backLabel: 'Back',
    ),
  ),
  // FR-SET-05 — the legal documents. Appended rather than filed beside the other settings
  // screens: the pack's filenames are position-numbered, so inserting at 56 would renumber
  // every screen after it and invalidate a reference pack that is already approved.
  _entry(
    'settingsLegal',
    '66-settings-legal-final.png',
    (_) => LegalScreen(
      documents: legalDocuments,
      onOpen: _ignoreDocument,
      onBack: _noop,
    ),
  ),
  _entry(
    'settingsLegalDocument',
    '67-settings-legal-document-final.png',
    (_) => LegalDocumentScreen(document: termsOfUse, onBack: _noop),
  ),
  // NPR-2 — the question the request wizard now asks first, and the length a consultation
  // is priced by. Appended rather than filed with the other wizard frames (29–34) for the
  // reason recorded above: the pack's filenames are position-numbered.
  _entry(
    'request_wizard',
    '68-request-purpose-step-final.png',
    (_) => _consultationWizard(RequestStep.purpose, const RequestDraft()),
  ),
  _entry(
    'request_wizard',
    '69-request-consultation-length-final.png',
    // CON-22: a consultation asks its length on the time step.
    (_) => _consultationWizard(
      RequestStep.time,
      const RequestDraft(
        purpose: AppointmentPurpose.consultation,
        consultationDurationMinutes: 60,
        mode: SessionMode.remote,
        clientRecordingRequested: false,
      ),
    ),
  ),
  // The camera, and where a notary's invite QR lands once it is read. Appended rather
  // than filed beside the request frames for the reason recorded above: the pack's
  // filenames are position-numbered.
  _entry(
    'scan',
    '70-scan-qr-final.png',
    (_) => ScanDocumentCodeScreen(
      onCode: _ignoreString,
      onEnpClientInvite: _ignoreString,
      onTypeInstead: _noop,
      onBack: _noop,
      // A still frame where the viewfinder goes. The real `MobileScanner` needs platform
      // channels this pack has none of, and the frame is what the layout is judged on.
      previewBuilder: (BuildContext context) =>
          const ColoredBox(color: Color(0xFF1B1B1F), child: SizedBox.expand()),
    ),
  ),
  _entry(
    'enpClientInvite',
    '71-enp-client-invite-final.png',
    (_) => EnpClientInviteScreen(
      invite: const ResolvedEnpClientInvite(
        outcome: EnpClientInviteOutcome.ready,
        enpId: 'enp-1',
        enpDisplayName: 'Atty. Maria Santos',
      ),
      onContinue: _ignoreEnpClientInvite,
      onFindNotary: _noop,
      onRetry: _noop,
    ),
  ),
  // SET-2 — the client's profile. Beyond the approved 65-screen pack, which has none:
  // Settings (#50) was described as showing "the user's profile and verification status",
  // and a card is not a profile.
  _entry(
    'settingsProfile',
    '72-settings-profile-final.png',
    (_) => ProfileScreen(
      profile: _packProfile,
      onVerifyIdentity: _noop,
      onBack: _noop,
    ),
  ),
  // PAL-111 — the email code step for a signed-in user: the Verify email screen without
  // "Change email" or "Verify later", which only the sign-up flow has.
  _entry(
    'confirm_email',
    '73-confirm-email-final.png',
    (_) => VerifyEmailScreen(
      email: 'juan@example.ph',
      verifier: _PackEmailVerifier(),
      onVerified: _noop,
      onBack: _noop,
      onOpenEmailApp: _openSettings,
      clock: () => DateTime.utc(2026, 10, 13, 9),
    ),
  ),
  // IEN-2: the in-person sign page with the presence gate open, the state a signer
  // reaches after the statement, today's check, the location and the capture.
  _entry(
    'ien_sign',
    '74-ien-sign-final.png',
    (_) => IenSignScreen(
      state: const IenSignState(
        phase: IenSignPhase.ready,
        documentFileId: 'file-1',
        attestation: SignerAttestation(
          required_: true,
          role: 'principal',
          text:
              'I will sign this document of my own free will, in the presence of my notary.',
          acknowledged: false,
        ),
        statementTicked: true,
        liveness: IenLivenessStatus.done,
        location: IenLocationStatus.verified,
        presence: PresenceStatus(
          gateOpen: true,
          blockedReason: null,
          distanceMeters: 8,
          radiusMeters: 50,
        ),
      ),
      onBack: _noop,
      onReload: _noop,
      onTickStatement: _ignoreBool,
      onStartLiveness: _noop,
      onCheckLocation: _noop,
      onContinue: _noop,
      onSigningReturn: _ignoreString,
      onSigningOutcome: _ignoreOutcome,
      onSigningClosed: _noop,
      onCheckSigned: _noop,
      onConfirmSigned: _noop,
      onNotSigned: _noop,
      onBookRetry: _noop,
      onBookSign: _ignoreBookSign,
      onBookSheetOpen: _noop,
      onBookSheetClose: _noop,
      onOpenSealed: _noop,
      onCopyPassword: _ignoreAsync,
    ),
  ),
  // IEN-4: the page opened at the notarial book link, once the appointment has ended and
  // the sealed PDF exists.
  _entry(
    'ien_enb_sign',
    '75-ien-enb-sign-final.png',
    (_) => IenSignScreen(
      state: IenSignState(
        phase: IenSignPhase.book,
        bookStep: IenBookStep.notarised,
        ended: true,
        roster: const MeetingDocumentSigners(
          signers: <DocumentSigner>[],
          signedCount: 2,
          totalCount: 2,
          completed: true,
          declined: false,
          notarizedPdfReady: true,
          documentPassword: 'Xk3p-91fa',
        ),
      ),
      onBack: _noop,
      onReload: _noop,
      onTickStatement: _ignoreBool,
      onStartLiveness: _noop,
      onCheckLocation: _noop,
      onContinue: _noop,
      onSigningReturn: _ignoreString,
      onSigningOutcome: _ignoreOutcome,
      onSigningClosed: _noop,
      onCheckSigned: _noop,
      onConfirmSigned: _noop,
      onNotSigned: _noop,
      onBookRetry: _noop,
      onBookSign: _ignoreBookSign,
      onBookSheetOpen: _noop,
      onBookSheetClose: _noop,
      onOpenSealed: _noop,
      onCopyPassword: _ignoreAsync,
    ),
  ),
  // SHIP-13: the step that asks a signed-in account to accept the Terms of Use and the
  // Privacy Policy before it enters the app.
  _entry(
    'terms_acceptance',
    '76-terms-acceptance-final.png',
    (_) => TermsAcceptanceScreen(
      onReadTerms: _noop,
      onReadPrivacy: _noop,
      onAccept: _ignoreAsync,
      onSignOut: _noop,
    ),
  ),
  // Paying the notary directly (registered in FR-NAV-07 for MQA, 2026-10-22). Appended
  // rather than placed beside the checkout so the numbering of every earlier file holds.
  _entry(
    'request_external_payment',
    '77-payment-external-final.png',
    (_) => ProviderScope(
      overrides: [
        requestClientProvider.overrideWithValue(_ExternalPaymentStatus()),
      ],
      child: ExternalPaymentRoute(
        appointmentId: 'appointment-1',
        onBack: _noop,
      ),
    ),
  ),
  // MQA-13 V: the support message form on its own route, reachable signed out. The
  // form itself is frame 28; this is what a signed-out sender is left with: the reference.
  _entry(
    'support_message',
    '78-support-message-sent-final.png',
    (_) => SupportTicketScreen(
      draft: const SupportTicketDraft(),
      receipt: const SupportTicketReceipt(reference: '1042'),
      onChanged: (SupportTicketDraft _) {},
      onSend: _noop,
      onBack: _noop,
    ),
  ),
];

/// Answers the pay-direct screen's status read with a GCash quote awaiting proof.
class _ExternalPaymentStatus extends UnavailableRequestClient {
  @override
  Future<QuotePayment> quotePaymentStatus(String appointmentId) async =>
      QuotePayment(
        appointmentId: appointmentId,
        isPaid: false,
        totalFeePhp: 1120,
        externalPayment: ExternalQuotePayment.fromJson(<String, Object?>{
          'details': <String, Object?>{
            'method': 'gcash',
            'accountName': 'Atty. Maria Reyes',
            'accountNumber': '09171234567',
            'instructions': 'Put your booking name in the reference',
          },
          'proofStatus': 'awaiting_proof',
          'referenceNo': null,
          'proofSubmittedAt': null,
          'rejectionReason': null,
          'hasProof': false,
        }),
        breakdown: const FeeBreakdown(
          notarialFeePhp: 1120,
          convenienceFeePhp: 0,
          processingFeePhp: 0,
          vatPhp: 0,
          totalPhp: 1120,
        ),
      );
}

void _ignoreBookSign(String _, QSignature? _) {}
Future<void> _ignoreAsync() async {}

void _ignoreOutcome(SigningOutcome _) {}

class _PackEmailVerifier implements EmailVerifier {
  @override
  Future<EmailVerificationStatus> status() async => EmailVerificationStatus(
    isVerified: false,
    expiresAt: DateTime.utc(2026, 10, 13, 9, 5),
  );

  @override
  Future<EmailVerificationStatus> requestCode() => status();

  @override
  Future<bool> submitCode(String code) async => code == '123456';
}

void _ignoreEnpClientInvite(ResolvedEnpClientInvite _) {}

/// The account the profile frames are drawn from: a client who has filled everything in,
/// which is the state that shows the most of the screen.
const UserProfile _packProfile = UserProfile(
  id: 'user-1',
  name: 'Juan Dela Cruz',
  email: 'juan@example.ph',
  firstName: 'Juan',
  middleName: 'Reyes',
  lastName: 'Dela Cruz',
  phone: '+639171234567',
  residentialAddress: '12 Mabini Street',
  residentialBarangay: 'Barangay Poblacion',
  residentialCityProvince: 'Makati, Metro Manila',
  isEmailVerified: true,
  accountRoleBadge: 'client',
);

RequestWizardScreen _consultationWizard(RequestStep step, RequestDraft draft) =>
    RequestWizardScreen(
      step: step,
      draft: draft,
      onBack: _noop,
      onDraftChanged: _ignoreRequestDraft,
      onAdvance: _noop,
    );

void _ignoreRequestDraft(RequestDraft _) {}

Widget _homeState(Widget state) => notarioShell(
  location: AppRoutes.home,
  child: Material(
    type: MaterialType.transparency,
    child: SafeArea(
      bottom: false,
      child: Padding(
        padding: AppLayout.pagePadding,
        child: QReadableWidth(
          child: SizedBox.expand(
            key: const Key('home-shell-state-frame'),
            child: Center(child: state),
          ),
        ),
      ),
    ),
  ),
);

NotarioScreenEntry _entry(
  String routeName,
  String fileName,
  WidgetBuilder builder,
) => NotarioScreenEntry(
  routeName: routeName,
  fileName: fileName,
  builder: builder,
);

void _noop() {}
void _ignoreBool(bool _) {}
void _ignoreString(String _) {}
void _ignoreLocale(Locale _) {}
void _ignoreTheme(ThemeMode _) {}
void _ignoreDocument(LegalDocument _) {}
void _ignoreCategory(NotificationCategory _, bool _) {}
void _ignoreQuietHours(QuietHours? _) {}
Future<void> _openSettings() async {}
Future<void> _retryConnection() async {}
String _localeName(Locale locale) => switch (locale.languageCode) {
  'en' => 'English',
  'fil' => 'Filipino',
  _ => locale.languageCode,
};
