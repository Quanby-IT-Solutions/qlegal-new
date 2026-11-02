import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/scan_document_code_screen.dart';

/// PAL-197 (MQA-3): the Scan screen at 200% text on a small phone.
///
/// Seen on the emulator 11/2: the heading and instruction took every pixel the fixed column
/// had, the viewfinder got none, and nothing scrolled, so the camera was simply gone.
void main() {
  Future<void> pumpAt(WidgetTester tester, double scale) async {
    await tester.binding.setSurfaceSize(const Size(375, 667));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: MediaQuery(
          data: MediaQueryData(
            size: const Size(375, 667),
            textScaler: TextScaler.linear(scale),
          ),
          child: Scaffold(
            body: ScanDocumentCodeScreen(
              onCode: (_) {},
              onBack: () {},
              onTypeInstead: () {},
              previewBuilder: (_) => const SizedBox.expand(),
            ),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  double viewfinder(WidgetTester tester) =>
      tester.getSize(find.byKey(const Key('scan-viewfinder'))).height;

  testWidgets('keeps a usable viewfinder at 200% text', (
    WidgetTester tester,
  ) async {
    await pumpAt(tester, 2);
    expect(tester.takeException(), isNull);
    expect(viewfinder(tester), greaterThan(150));
  });

  testWidgets('the cap leaves normal text where it was', (
    WidgetTester tester,
  ) async {
    await pumpAt(tester, 1);
    expect(tester.takeException(), isNull);
    expect(viewfinder(tester), greaterThan(250));
  });
}
