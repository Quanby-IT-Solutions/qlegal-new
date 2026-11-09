import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// MQA-13 O (iOS walk, 2026-11-06, `1106-67`): closing the signing page without signing
/// landed on "Confirming your signature / We are checking that your signature was
/// recorded", which assumes a signature. In that state the server has none and the signer
/// is asked whether they finished, so the heading says what is known instead.
void main() {
  /// The screen in its confirming phase, which is where the two signature controls live.
  Future<void> pumpConfirming(
    WidgetTester tester, {
    required bool askSigned,
    QAction? onConfirmSigned,
    QAction? onCheckSigned,
  }) async {
    await tester.binding.setSurfaceSize(const Size(402, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await pumpComponentRaw(
      tester,
      IenSignScreen(
        state: IenSignState(
          phase: IenSignPhase.confirming,
          documentFileId: 'file-1',
          askSigned: askSigned,
        ),
        onBack: () {},
        onReload: () {},
        onTickStatement: (bool _) {},
        onStartLiveness: () {},
        onCheckLocation: () {},
        onContinue: () {},
        onSigningReturn: (String _) {},
        onSigningOutcome: (SigningOutcome _) {},
        onSigningClosed: () {},
        onCheckSigned: onCheckSigned ?? () {},
        onConfirmSigned: onConfirmSigned ?? () {},
        onNotSigned: () {},
        onBookRetry: () {},
        onBookSign: (String _, QSignature? _) {},
        onBookSheetOpen: () {},
        onBookSheetClose: () {},
        onOpenSealed: () {},
        onCopyPassword: () async {},
      ),
    );
  }

  testWidgets('MQA13-O no signature yet: the heading does not claim one', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await pumpConfirming(tester, askSigned: true);
    expect(find.text(l10n.ienSignConfirmingTitle), findsNothing);
    expect(find.text(l10n.ienSignConfirmingBody), findsNothing);
    expect(find.text(l10n.ienSignNotShowingTitle), findsOneWidget);
    expect(find.text(l10n.ienSignNotShowingBody), findsOneWidget);
    expect(find.text(l10n.ienSignAskSigned), findsOneWidget);
  });

  testWidgets(
    'MQA13-O while the roster is being read, it still says confirming',
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpConfirming(tester, askSigned: false);
      expect(find.text(l10n.ienSignConfirmingTitle), findsWidgets);
      expect(find.text(l10n.ienSignNotShowingTitle), findsNothing);
    },
  );
}
