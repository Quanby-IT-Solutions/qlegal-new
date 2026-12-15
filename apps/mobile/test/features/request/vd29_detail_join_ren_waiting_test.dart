import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';

import 'vd29_round5_detail_test.dart' as r5;

/// VD-29 add-on: on the approved page, between payment confirmed and the REN
/// starting, the action is a disabled Join session and the quote-locked helper is
/// gone. Join session turns on once the appointment is `in_session`, picked up by
/// the 10 s foreground poll.
void main() {
  const Key action = Key('request-detail-review-quote');
  const Key helper = Key('request-detail-quote-helper');

  Future<AppL10n> en() => AppL10n.delegate.load(AppLocale.english);

  testWidgets('after payment, before in_session: Join session is disabled', (
    WidgetTester tester,
  ) async {
    await r5.pumpDetail(tester, 'confirmed');
    final AppL10n l10n = await en();
    final Finder button = find.byKey(action);
    expect(
      find.descendant(of: button, matching: find.text(l10n.reqQuoteJoinSession)),
      findsOneWidget,
    );
    expect(find.text(l10n.requestDetailReviewQuote), findsNothing);
    expect(tester.widget<FilledButton>(button).onPressed, isNull);
  });

  testWidgets('after payment, before in_session: no quote-locked helper', (
    WidgetTester tester,
  ) async {
    await r5.pumpDetail(tester, 'confirmed');
    final AppL10n l10n = await en();
    expect(find.byKey(helper), findsNothing);
    expect(find.text(l10n.requestDetailQuoteLocked), findsNothing);
  });

  testWidgets('at in_session: Join session is enabled', (
    WidgetTester tester,
  ) async {
    await r5.pumpDetail(tester, 'in_session');
    final AppL10n l10n = await en();
    final Finder button = find.byKey(action);
    expect(
      find.descendant(of: button, matching: find.text(l10n.reqQuoteJoinSession)),
      findsOneWidget,
    );
    expect(tester.widget<FilledButton>(button).onPressed, isNotNull);
    expect(find.byKey(helper), findsNothing);
  });

  testWidgets('the 10 s poll turns the disabled Join session on when the REN '
      'starts', (WidgetTester tester) async {
    final r5.Adapter a = await r5.pumpDetail(tester, 'confirmed');
    final Finder button = find.byKey(action);
    expect(tester.widget<FilledButton>(button).onPressed, isNull);
    a.bookingStatus = 'in_session';
    await tester.pump(const Duration(seconds: 11));
    for (int i = 0; i < 4; i++) {
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(tester.widget<FilledButton>(button).onPressed, isNotNull);
    expect(find.byKey(helper), findsNothing);
  });

  testWidgets('the approved page says Join session, never Join REN', (
    WidgetTester tester,
  ) async {
    await r5.pumpDetail(tester, 'in_session');
    expect(find.text('Join session'), findsOneWidget);
    expect(find.text('Join REN'), findsNothing);
  });

  testWidgets('closed after the session: Join session is disabled again', (
    WidgetTester tester,
  ) async {
    await r5.pumpDetail(tester, 'ended');
    final Finder button = find.byKey(action);
    expect(
      find.descendant(of: button, matching: find.text('Join session')),
      findsOneWidget,
    );
    expect(tester.widget<FilledButton>(button).onPressed, isNull);
  });

}
