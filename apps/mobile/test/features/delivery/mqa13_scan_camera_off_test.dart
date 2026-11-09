import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/delivery/presentation/screens/scan_document_code_screen.dart';

import '../../support/harness.dart';

/// MQA-13 (iOS walk, 2026-11-06, `1106-55`): after a camera denial, Scan said "We can't
/// open the camera. Type the reference instead." and offered typing only. iOS never asks
/// a second time, so without a way to Settings the camera stays off for good.
void main() {
  testWidgets('MQA13-scan a denied camera offers Settings and says why', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    var opened = 0;
    await pumpComponentRaw(
      tester,
      ScanCameraUnavailable(
        permissionDenied: true,
        onOpenSettings: () async {
          opened++;
          return true;
        },
      ),
    );
    expect(find.text(l10n.verifyScanCameraOff), findsOneWidget);
    await tester.tap(find.text(l10n.verifyScanOpenSettings));
    await tester.pump();
    expect(opened, 1);
  });

  testWidgets(
    'MQA13-scan a camera that is missing or broken offers no Settings',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponentRaw(
        tester,
        ScanCameraUnavailable(
          permissionDenied: false,
          onOpenSettings: () async => true,
        ),
      );
      expect(find.text(l10n.verifyScanNoCamera), findsOneWidget);
      expect(find.text(l10n.verifyScanOpenSettings), findsNothing);
    },
  );
}
