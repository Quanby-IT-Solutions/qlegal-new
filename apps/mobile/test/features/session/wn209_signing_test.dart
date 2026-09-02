import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';

/// `WN-211` — signing opens the signer's own link, and says the server's words when it will not.
void main() {
  Widget sheet({String? signUrl, String? refusal, bool isBusy = false}) =>
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: SessionSigningSheet(
            signUrl: signUrl,
            refusal: refusal,
            isBusy: isBusy,
            onClose: () {},
          ),
        ),
      );

  group('a refusal is shown in the server\'s own words', () {
    testWidgets('waiting on an earlier signer says exactly that', (
      WidgetTester tester,
    ) async {
      // The ENP screen said "wait for earlier signers to finish" while the client had no
      // button at all (`WN-210`). The client must hear the same sentence, not a guess.
      const String message =
          'Wait for earlier signers to finish before opening your signing link';
      await tester.pumpWidget(sheet(refusal: message));
      await tester.pump();
      expect(find.text(message), findsOneWidget);
    });

    testWidgets('already signed, and not assigned, are its words too', (
      WidgetTester tester,
    ) async {
      for (final String message in <String>[
        'You have already signed this document',
        'You are not assigned to sign this document',
      ]) {
        await tester.pumpWidget(sheet(refusal: message));
        await tester.pump();
        expect(find.text(message), findsOneWidget, reason: message);
      }
    });

    testWidgets('a refusal with no sentence gets ours, not an invented one', (
      WidgetTester tester,
    ) async {
      // Empty means the server refused without something worth showing. Putting words in
      // its mouth would state a reason nobody stands behind.
      await tester.pumpWidget(sheet(refusal: ''));
      await tester.pump();
      expect(
        find.textContaining("couldn't open your signing link"),
        findsOneWidget,
      );
      expect(find.textContaining('ask them'), findsOneWidget);
    });

    testWidgets('while it is being asked, it says so', (
      WidgetTester tester,
    ) async {
      await tester.pumpWidget(sheet(isBusy: true));
      await tester.pump();
      expect(find.textContaining('Opening the signing page'), findsOneWidget);
    });
  });

  group('refusals go through the shell, not around it', () {
    test('the client catches no protocol exception of its own', () {
      // FND-6 keeps protocol errors inside ShellInterceptor, which maps them to copy
      // somebody approved. A feature printing a server's raw sentence is how internals
      // reach a user, however useful the sentence looked — and the gate refused exactly
      // that when this first tried to show the server's words verbatim.
      final String source = File(
        'lib/features/session/data/ien_signing_client.dart',
      ).readAsStringSync();
      expect(source, isNot(contains('on DioException')));
      expect(source, contains('FailureMapper.of'));
    });
  });

  group('what the app asks for', () {
    test('the endpoint is the one the ENP screen uses', () {
      // `WN-210`: reading a contract tells you what a route does, not whether it is the
      // one. This is the path meeting-signers enforces the signing order on.
      expect(
        HttpIenSigningClient.endpoint('apt-1', 'doc-1'),
        endsWith('/sessions/meetings/apt-1/documents/doc-1/initiate-signing'),
      );
    });
  });
}
