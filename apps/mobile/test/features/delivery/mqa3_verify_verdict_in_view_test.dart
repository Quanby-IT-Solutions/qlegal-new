import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/domain/verification_outcome.dart';
import 'package:mobile/features/delivery/presentation/screens/verify_document_screen.dart';

/// MQA-3 (PAL-178), 2026-10-29: on a 375x667 phone the verdict landed below the fold.
///
/// Walked on the emulator: Scan, "Type the reference instead", an unknown reference,
/// Enter. Nothing on screen changed; "This does not match the registry" was there only
/// after scrolling. The answer to the one question the screen asks must be seen.
void main() {
  testWidgets('a new verdict is scrolled into view', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(375, 667));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);

    Widget screen(VerificationResult? result) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      home: Scaffold(
        body: VerifyDocumentScreen(
          onCheck: (String _) {},
          onBack: () {},
          onScan: () async => null,
          onVerifyCommission: () {},
          initialReference: 'NPH-UNKNOWN-0000',
          result: result,
        ),
      ),
    );

    await tester.pumpWidget(screen(null));
    await tester.pumpWidget(
      screen(
        const VerificationResult(outcome: VerificationOutcome.notVerified),
      ),
    );
    await tester.pumpAndSettle();

    final Finder verdict = find.text(l10n.delNotVerifiedTitle);
    expect(verdict, findsOneWidget);
    expect(tester.getRect(verdict).bottom, lessThanOrEqualTo(667));
    expect(tester.getRect(verdict).top, greaterThanOrEqualTo(0));
  });
}
