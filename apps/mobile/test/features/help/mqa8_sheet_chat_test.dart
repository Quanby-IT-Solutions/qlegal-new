import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/auth/auth_provider.dart';
import 'package:mobile/core/auth/session_controller.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';

/// MQA-8 F3 (device walk 2026-10-21, stg-qlegal): the support sheet's "Chat with us" did
/// nothing, because `supportChatOpenerProvider` answered `null` for good and
/// `SupportScope` fell back to a no-op. Signed in it now opens the support chat; signed
/// out there is no chat to open, so the tile goes and the Call card says so.
void main() {
  const SupportContact none = SupportContact(hotline: '', hours: '');

  Future<void> pump(WidgetTester tester, {SupportChatOpener? opener}) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          supportContactProvider.overrideWithValue(none),
          supportChatOpenerProvider.overrideWithValue(opener),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => SupportScope(
            isOffline: false,
            dialler: (Uri _) async => true,
            child: child ?? const SizedBox.shrink(),
          ),
          home: const Scaffold(body: SizedBox.expand()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    // VD-29: the floating pill is removed; open the help sheet directly.
    SupportScope.openFrom(tester.element(find.byType(Scaffold).first));
    await tester.pumpAndSettle();
  }

  testWidgets(
    'MQA8-F3-T01 signed out: no chat tile, and the Call card says why',
    (WidgetTester tester) async {
      await pump(tester);

      expect(find.text('Chat with us'), findsNothing);
      expect(
        find.text(
          "Our phone line isn't set up in this version yet. Once you're signed in, "
          'you can chat with our team.',
        ),
        findsOneWidget,
      );
      // The signed-in sentence points at a tile that is not on this sheet.
      expect(find.textContaining('Chat with us instead'), findsNothing);
    },
  );

  testWidgets(
    'MQA8-F3-T02 signed in: the tile calls the opener, sheet closed first',
    (WidgetTester tester) async {
      final List<SupportContext> opened = <SupportContext>[];
      await pump(
        tester,
        opener: (SupportContext context) async => opened.add(context),
      );

      expect(find.textContaining('Chat with us instead'), findsOneWidget);
      await tester.tap(find.text('Chat with us'));
      await tester.pumpAndSettle();

      expect(opened, hasLength(1));
      // The sheet is drawn above the Navigator: left open, it would cover the chat.
      expect(find.text('Need help?'), findsNothing);
    },
  );

  group('MQA8-F3-T03 the provider follows the session', () {
    for (final SessionStatus status in SessionStatus.values) {
      final bool expectOpener =
          status == SessionStatus.active || status == SessionStatus.expiring;
      test('${status.name}: ${expectOpener ? 'an opener' : 'null'}', () {
        final ProviderContainer container = ProviderContainer(
          overrides: [
            sessionStatusControllerProvider.overrideWith(
              () => _FixedStatus(status),
            ),
          ],
        );
        addTearDown(container.dispose);

        expect(container.read(supportChatOpenerProvider) != null, expectOpener);
      });
    }
  });
}

class _FixedStatus extends SessionStatusController {
  _FixedStatus(this._status);

  final SessionStatus _status;

  @override
  SessionStatus build() => _status;
}
