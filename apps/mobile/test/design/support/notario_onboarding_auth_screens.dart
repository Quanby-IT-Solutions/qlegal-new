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
import 'package:mobile/features/onboarding/domain/liveness.dart';
import 'package:mobile/features/onboarding/domain/onboarding_intent.dart';
import 'package:mobile/features/onboarding/presentation/screens/choose_option_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/how_it_works_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/id_capture_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/id_review_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/identity_intro_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/liveness_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/success_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/verify_email_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/welcome_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_email_screen.dart';
import 'package:mobile/features/onboarding/presentation/screens/your_name_screen.dart';

import 'notario_screen_entry.dart';

const SupportContact _support = SupportContact(
  hotline: '(02) 8888 1234',
  hours: 'Mon-Fri 8AM-5PM',
);
final DateTime _now = DateTime.utc(2026, 9, 14, 10);

final List<NotarioScreenEntry> notarioOnboardingAuthScreens =
    <NotarioScreenEntry>[
      _entry(
        'onboarding_welcome',
        '01-onboarding-welcome-final.png',
        (_) => WelcomeScreen(onGetStarted: _noop, onSignIn: _noop),
      ),
      _entry(
        'onboarding_how_it_works',
        '02-onboarding-how-it-works-final.png',
        (_) =>
            HowItWorksScreen(onContinue: _noop, onBack: _noop, onSignIn: _noop),
      ),
      _entry(
        'onboarding_choose_option',
        '03-onboarding-choose-option-final.png',
        (_) => ChooseOptionScreen(onChoose: _ignoreIntent, onBack: _noop),
      ),
      _entry(
        'onboarding_your_name',
        '04-onboarding-your-name-final.png',
        (_) => YourNameScreen(onContinue: _ignoreNames, onBack: _noop),
      ),
      _entry(
        'onboarding_your_email',
        '05-onboarding-your-email-final.png',
        (_) => YourEmailScreen(
          onSubmit: _acceptEmail,
          onAdvance: _noop,
          onSignInWith: _ignoreString,
          onBack: _noop,
        ),
      ),
      _entry(
        'onboarding_verify_email',
        '06-onboarding-verify-email-final.png',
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
        '07-onboarding-identity-intro-final.png',
        (_) => IdentityIntroScreen(
          onConsent: _ignoreString,
          onBack: _noop,
          onLearnMoreAboutSecurity: _noop,
        ),
      ),
      _entry(
        'onboarding_id_capture',
        '08-onboarding-id-capture-final.png',
        (_) => IdCaptureScreen(
          side: IdCaptureSide.front,
          onCapture: _noop,
          onBack: _noop,
          onChooseFromGallery: _noop,
        ),
      ),
      _entry(
        'onboarding_id_capture',
        '09-onboarding-id-review-final.png',
        (_) => IdReviewScreen(
          preview: const _IdPreview(),
          onRetake: _noop,
          onUse: _noop,
        ),
      ),
      _entry(
        'onboarding_liveness',
        '10-onboarding-liveness-final.png',
        (_) => LivenessScreen(
          onStart: _noop,
          onRequestAssistance: _noop,
          onBack: _noop,
          feedback: const FeedbackService(
            hapticEnabled: false,
            soundEnabled: false,
          ),
          currentStep: LivenessStep.turnRight,
        ),
      ),
      _entry(
        'onboarding_success',
        '11-onboarding-success-final.png',
        (_) => SuccessScreen(
          outcome: OnboardingOutcome.verified,
          intent: OnboardingIntent.notarize,
          onContinue: _ignoreString,
        ),
      ),
      _entry(
        'onboarding_success',
        '12-onboarding-pending-review-final.png',
        (_) => SuccessScreen(
          outcome: OnboardingOutcome.pendingReview,
          onContinue: _ignoreString,
        ),
      ),
      _entry(
        'sign_in',
        '13-auth-sign-in-final.png',
        (_) => const ProviderScope(child: LoginScreen()),
      ),
      _entry(
        'login_code',
        '14-auth-login-code-final.png',
        (_) => _otp('juan@example.ph'),
      ),
      _entry(
        'mfa_otp',
        '15-auth-mfa-verification-final.png',
        (_) => _otp('maria@example.ph'),
      ),
      _entry(
        'recovery',
        '16-auth-account-recovery-final.png',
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
        '17-auth-recovery-email-final.png',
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

class _IdPreview extends StatelessWidget {
  const _IdPreview();
  @override
  Widget build(BuildContext context) => const AspectRatio(
    aspectRatio: 1.58,
    child: ColoredBox(
      color: Color(0xffe8f1ff),
      child: Center(child: Icon(Icons.badge_outlined, size: 72)),
    ),
  );
}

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
void _ignoreIntent(OnboardingIntent _) {}
void _ignoreRecovery(RecoveryRoute _) {}
void _ignoreNames(String _, String _, String _, String _) {}
Future<EmailSubmission> _acceptEmail(String _, String _) async =>
    const EmailSubmission.accepted();
Future<ResetEmailOutcome> _sendReset(String _) async => ResetEmailOutcome.sent;
Future<void> _openEmailApp() async {}
Future<MfaFailure?> _submitOtp(String _) async => null;
Future<MfaChallenge> _resendOtp() async => MfaChallenge(
  expiresAt: _now.add(OneTimeCode.life),
  resendAvailableAt: _now.add(const Duration(minutes: 1)),
);
