import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support_contact.dart';
import 'package:mobile/core/support/support_context.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_topic_screen.dart';
import 'package:mobile/features/help/presentation/widgets/chat_opening_sheet.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../messages/support/qchat_harness.dart';

/// `WN-297` — "Chat with support" opens one conversation, and says so while it does.
///
/// Reported from a device: the control was pressed over and over because it looked like it
/// was doing nothing, and each press opened a thread and pushed a conversation screen. The
/// team answering got a conversation per tap; the user got a stack of identical screens to
/// back out of. Four things were wrong and all four are covered here — the control kept
/// taking taps while it worked, the wait was a line of text above the menu, the two endings
/// that are not a conversation were a snackbar that slid away, and the context note was
/// posted again onto a thread that already had messages in it.
void main() {
  final AppL10n l10n = lookupAppL10n(AppLocale.english);

  const SupportContact contact = SupportContact(
    hotline: '+63 2 8888 0000',
    hours: 'Mon-Fri, 9am to 6pm',
  );

  Widget wrap(Widget child) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(body: child),
  );

  Widget help({required QAction onChat}) => wrap(
    HelpScreen(
      contact: contact,
      onChat: onChat,
      onCall: () {},
      onRefresher: () {},
      onBrowseQuestions: () {},
      onOpenFaq: (FaqItem _) {},
      onOpenSupportSite: () {},
      onOpenTopic: (HelpEntry _) {},
    ),
  );

  group('WN297-T01 — the control opens one conversation', () {
    testWidgets('five taps while it is opening are one opening', (
      WidgetTester tester,
    ) async {
      int opens = 0;
      final Completer<void> opening = Completer<void>();
      await tester.pumpWidget(
        help(
          onChat: () async {
            opens++;
            await opening.future;
          },
        ),
      );

      final Finder row = find.byKey(const Key('help-chat-action'));
      for (int i = 0; i < 5; i++) {
        await tester.tap(row);
      }
      await tester.pump();

      expect(
        opens,
        1,
        reason:
            'a tap that lands while a conversation is already opening is the '
            'user saying "that did nothing", not "open another one"',
      );

      opening.complete();
      await tester.pumpAndSettle();
    });

    testWidgets('and so is the escalation button on an answer screen', (
      WidgetTester tester,
    ) async {
      // FR-SUP-04 puts escalation on every answer screen, which means the same opener is
      // reachable from three places. A guard written on the Help row alone would leave
      // the other two spammable.
      int opens = 0;
      final Completer<void> opening = Completer<void>();
      await tester.pumpWidget(
        wrap(
          HelpTopicScreen(
            title: 'What is a jurat?',
            body: 'A jurat is a notarial act.',
            onChat: () async {
              opens++;
              await opening.future;
            },
            onBack: () {},
          ),
        ),
      );

      await tester.tap(find.text(l10n.helpChat));
      await tester.tap(find.text(l10n.helpChat));
      await tester.tap(find.text(l10n.helpChat));
      await tester.pump();

      expect(opens, 1);

      opening.complete();
      await tester.pumpAndSettle();
    });
  });

  group('WN297-T02 — the wait is a surface the user can read and leave', () {
    /// A host whose button opens the sheet, so the real `show` path is what is tested
    /// rather than the widget pumped bare: the sheet's endings are `Navigator` pops.
    Widget host({
      required Future<DmConversation?> Function() open,
      VoidCallback? onCall,
      bool reduceMotion = false,
      void Function(DmConversation?)? onResult,
    }) => MaterialApp(
      theme: AppTheme.light(),
      locale: AppLocale.english,
      localizationsDelegates: AppL10n.localizationsDelegates,
      supportedLocales: AppLocale.supported,
      // Above the navigator, because the sheet is a route of its own: an inner
      // `MediaQuery` under `home` is not what it reads.
      builder: (BuildContext context, Widget? child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(disableAnimations: reduceMotion),
        child: child!,
      ),
      home: Scaffold(
        body: Builder(
          builder: (BuildContext context) => QButton.primary(
            label: l10n.helpChat,
            onPressed: () async {
              final DmConversation? conversation = await ChatOpeningSheet.show(
                context,
                open: open,
                onCall: onCall,
              );
              onResult?.call(conversation);
            },
          ),
        ),
      ),
    );

    /// Lets the sheet arrive without waiting for it to stop moving: while it is opening
    /// its progress ring runs forever, so `pumpAndSettle` would never return.
    Future<void> arrive(WidgetTester tester) async {
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 500));
    }

    testWidgets('it names the wait, and "Not now" leaves it', (
      WidgetTester tester,
    ) async {
      final Completer<DmConversation?> held = Completer<DmConversation?>();
      bool answered = false;
      DmConversation? result;
      await tester.pumpWidget(
        host(
          open: () => held.future,
          onResult: (DmConversation? c) {
            answered = true;
            result = c;
          },
        ),
      );

      await tester.tap(find.text(l10n.helpChat));
      await arrive(tester);

      expect(find.text(l10n.helpChatOpeningTitle), findsOneWidget);
      expect(find.text(l10n.helpChatOpeningBody), findsOneWidget);
      // Nothing to call yet and nothing to retry: the only action is the way out (SF-34).
      expect(find.text(l10n.helpCall), findsNothing);
      expect(find.text(l10n.shellRetryAction), findsNothing);

      await tester.tap(find.text(l10n.helpChatOpeningCancel));
      await tester.pumpAndSettle();

      expect(find.text(l10n.helpChatOpeningTitle), findsNothing);
      expect(answered, isTrue);
      expect(
        result,
        isNull,
        reason: 'leaving the wait is not a conversation to open',
      );

      held.complete(null);
      await tester.pumpAndSettle();
    });

    testWidgets('an opened conversation closes it and is handed back', (
      WidgetTester tester,
    ) async {
      DmConversation? result;
      await tester.pumpWidget(
        host(
          open: () async => const DmConversation(id: 'conv-1'),
          onResult: (DmConversation? c) => result = c,
        ),
      );

      await tester.tap(find.text(l10n.helpChat));
      await tester.pumpAndSettle();

      expect(result?.id, 'conv-1');
      expect(
        find.text(l10n.helpChatOpeningTitle),
        findsNothing,
        reason: 'the thread is the next surface, not the wait behind it',
      );
    });

    testWidgets('nobody on chat is said here, with the hotline beside it', (
      WidgetTester tester,
    ) async {
      // FR-SUP-01: an empty roster is a real state. It used to be a snackbar, which slid
      // away and left the user on a screen whose chat row still looked ready.
      int calls = 0;
      await tester.pumpWidget(
        host(open: () async => null, onCall: () => calls++),
      );

      await tester.tap(find.text(l10n.helpChat));
      await tester.pumpAndSettle();

      expect(find.text(l10n.helpChatUnavailableTitle), findsOneWidget);
      expect(find.text(l10n.helpChatUnavailableCallBody), findsOneWidget);

      await tester.tap(find.text(l10n.helpCall));
      await tester.pumpAndSettle();

      expect(
        calls,
        1,
        reason: 'SF-26: the channel that still works is offered',
      );
      expect(find.text(l10n.helpChatUnavailableTitle), findsNothing);
    });

    testWidgets('a failed open can be retried without leaving the sheet', (
      WidgetTester tester,
    ) async {
      int attempts = 0;
      DmConversation? result;
      await tester.pumpWidget(
        host(
          open: () async {
            attempts++;
            if (attempts == 1) throw Exception('the connection dropped');
            return const DmConversation(id: 'conv-1');
          },
          onCall: () {},
          onResult: (DmConversation? c) => result = c,
        ),
      );

      await tester.tap(find.text(l10n.helpChat));
      await tester.pumpAndSettle();

      expect(find.text(l10n.helpChatFailedTitle), findsOneWidget);
      expect(find.text(l10n.helpChatFailedBody), findsOneWidget);

      await tester.tap(find.text(l10n.shellRetryAction));
      await tester.pumpAndSettle();

      expect(attempts, 2);
      expect(result?.id, 'conv-1');
    });

    testWidgets('with no hotline configured, no call control is drawn', (
      WidgetTester tester,
    ) async {
      // SF-08 refuses a control that is neither enabled nor explained, and FND-4 leaves
      // the hotline unset on some environments — staging has none.
      await tester.pumpWidget(host(open: () async => null));

      await tester.tap(find.text(l10n.helpChat));
      await tester.pumpAndSettle();

      expect(find.text(l10n.helpChatUnavailableTitle), findsOneWidget);
      expect(find.text(l10n.helpCall), findsNothing);
      expect(find.text(l10n.msgProfileClose), findsOneWidget);
      // And the sentence under it names what does work here, rather than a call that
      // cannot be made.
      expect(find.text(l10n.helpChatUnavailableMessageBody), findsOneWidget);
    });

    testWidgets('under Reduce Motion the ring is not drawn (SF-31)', (
      WidgetTester tester,
    ) async {
      final Completer<DmConversation?> held = Completer<DmConversation?>();
      await tester.pumpWidget(
        host(open: () => held.future, reduceMotion: true),
      );

      await tester.tap(find.text(l10n.helpChat));
      await tester.pumpAndSettle();

      // The words still say what is happening; an indeterminate loop adds nothing.
      expect(find.text(l10n.helpChatOpeningTitle), findsOneWidget);
      expect(find.byType(CircularProgressIndicator), findsNothing);

      held.complete(null);
      await tester.pumpAndSettle();
    });
  });

  group('WN297-T03 — the context note is a first line, not a repeated one', () {
    test('a thread that already has messages gets no second note', () async {
      // The roster is a snapshot, so two openings that race each other both believe they
      // are the first. The server's `open` gets *or creates* and answers the same thread
      // to both — and it says whether anything has been said in it.
      final FakeQChat qchat = FakeQChat(
        supportPeers: <DmPeer>[const DmPeer(id: 'ena-1', name: 'Support')],
        openAnswer: (String peerId) => DmConversation(
          id: 'conv-1',
          participantIds: <String>[peerId],
          lastMessagePreview: 'Where are you stuck?',
          lastMessageAt: DateTime.utc(2026, 10, 11, 9),
        ),
      );

      final DmConversation? conversation = await PlatformSupportChat(
        qchat,
      ).start(const SupportContext(routeName: 'help'));

      expect(conversation?.id, 'conv-1');
      expect(
        qchat.sent,
        isEmpty,
        reason: '"Opened from help" would land above what the user came to say',
      );
    });

    test('a conversation with nothing in it still gets its note', () async {
      final FakeQChat qchat = FakeQChat(
        supportPeers: <DmPeer>[const DmPeer(id: 'ena-1', name: 'Support')],
      );

      await PlatformSupportChat(
        qchat,
      ).start(const SupportContext(routeName: 'help'));

      expect(qchat.sent, <(String, String)>[
        ('opened-ena-1', 'Opened from help'),
      ]);
    });
  });
}
