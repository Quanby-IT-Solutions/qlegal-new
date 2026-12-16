import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/a11y/feedback_service.dart';
import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/auth/recovery.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/features/auth/presentation/screens/login_screen.dart';
import 'package:mobile/features/auth/presentation/screens/otp_screen.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_email_screen.dart';
import 'package:mobile/features/auth/presentation/screens/recovery_screen.dart';
import 'package:mobile/features/onboarding/data/email_registrar.dart';
import 'package:mobile/features/onboarding/data/email_verifier.dart';
import 'package:mobile/features/onboarding/domain/id_capture.dart';
import 'package:mobile/features/onboarding/domain/registration_details.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/screens/id_capture_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/id_review_screen.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/onboarding/domain/accepted_id.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_intro_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/liveness_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/sign_up_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_screen.dart';

import 'notario_screen_entry.dart';
import 'notario_sample_id_fixture.dart';

const SupportContact _support = SupportContact(
  hotline: '(02) 8888 1234',
  hours: 'Mon-Fri 8AM-5PM',
);
final DateTime _now = DateTime.utc(2026, 9, 14, 10);

final List<NotarioScreenEntry> notarioOnboardingAuthScreens =
    <NotarioScreenEntry>[
      _entry(
        'onboarding_sign_up',
        '01-onboarding-sign-up-final.png',
        (_) => SignUpScreen(
          onSubmit: _acceptRegistration,
          onAdvance: _noop,
          onSignInWith: _ignoreString,
          onLogin: _noop,
          onGoogle: _noop,
          onOpenTerms: _noop,
          onOpenPrivacy: _noop,
        ),
      ),
      _entry(
        'onboarding_verify_email',
        '02-onboarding-verify-email-final.png',
        (_) => VerifyEmailScreen(
          email: 'juan@example.ph',
          verifier: _ScreenPackEmailVerifier(),
          onVerified: _noop,
          onChangeEmail: _noop,
          onBack: _noop,
          onOpenEmailApp: _openEmailApp,
          clock: () => _now,
        ),
      ),
      _entry(
        'onboarding_identity_intro',
        '03-onboarding-identity-intro-final.png',
        (BuildContext context) => IdentityIntroScreen(
          acceptedIds: approvedAcceptedIds(context.l10n),
          onConsent: _ignoreString,
          onBack: _noop,
          onLearnMoreAboutSecurity: _noop,
        ),
      ),
      _entry(
        'onboarding_id_capture',
        '04-onboarding-id-capture-final.png',
        (_) => IdCaptureScreen(
          side: IdCaptureSide.front,
          onCapture: _noop,
          onBack: _noop,
          onChooseFromGallery: _noop,
        ),
      ),
      _entry(
        'onboarding_id_capture',
        '05-onboarding-id-review-final.png',
        (_) => IdReviewScreen(
          preview: const SampleCapturedIdFixture(),
          onRetake: _noop,
          onUse: _noop,
        ),
      ),
      _entry(
        'onboarding_liveness',
        '06-onboarding-liveness-final.png',
        (_) => LivenessScreen(
          onStart: _noop,
          onRequestAssistance: _noop,
          onBack: _noop,
          feedback: const FeedbackService(
            hapticEnabled: false,
            soundEnabled: false,
          ),
        ),
      ),
      _entry(
        'onboarding_success',
        '07-onboarding-success-final.png',
        (_) => SuccessScreen(
          outcome: OnboardingOutcome.verified,
          intent: OnboardingIntent.notarize,
          onContinue: _ignoreString,
        ),
      ),
      _entry(
        'onboarding_success',
        '08-onboarding-pending-review-final.png',
        (_) => SuccessScreen(
          outcome: OnboardingOutcome.pendingReview,
          onContinue: _ignoreString,
        ),
      ),
      _entry(
        'sign_in',
        '09-auth-sign-in-final.png',
        (_) => const ProviderScope(child: LoginScreen()),
      ),
      _entry(
        'login_code',
        '10-auth-login-code-final.png',
        (_) => _otp('juan@example.ph'),
      ),
      _entry(
        'mfa_otp',
        '11-auth-mfa-verification-final.png',
        (_) => _otp('maria@example.ph'),
      ),
      _entry(
        'recovery',
        '12-auth-account-recovery-final.png',
        (_) => RecoveryScreen(
          options: const RecoveryOptions(
            support: _support,
            hasChatProvider: false,
            canSendResetEmail: true,
          ),
          onChoose: _ignoreRecovery,
          onBack: _noop,
        ),
      ),
      _entry(
        'recovery_email',
        '13-auth-recovery-email-final.png',
        (_) => RecoveryEmailScreen(
          onSend: _sendReset,
          onBack: _noop,
          onTryAnotherWay: _noop,
        ),
      ),
    ];

NotarioScreenEntry _entry(
  String routeName,
  String fileName,
  WidgetBuilder builder,
) => NotarioScreenEntry(
  routeName: routeName,
  fileName: fileName,
  builder: builder,
);

Widget _otp(String email) => OtpScreen(
  email: email,
  challenge: MfaChallenge(
    expiresAt: _now.add(OneTimeCode.life),
    resendAvailableAt: _now.add(const Duration(seconds: 42)),
  ),
  clock: () => _now,
  onSubmit: _submitOtp,
  onResend: _resendOtp,
  onBack: _noop,
);

class _ScreenPackEmailVerifier implements EmailVerifier {
  @override
  Future<EmailVerificationStatus> status() async => EmailVerificationStatus(
    isVerified: false,
    expiresAt: _now.add(const Duration(minutes: 5)),
  );

  @override
  Future<EmailVerificationStatus> requestCode() => status();

  @override
  Future<bool> submitCode(String code) async => code == '123456';
}

void _noop() {}
void _ignoreString(String _) {}
void _ignoreRecovery(RecoveryRoute _) {}
Future<EmailSubmission> _acceptRegistration(
  RegistrationDetails _,
  String _,
) async => const EmailSubmission.accepted();
Future<ResetEmailOutcome> _sendReset(String _) async => ResetEmailOutcome.sent;
Future<void> _openEmailApp() async {}
Future<MfaFailure?> _submitOtp(String _) async => null;
Future<MfaChallenge> _resendOtp() async => MfaChallenge(
  expiresAt: _now.add(OneTimeCode.life),
  resendAvailableAt: _now.add(const Duration(minutes: 1)),
);
