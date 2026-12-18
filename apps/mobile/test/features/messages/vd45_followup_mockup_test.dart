import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/app.dart';
import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/navigation/app_shell.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/home/presentation/widgets/directory_cards.dart'
    show BlankProfilePainter;
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/messages/presentation/widgets/peer_profile_sheet.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';
import 'package:mobile/services/storage/theme_storage_service.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import 'support/qchat_harness.dart';

class _AlwaysOnline implements ConnectivityProbe {
  const _AlwaysOnline();
  @override
  Future<bool> isReachable() async => true;
  @override
  Future<Reachability> probe() async => Reachability.reachable;
}

class _AnswersEmpty implements HttpClientAdapter {
  const _AnswersEmpty();
  @override
  void close({bool force = false}) {}
  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async => ResponseBody.fromString(
    '{}',
    200,
    headers: <String, List<String>>{
      Headers.contentTypeHeader: <String>[Headers.jsonContentType],
    },
  );
}

/// VD-45 follow-up (Vencent): pill search beside a round compose button, no extra +,
/// first names only in the contacts strip, one-line names and previews, no verified
/// badges, and the shell's bottom nav hidden while a conversation is open.
void main() {
  const Color fill = Color(0xFFF1F3F6);

  DmConversation conv(String id, String peerId, String name, String preview) =>
      DmConversation(
        id: id,
        unreadCount: 0,
        participantIds: <String>['me', peerId],
        participantNames: <String>['Maria Client', name],
        lastMessagePreview: preview,
        lastMessageAt: DateTime.now(),
      );

  const String longPreview =
      'Please sign the deed of sale and send the signed copy back to me today';

  FakeQChat fake() =>
      FakeQChat(
          supportPeers: const <DmPeer>[
            DmPeer(id: 'desk-tech', name: 'QLegal Tech Team'),
            DmPeer(id: 'desk-sales', name: 'QLegal Sales'),
            DmPeer(id: 'desk-acct', name: 'QLegal Accounting'),
          ],
          threads: <String, List<DirectMessage>>{
            'c-1': <DirectMessage>[dm('m1', content: 'Good day')],
          },
        )
        ..conversationList = <DmConversation>[
          conv('c-1', 'p-1', 'Atty. Maria Santos', longPreview),
          conv('c-2', 'p-2', 'Sarah Reyes', 'Thank you'),
        ];

  Finder row(String id) => find.byKey(ValueKey<String>('qchat-row-$id'));

  group('VD-45 follow-up list', () {
    testWidgets('pill search and a round compose button on the same row', (
      WidgetTester tester,
    ) async {
      await pumpMessages(tester, qchat: fake());
      final Finder search = find.byKey(const Key('q-search-field'));
      final Finder compose = find.byKey(const Key('qchat-new-message'));
      final TextField field = tester.widget<TextField>(search);
      final InputDecoration d = field.decoration!;
      final OutlineInputBorder border = d.enabledBorder! as OutlineInputBorder;
      expect(border.borderRadius, BorderRadius.circular(999));
      expect(border.borderSide, BorderSide.none);
      expect(d.filled, isTrue);
      expect(d.fillColor, fill);
      expect(d.prefixIcon, isA<Icon>());

      final Material button = tester.widget<Material>(compose);
      expect(button.shape, isA<CircleBorder>());
      expect(button.color, fill);
      final Size s = tester.getSize(compose);
      expect(s.width, s.height);
      expect(
        (s.height - tester.getSize(search).height).abs(),
        lessThanOrEqualTo(1),
      );
      expect(
        (tester.getCenter(compose).dy - tester.getCenter(search).dy).abs(),
        lessThan(1),
      );
      expect(
        tester.getTopLeft(compose).dx,
        greaterThanOrEqualTo(tester.getTopRight(search).dx),
      );
      expect(
        find.descendant(of: compose, matching: find.byIcon(Icons.edit_square)),
        findsOneWidget,
      );
    });

    testWidgets('no extra + floating button on the Messages list', (
      WidgetTester tester,
    ) async {
      await pumpMessages(tester, qchat: fake());
      expect(find.byType(FloatingActionButton), findsNothing);
      expect(find.byIcon(Icons.add), findsNothing);
    });

    testWidgets('the strip shows first names and short desk labels, one line', (
      WidgetTester tester,
    ) async {
      await pumpMessages(tester, qchat: fake());
      expect(messagesStripFirstName('Atty. Maria Santos'), 'Maria');
      expect(messagesStripFirstName('Dr. Juan Cruz'), 'Juan');
      expect(messagesStripFirstName('Mrs Ana'), 'Ana');
      expect(messagesStripFirstName('Sarah Reyes'), 'Sarah');
      for (final (String key, String label) in <(String, String)>[
        ('tech', 'Tech Team'),
        ('accounting', 'Accounting'),
        ('sales', 'Sales'),
        ('ena', 'ENA'),
        ('p-1', 'Maria'),
        ('p-2', 'Sarah'),
      ]) {
        final Finder l = find.byKey(ValueKey<String>('qchat-strip-$key'));
        expect(l, findsOneWidget, reason: key);
        final Text t = tester.widget<Text>(l);
        expect(t.data, label, reason: key);
        expect(t.maxLines, 1, reason: key);
        expect(t.overflow, TextOverflow.ellipsis, reason: key);
      }
      expect(find.text('Atty.'), findsNothing);
      expect(find.byType(PeerVerifiedBadge), findsNothing);
      expect(find.byIcon(Icons.verified), findsNothing);
    });

    testWidgets('rows: no verified badge, one-line name and preview', (
      WidgetTester tester,
    ) async {
      await pumpMessages(tester, qchat: fake());
      expect(find.byType(PeerVerifiedBadge), findsNothing);
      expect(find.byIcon(Icons.verified), findsNothing);
      final Text name = tester.widget<Text>(
        find.descendant(
          of: row('c-1'),
          matching: find.text('Atty. Maria Santos'),
        ),
      );
      expect(name.maxLines, 1);
      expect(name.overflow, TextOverflow.ellipsis);
      final Text preview = tester.widget<Text>(
        find.descendant(of: row('c-1'), matching: find.text(longPreview)),
      );
      expect(preview.maxLines, 1);
      expect(preview.overflow, TextOverflow.ellipsis);
    });

    testWidgets('the thread header has no verified badge or call button', (
      WidgetTester tester,
    ) async {
      await pumpMessages(tester, qchat: fake(), conversationId: 'c-1');
      expect(find.byType(SupportChatScreen), findsOneWidget);
      expect(find.byType(PeerVerifiedBadge), findsNothing);
      expect(find.byIcon(Icons.verified), findsNothing);
      expect(find.byIcon(Icons.call), findsNothing);
      expect(find.byIcon(Icons.phone), findsNothing);
      final Text title = tester.widget<Text>(
        find.byKey(const Key('qchat-thread-title')),
      );
      expect(title.maxLines, 1);
      expect(title.overflow, TextOverflow.ellipsis);
      final Color incoming =
          (tester
                      .widget<Container>(
                        find.byKey(const Key('qchat-bubble-in')),
                      )
                      .decoration!
                  as BoxDecoration)
              .color!;
      expect(incoming, fill);
    });
    testWidgets(
      'no photo: the strip, rows and thread header use the ENP no-photo placeholder, never initials',
      (WidgetTester tester) async {
        void checkPlaceholder(Finder scope) {
          final Finder avatars =
              tester.widget(scope) is MessagesPlaceholderAvatar
              ? scope
              : find.descendant(
                  of: scope,
                  matching: find.byType(MessagesPlaceholderAvatar),
                );
          expect(avatars, findsWidgets);
          for (final Element e in avatars.evaluate()) {
            final Finder a = find.byWidget(e.widget);
            expect(
              find.descendant(of: a, matching: find.byType(Text)),
              findsNothing,
            );
            expect(
              find.descendant(of: a, matching: find.byType(ClipOval)),
              findsOneWidget,
            );
            final CustomPaint paint = tester.widget<CustomPaint>(
              find.descendant(
                of: a,
                matching: find.byKey(const Key('qchat-avatar-placeholder')),
              ),
            );
            expect(paint.painter, isA<BlankProfilePainter>());
          }
        }

        await pumpMessages(tester, qchat: fake());
        for (final String s in <String>['MS', 'SR', 'QT', 'AM', 'MA']) {
          expect(find.text(s), findsNothing, reason: 'initials $s');
        }
        checkPlaceholder(find.byKey(const Key('qchat-contacts-strip')));
        checkPlaceholder(row('c-1'));
        checkPlaceholder(row('c-2'));

        await tester.tap(row('c-1'));
        await tester.pumpAndSettle();
        expect(find.byType(SupportChatScreen), findsOneWidget);
        checkPlaceholder(find.byKey(const Key('qchat-thread-avatar')));
        expect(find.text('MS'), findsNothing);
        expect(find.text('AM'), findsNothing);
      },
    );
  });

  group('VD-45 follow-up shell', () {
    testWidgets('an open conversation hides the bottom nav; Back restores it', (
      WidgetTester tester,
    ) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));
      SharedPreferences.setMockInitialValues(<String, Object>{});
      final SharedPreferences prefs = await SharedPreferences.getInstance();
      final Dio dio = Dio()..httpClientAdapter = const _AnswersEmpty();
      const UserProfile profile = UserProfile(
        id: 'me',
        name: 'Maria Client',
        email: 'maria@example.ph',
      );
      final ProviderContainer container = ProviderContainer(
        overrides: <Override>[
          sharedPreferencesProvider.overrideWithValue(prefs),
          dioProvider.overrideWithValue(dio),
          connectivityMonitorProvider.overrideWithValue(
            ConnectivityMonitor(probe: const _AlwaysOnline()),
          ),
          hasValidSessionProvider.overrideWithValue(true),
          hasCompletedOnboardingProvider.overrideWithValue(true),
          currentProfileProvider.overrideWith((Ref ref) async => profile),
          qChatProvider.overrideWithValue(fake()),
          supportPeersProvider.overrideWith(
            (Ref ref) async => const <DmPeer>[],
          ),
        ],
      );
      addTearDown(container.dispose);
      await tester.pumpWidget(
        UncontrolledProviderScope(container: container, child: const App()),
      );
      Future<void> settle() async {
        for (int i = 0; i < 6; i++) {
          await tester.pump(const Duration(milliseconds: 500));
        }
      }

      await settle();
      final GoRouter router = container.read(appRouterProvider);
      router.go(AppRoutes.messages);
      await settle();
      expect(find.byType(MessagesScreen), findsOneWidget);
      expect(find.byType(QClientNavBar), findsOneWidget);

      await tester.tap(row('c-1'));
      await settle();
      expect(find.byType(SupportChatScreen), findsOneWidget);
      expect(find.byType(QClientNavBar), findsNothing);
      expect(find.byType(QAppShell), findsOneWidget);
      expect(find.byKey(const Key('qchat-composer-field')), findsOneWidget);

      await tester.binding.handlePopRoute();
      await settle();
      expect(find.byType(SupportChatScreen), findsNothing);
      expect(find.byType(MessagesScreen), findsOneWidget);
      expect(find.byType(QClientNavBar), findsOneWidget);
    });
  });
}
