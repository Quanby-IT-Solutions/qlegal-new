import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/notifications/data/notification_store.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// `WN-261` — "Just a moment" is a state the screen must be able to leave.
///
/// Arriving from a notification opens the named thread and never loads the list, so a
/// throw there left `_open` and `_conversations` both null — and `build` answers that with
/// `QLoadingView.standard`. A stale conversation id, a dropped connection or a refusal
/// produced a screen that said "We're getting this ready for you" until the user gave up.
class _RefusingMessages implements SupportMessages {
  _RefusingMessages({this.refuseThread = false, this.refuseList = false});

  final bool refuseThread;
  final bool refuseList;
  int threadAttempts = 0;

  @override
  Future<List<SupportPeer>> peers() async => const <SupportPeer>[];

  @override
  Future<SupportConversation> open(String peerId) async =>
      SupportConversation(id: peerId);

  @override
  Future<List<DirectMessage>> messages(String conversationId) async {
    threadAttempts++;
    if (refuseThread) throw FailureMapper.of(FailureKind.notFound);
    return <DirectMessage>[
      DirectMessage(
        id: 'm1',
        senderId: 'enp-1',
        senderName: 'Atty. Reyes',
        content: 'Hello',
        sentAt: DateTime.utc(2026, 9, 23),
      ),
    ];
  }

  @override
  Future<DirectMessage> send(String conversationId, String body) async =>
      throw FailureMapper.of(FailureKind.unknown);

  @override
  Future<void> markRead(String conversationId) async {}

  @override
  Future<List<SupportConversation>> conversations() async {
    if (refuseList) throw FailureMapper.of(FailureKind.offline);
    return const <SupportConversation>[];
  }

  @override
  Future<List<SupportConversation>> unread() async =>
      const <SupportConversation>[];
}

void main() {
  Future<void> pump(
    WidgetTester tester,
    SupportMessages messages, {
    String? conversationId,
    InMemorySecureStore? vault,
  }) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          supportMessagesProvider.overrideWithValue(messages),
          if (vault != null)
            notificationStorageProvider.overrideWithValue(vault),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          home: AnalyticsScope(
            service: AnalyticsService(
              sink: RecordingAnalyticsSink(),
              consent: AnalyticsConsent.unknown,
              releaseTag: const ReleaseTag(
                version: '1.0.0',
                build: '1',
                environment: 'test',
              ),
            ),
            child: MessagesRoute(onBack: () {}, conversationId: conversationId),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('a thread that will not open shows a way out, not a spinner', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await pump(
      tester,
      _RefusingMessages(refuseThread: true),
      conversationId: 'conv-gone',
    );

    expect(
      find.text(l10n.shellLoadingBody),
      findsNothing,
      reason: 'the screen must be able to leave "Just a moment"',
    );
    expect(find.byType(QErrorView), findsOneWidget);
  });

  testWidgets('and retrying means opening that thread again', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final _RefusingMessages messages = _RefusingMessages(refuseThread: true);
    await pump(tester, messages, conversationId: 'conv-gone');
    expect(messages.threadAttempts, 1);

    // **Retry must not quietly become "load the list".** The user asked for a message,
    // and answering a failed message with a different screen is how a retry teaches
    // people it does nothing.
    await tester.ensureVisible(find.text(l10n.shellRetryAction));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.shellRetryAction));
    await tester.pumpAndSettle();

    expect(messages.threadAttempts, 2);
  });

  testWidgets('`WN-263` — a conversation that is gone takes its card with it', (
    WidgetTester tester,
  ) async {
    // The card was stored when the message arrived, and nothing else would ever clear it:
    // the inbox is a record of events, and a deleted conversation raises none. Left alone
    // it 404s on every tap and every retry, for good.
    final InMemorySecureStore vault = InMemorySecureStore();
    final NotificationStore store = NotificationStore(vault);
    await store.saveInbox(
      NotificationInbox(<AppNotification>[
        AppNotification(
          id: supportConversationNotificationId('conv-gone'),
          category: NotificationCategory.message,
          title: 'New message',
          body: '',
          receivedAt: DateTime.utc(2026, 9, 23),
        ),
        // **The id actually on users' phones** (`WN-264`). Cards written before `WN-256`
        // are keyed `dm:<id>`, and removing only the new-style id left exactly the dead
        // card this is meant to clear.
        AppNotification(
          id: 'dm:conv-gone',
          category: NotificationCategory.message,
          title: 'New message',
          body: '',
          receivedAt: DateTime.utc(2026, 9, 22),
        ),
        // An unrelated card must survive.
        AppNotification(
          id: 'support-reply-conv-other',
          category: NotificationCategory.message,
          title: 'New message from someone else',
          body: '',
          receivedAt: DateTime.utc(2026, 9, 21),
        ),
      ]),
    );

    await pump(
      tester,
      _RefusingMessages(refuseThread: true),
      conversationId: 'conv-gone',
      vault: vault,
    );

    final List<AppNotification> left = (await store.readInbox()).notifications;
    expect(
      left.map((AppNotification n) => n.id),
      <String>['support-reply-conv-other'],
      reason: 'both keyings of the dead conversation go; nothing else does',
    );
  });

  testWidgets('a list that will not load shows a way out too', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await pump(tester, _RefusingMessages(refuseList: true));

    expect(find.text(l10n.shellLoadingBody), findsNothing);
    expect(find.byType(QErrorView), findsOneWidget);
  });

  testWidgets('and a thread that opens still opens', (
    WidgetTester tester,
  ) async {
    await pump(tester, _RefusingMessages(), conversationId: 'conv-7');

    expect(find.byType(SupportChatScreen), findsOneWidget);
    expect(find.byType(QErrorView), findsNothing);
  });
}
