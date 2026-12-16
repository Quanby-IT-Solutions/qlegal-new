import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/presentation/widgets/signing_attestation_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// ENP phase 3, spec §4.15: the session-critical screens take the new tokens and keep
/// their layout. The attestation sheet is a form page: a white canvas, the statement it
/// asks the signer to read in the grey summary card, and the checkbox and button below.
void main() {
  testWidgets(
    'the attestation sheet is white with its statement in a soft card',
    (WidgetTester tester) async {
      const String statement = 'I confirm I appeared before the notary.';
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: Scaffold(
            body: SigningAttestationSheet(
              attestation: SignerAttestation.fromJson(const <String, Object?>{
                'attestationRequired': true,
                'viewerRole': 'principal',
                'viewerAcknowledgmentText': statement,
                'viewerAcknowledged': false,
              }),
              onConfirm: () {},
              onClose: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final ThemeData theme = AppTheme.light();
      final Finder canvas = find.descendant(
        of: find.byType(SigningAttestationSheet),
        matching: find.byType(ColoredBox),
      );
      expect(
        tester.widget<ColoredBox>(canvas.first).color,
        theme.colorScheme.surfaceContainerLowest,
        reason: 'a form page is white (spec §1.2)',
      );
      final Finder card = find.ancestor(
        of: find.text(statement),
        matching: find.byType(QSoftCard),
      );
      expect(card, findsOneWidget);
      expect(
        tester
            .widget<Material>(
              find.descendant(of: card, matching: find.byType(Material)).first,
            )
            .color,
        theme.colorScheme.surfaceContainer,
      );
    },
  );
}
