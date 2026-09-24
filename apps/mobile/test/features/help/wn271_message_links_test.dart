import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';

import '../../support/harness.dart';

/// `WN-271` — a link in a message is something a phone can act on.
///
/// The server composes a signing request for an email: "Open this link to sign:" and a
/// bare URL on its own line. Mobile rendered it as plain `Text` — not tappable, not even
/// selectable — so the one action the message exists to offer could not be taken.
void main() {
  group('finding the link', () {
    test('the signing request the server actually sends', () {
      const String body =
          'Signing request — Principal\n'
          'Document: Deed of Sale\n'
          '\n'
          'Open this link to sign:\n'
          'https://sign.example.ph/s/abc123';

      expect(firstLinkIn(body)?.toString(), 'https://sign.example.ph/s/abc123');
    });

    test('trailing punctuation belongs to the sentence, not the address', () {
      expect(
        firstLinkIn('Please visit https://example.ph/sign.').toString(),
        'https://example.ph/sign',
      );
      expect(
        firstLinkIn('See (https://example.ph/a) for details').toString(),
        'https://example.ph/a',
      );
    });

    test('and anything that is not a web link is left as text', () {
      expect(firstLinkIn('no link here'), isNull);
      expect(firstLinkIn('ftp://example.ph/file'), isNull);
      expect(firstLinkIn('mailto:someone@example.ph'), isNull);
      expect(firstLinkIn('https://'), isNull, reason: 'no host is no link');
    });
  });

  group(
    '`WN-272` — a signing link names an appointment the app already has',
    () {
      test('the server\'s own shape gives up its appointment', () {
        // `…/ien/{appointmentId}/{fileObjectId}/{role}`, as pinned by
        // `quicksign.service.spec.ts`.
        expect(
          signingAppointmentIdFrom(
            Uri.parse('https://app.test/ien/apt-1/file-1/enp'),
          ),
          'apt-1',
        );
      });

      test('and an ordinary link names none, so it stays an ordinary link', () {
        expect(
          signingAppointmentIdFrom(Uri.parse('https://example.ph/help')),
          isNull,
        );
        expect(
          signingAppointmentIdFrom(Uri.parse('https://app.test/ien')),
          isNull,
          reason: 'the segment after /ien is the id, and there is none',
        );
      });
    },
  );

  group('the bubble', () {
    Widget chat({
      required String content,
      Future<bool> Function(Uri)? onOpenLink,
    }) => AnalyticsScope(
      service: AnalyticsService(
        sink: RecordingAnalyticsSink(),
        consent: AnalyticsConsent.unknown,
        releaseTag: const ReleaseTag(
          version: '1.0.0',
          build: '1',
          environment: 'test',
        ),
      ),
      child: SupportChatScreen(
        selfId: 'me',
        onSend: (String _) {},
        onBack: () {},
        onOpenLink: onOpenLink,
        messages: <DirectMessage>[
          DirectMessage(
            id: 'm1',
            senderId: 'enp-1',
            senderName: 'Atty. Reyes',
            content: content,
            sentAt: DateTime.utc(2026, 9, 24),
          ),
        ],
      ),
    );

    testWidgets(
      '`WN-272` — a signing link is labelled for the app, not a browser',
      (WidgetTester tester) async {
        final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
        await pumpComponent(
          tester,
          chat(
            content:
                'Open this link to sign:\nhttps://app.test/ien/apt-1/f-1/client',
            onOpenLink: (Uri _) async => true,
          ),
          chrome: PumpChrome.bare,
          surfaceSize: const Size(420, 1400),
        );

        expect(find.text(l10n.supChatOpenSigning), findsOneWidget);
        expect(
          find.text(l10n.supChatOpenLink),
          findsNothing,
          reason:
              'the app opens this one; "Open link" would describe a browser',
        );
      },
    );

    testWidgets('a message carrying a link gets a control', (
      WidgetTester tester,
    ) async {
      final List<Uri> opened = <Uri>[];
      await pumpComponent(
        tester,
        chat(
          content: 'Open this link to sign:\nhttps://sign.example.ph/s/abc',
          onOpenLink: (Uri uri) async {
            opened.add(uri);
            return true;
          },
        ),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 1400),
      );

      await tester.tap(find.text('Open link'));
      await tester.pumpAndSettle();

      expect(opened.single.toString(), 'https://sign.example.ph/s/abc');
    });

    testWidgets('the message itself is still shown exactly as sent', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        chat(
          content: 'Open this link to sign:\nhttps://sign.example.ph/s/abc',
          onOpenLink: (Uri _) async => true,
        ),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 1400),
      );

      // Additive, never a rewrite: the control is offered beside the words, and the words
      // are the sender's.
      expect(
        find.textContaining('https://sign.example.ph/s/abc'),
        findsOneWidget,
      );
    });

    testWidgets('a launcher that declines names the alternative', (
      WidgetTester tester,
    ) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpComponent(
        tester,
        chat(
          content: 'https://sign.example.ph/s/abc',
          onOpenLink: (Uri _) async => false,
        ),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 1400),
      );

      await tester.tap(find.text('Open link'));
      await tester.pumpAndSettle();

      expect(find.text(l10n.supChatLinkFailed), findsOneWidget);
    });

    testWidgets('and a message with no link gets no control', (
      WidgetTester tester,
    ) async {
      await pumpComponent(
        tester,
        chat(content: 'Just a reply', onOpenLink: (Uri _) async => true),
        chrome: PumpChrome.bare,
        surfaceSize: const Size(420, 1400),
      );

      expect(find.text('Open link'), findsNothing);
    });
  });
}
