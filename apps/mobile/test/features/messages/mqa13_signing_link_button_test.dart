import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/session/presentation/open_appointment_signing.dart';

import '../../support/harness.dart';

/// MQA-13 (iOS walk, 2026-11-06, `1106-82`): the notary's signing request printed the sign
/// link as a raw web address, nine lines of it at 375x667, and nothing opened it. The
/// Messages route already hands the thread an in-app entry for such links (`WN-272`); the
/// bubble never used it. The link now leaves the words and is a button under the message.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);
  const String link =
      'https://stg-qlegal.quanbyit.com/appointments/ee63e6f7-dbfa-48ef-9bc6-8b71b6fadde7/'
      'ien-sign?documentFileId=e419176b-ec2f-4c8b-934b-6808d6492237&role=principal';
  const String body =
      'Document: ien-test-20261103-130529.pdf\nScheduled signing: Nov 3, 2026, 2:00 PM\n\n'
      'Open this link to sign: $link';

  Future<List<Uri>> mount(WidgetTester tester, String content) async {
    final List<Uri> opened = <Uri>[];
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: SupportChatScreen(
            messages: <DirectMessage>[
              DirectMessage(
                id: 'm1',
                senderId: 'enp',
                senderName: 'Enp Testing',
                content: content,
                sentAt: DateTime(2026, 11, 3, 13, 5),
              ),
            ],
            selfId: 'me',
            onSend: (String _) async => true,
            onBack: () {},
            onOpenLink: (Uri uri) async {
              opened.add(uri);
              return true;
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    return opened;
  }

  testWidgets('MQA13-link a signing link is a button, not text', (
    WidgetTester tester,
  ) async {
    final List<Uri> opened = await mount(tester, body);

    expect(find.textContaining('https://'), findsNothing);
    expect(find.textContaining('Open this link to sign:'), findsOneWidget);
    await tester.tap(find.text(l10n.msgOpenSigningPage));
    await tester.pump();
    expect(opened, <Uri>[Uri.parse(link)]);
  });

  testWidgets('any other link stays as written, with no button', (
    WidgetTester tester,
  ) async {
    await mount(tester, 'Our office map: https://maps.example.com/x');
    expect(find.textContaining('https://maps.example.com/x'), findsOneWidget);
    expect(find.text(l10n.msgOpenSigningPage), findsNothing);
  });

  test(
    'inAppLinksOf: a lobby link, trailing punctuation, nothing left over',
    () {
      final r = inAppLinksOf('https://x.ph/appointments/a1/lobby.');
      expect(r.text, '.');
      expect(r.links.single.$2, AppointmentLinkKind.lobby);
      expect(r.links.single.$1.path, '/appointments/a1/lobby');
      expect(
        inAppLinksOf('https://x.ph/appointments/a1/ien-sign').text,
        isNull,
      );
    },
  );
}
