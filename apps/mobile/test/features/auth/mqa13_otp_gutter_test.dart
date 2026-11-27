import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/mfa.dart';
import 'package:mobile/core/auth/otp.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/auth/presentation/screens/otp_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/evidence.dart';
import '../../support/harness.dart';

/// MQA-13 (PAL-197): the code screen reserved the help pill's gutter twice.
///
/// `SupportScope` adds the gutter to the bottom inset, `QFormLayout` reserves it under the
/// pinned Verify button (PAL-85), and this screen also closes with [QTrustFooter], the
/// band that exists to sit under the pill and is exactly the gutter tall. On the emulator
/// that left about 200 px of empty page under Verify, and the "Your account is protected"
/// card and the wrong-code message were cut off until scrolled.
void main() {
  final DateTime now = DateTime.utc(2026, 10, 29, 6);

  Future<void> pump(
    WidgetTester tester, {
    double textScale = 1,
    double keyboard = 0,
  }) async {
    // The evidence font, not the test font, whose square glyphs inflate every label.
    final String? family = await ensureEvidenceFonts(tester);
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(fontFamily: family),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(
              textScaler: TextScaler.linear(textScale),
              viewInsets: EdgeInsets.only(bottom: keyboard),
            ),
            child: SupportScope(child: child!),
          ),
          home: OtpScreen(
            email: 'mqa13@example.ph',
            challenge: MfaChallenge(
              expiresAt: now.add(OneTimeCode.life),
              resendAvailableAt: now.add(const Duration(seconds: 60)),
            ),
            clock: () => now,
            onSubmit: (String _) async => null,
            onResend: () async => MfaChallenge(
              expiresAt: now.add(OneTimeCode.life),
              resendAvailableAt: now.add(const Duration(seconds: 60)),
            ),
            onBack: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets(
    'MQA13-G01 Verify sits on the seal band, with only the layout margin between',
    (WidgetTester tester) async {
      await pump(tester);

      final Rect verify = tester.getRect(find.byKey(const Key('otp-primary')));
      final Rect band = tester.getRect(find.byType(QTrustFooter));

      expect(
        band.top - verify.bottom,
        lessThanOrEqualTo(AppSpacing.md + 0.5),
        reason:
            'the band already sits under the pill; the gutter is not owed twice',
      );
    },
  );

  for (final double scale in <double>[1, 2]) {
    testWidgets(
      'MQA13-G02 the pill still floats over the band, not over Verify, at ${scale}x',
      (WidgetTester tester) async {
        await pump(tester, textScale: scale);

        final Rect verify = tester.getRect(
          find.byKey(const Key('otp-primary')),
        );
        final Rect pill = tester.getRect(
          find
              .ancestor(
                of: find.byIcon(Icons.support_agent),
                matching: find.byType(Material),
              )
              .first,
        );
        expect(pill.overlaps(verify), isFalse);
      },
    );
  }

  testWidgets(
    'MQA13-G03 with the keyboard up, the code boxes keep their height and Verify '
    'sits above the keyboard',
    (WidgetTester tester) async {
      // stg-qlegal-docusign, 2026-11-02, Android emulator at 375x667: with the keyboard
      // open the six boxes were squeezed to slivers, Verify was cut off, and an empty
      // band about one keyboard tall sat between Verify and the keyboard.
      const double keyboard = 300;
      await pump(tester);
      final double boxes = tester
          .getSize(find.byKey(const Key('otp-code-field')))
          .height;

      await pump(tester, keyboard: keyboard);
      final Rect field = tester.getRect(
        find.byKey(const Key('otp-code-field')),
      );
      final Rect verify = tester.getRect(find.byKey(const Key('otp-primary')));

      expect(field.height, boxes, reason: 'the boxes are not squeezed');
      expect(
        verify.bottom,
        lessThanOrEqualTo(kSmallestSupportedScreen.height - keyboard + 0.5),
        reason: 'Verify is above the keyboard',
      );
      expect(
        kSmallestSupportedScreen.height - keyboard - verify.bottom,
        lessThan(AppSpacing.xl),
        reason: 'no keyboard-tall band between Verify and the keyboard',
      );
    },
  );
}
