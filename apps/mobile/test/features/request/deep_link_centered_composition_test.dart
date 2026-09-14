import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/invitation/domain/invitation_resolution.dart';
import 'package:mobile/features/invitation/presentation/screens/invitation_screen.dart';
import 'package:mobile/features/request/data/booking_invite.dart';
import 'package:mobile/features/request/presentation/screens/booking_invite_screen.dart';

Widget _app(
  Widget screen, {
  double scale = 1,
  Size size = const Size(390, 844),
}) => MaterialApp(
  theme: AppTheme.light(),
  locale: AppLocale.english,
  localizationsDelegates: AppL10n.localizationsDelegates,
  supportedLocales: AppLocale.supported,
  home: MediaQuery(
    data: MediaQueryData(size: size, textScaler: TextScaler.linear(scale)),
    child: screen,
  ),
);

BookingInviteScreen _booking({VoidCallback? onFindNotary}) =>
    BookingInviteScreen(
      invite: const ResolvedBookingInvite(
        outcome: BookingInviteOutcome.notFoundOrExpired,
      ),
      onContinue: (_) {},
      onFindNotary: onFindNotary ?? () {},
      onRetry: () {},
    );

InvitationScreen _invitation({VoidCallback? onHelp, VoidCallback? onBack}) =>
    InvitationScreen(
      invitation: const ResolvedInvitation(
        outcome: InvitationOutcome.emailMismatch,
        invitedEmail: 'maria@example.com',
      ),
      signedInEmail: 'juan@example.com',
      onOpen: () {},
      onGetHelp: onHelp ?? () {},
      onSwitchAccount: onHelp ?? () {},
      onBack: onBack ?? () {},
    );

void _expectNearCentered(
  WidgetTester tester,
  Finder composition,
  double center,
) {
  expect((tester.getRect(composition).center.dy - center).abs(), lessThan(64));
}

void main() {
  testWidgets('booking decision card and action center as one composition', (
    WidgetTester tester,
  ) async {
    int taps = 0;
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(_app(_booking(onFindNotary: () => taps++)));
    await tester.pumpAndSettle();

    final Finder composition = find.byKey(
      const Key('booking-invite-composition'),
    );
    _expectNearCentered(tester, composition, 422);
    expect(
      find.byKey(const Key('booking-invite-action')).hitTestable(),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const Key('booking-invite-action')));
    expect(taps, 1);
    expect(tester.takeException(), isNull);
  });

  testWidgets('invitation state and action center below persistent Back', (
    WidgetTester tester,
  ) async {
    int primaryTaps = 0;
    int backTaps = 0;
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      _app(_invitation(onHelp: () => primaryTaps++, onBack: () => backTaps++)),
    );
    await tester.pumpAndSettle();

    final Finder composition = find.byKey(const Key('invitation-composition'));
    final Rect back = tester.getRect(find.text('Back'));
    _expectNearCentered(tester, composition, (back.bottom + 844) / 2);
    expect(find.text('Back').hitTestable(), findsOneWidget);
    await tester.tap(find.byKey(const Key('invitation-primary-action')));
    await tester.tap(find.text('Back'));
    expect(primaryTaps, 1);
    expect(backTaps, 1);
    expect(tester.takeException(), isNull);
  });

  testWidgets('deep-link copy and actions reflow and remain reachable', (
    WidgetTester tester,
  ) async {
    addTearDown(() => tester.binding.setSurfaceSize(null));
    for (final double scale in <double>[1.5, 2, 3.1]) {
      for (final ({Widget screen, Key copy, Key action}) scenario
          in <({Widget screen, Key copy, Key action})>[
            (
              screen: _booking(),
              copy: const Key('booking-invite-final-content'),
              action: const Key('booking-invite-action'),
            ),
            (
              screen: _invitation(),
              copy: const Key('invitation-final-content'),
              action: const Key('invitation-primary-action'),
            ),
          ]) {
        await tester.binding.setSurfaceSize(const Size(375, 667));
        await tester.pumpWidget(
          _app(scenario.screen, scale: scale, size: const Size(375, 667)),
        );
        await tester.pumpAndSettle();
        final Finder copy = find.byKey(scenario.copy);
        await tester.ensureVisible(copy);
        await tester.pumpAndSettle();
        final Rect copyRect = tester.getRect(copy);
        expect(
          copyRect.bottom,
          greaterThan(0),
          reason: '$scale: ${scenario.copy}',
        );
        expect(copyRect.top, lessThan(667), reason: '$scale: ${scenario.copy}');
        final Finder action = find.byKey(scenario.action);
        await tester.ensureVisible(action);
        await tester.pumpAndSettle();
        expect(
          action.hitTestable(),
          findsOneWidget,
          reason: '$scale: ${scenario.action}',
        );
        expect(tester.takeException(), isNull, reason: 'text scale $scale');
      }
    }
  });
}
