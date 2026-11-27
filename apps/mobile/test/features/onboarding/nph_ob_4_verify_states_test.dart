import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/onboarding/presentation/widgets/verify_email_content.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// `NPH-OB-4` AC1 — every state the verify-email screen can show, rendered and captured.
///
/// The live screen sits behind a real registration and a real emailed code, so the states
/// past "idle" are unreachable on the simulator without creating staging accounts. The
/// content widget takes its state as data, so each one is built here directly, at every
/// text scale the harness checks, on the same 390x844 surface as the existing idle
/// capture (`onb-6/verify-email`).
void main() {
  Widget content({
    String code = '',
    String? Function(AppL10n l10n)? error,
    bool expired = false,
    Duration wait = Duration.zero,
  }) => Builder(
    builder: (BuildContext context) => Scaffold(
      body: VerifyEmailContent(
        data: VerifyEmailContentData(
          email: 'lola@example.ph',
          codeError: error?.call(context.l10n),
          isExpired: expired,
          isBusy: false,
          resendWait: wait,
        ),
        actions: VerifyEmailActions(
          onBack: () {},
          onChangeEmail: () {},
          onOpenEmailApp: () {},
          onResend: wait > Duration.zero ? null : () {},
          onSubmit: () {},
        ),
        controller: TextEditingController(text: code),
        focusNode: FocusNode(),
      ),
    ),
  );

  testWidgets('code entered', (WidgetTester tester) async {
    await SnapshotHarness.verify(
      tester,
      name: 'onb-6/verify-email-code-entered',
      surfaceSize: const Size(390, 844),
      chrome: PumpChrome.page,
      builder: (BuildContext _) => content(code: '482913'),
    );
  });

  testWidgets('wrong code', (WidgetTester tester) async {
    await SnapshotHarness.verify(
      tester,
      name: 'onb-6/verify-email-wrong-code',
      surfaceSize: const Size(390, 844),
      chrome: PumpChrome.page,
      builder: (BuildContext _) => content(
        code: '482913',
        error: (AppL10n l10n) => l10n.onbVerifyCodeWrong,
      ),
    );
  });

  testWidgets('resend cooling down', (WidgetTester tester) async {
    await SnapshotHarness.verify(
      tester,
      name: 'onb-6/verify-email-resend-wait',
      surfaceSize: const Size(390, 844),
      chrome: PumpChrome.page,
      builder: (BuildContext _) => content(wait: const Duration(seconds: 42)),
    );
  });

  testWidgets('code expired', (WidgetTester tester) async {
    await SnapshotHarness.verify(
      tester,
      name: 'onb-6/verify-email-expired',
      surfaceSize: const Size(390, 844),
      chrome: PumpChrome.page,
      builder: (BuildContext _) => content(expired: true),
    );
  });
}
