import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';

import '../../support/evidence.dart';
import '../../support/harness.dart';

/// PAL-85 (CON-DEV-6): at 200% text the floating "Get help" pill covered the lowest
/// pinned action, and the lobby's pinned panel took half the screen.
void main() {
  Future<void> pumpWithPill(
    WidgetTester tester,
    Widget home, {
    double textScale = 2.0,
  }) async {
    // The evidence font (Roboto), not the test font: the test font draws every glyph as
    // a full square, which roughly doubles the wrapped height of a sentence.
    final String? family = await ensureEvidenceFonts(tester);
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(fontFamily: family),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: TextScaler.linear(textScale)),
            child: SupportScope(child: child!),
          ),
          home: home,
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Rect pill(WidgetTester tester) => tester.getRect(
    find
        .ancestor(
          of: find.byIcon(Icons.support_agent),
          matching: find.byType(Material),
        )
        .first,
  );

  Widget quote() => BookingQuoteScreen(
    quote: const BookingQuote(
      appointmentId: 'r1',
      isPaymentRequired: false,
      totalFeePhp: 0,
      isPaid: true,
      purpose: AppointmentPurpose.consultation,
      sessionMode: SessionMode.remote,
      durationMinutes: 30,
      status: 'approved',
    ),
    isAccepted: true,
    onAccept: (DateTime? _) {},
    onCancelBooking: () {},
    onCancel: () {},
    onBack: () {},
  );

  Widget lobby({bool confirmed = true}) => SessionLobbyScreen(
    readiness: SessionReadiness(
      results: const <CheckResult>[
        CheckResult.passed(ReadinessCheck.camera),
        CheckResult.passed(ReadinessCheck.microphone),
      ],
      hasConfirmedSelfView: confirmed,
      hasConfirmedAudio: confirmed,
    ),
    scheduledAt: DateTime.now(),
    onJoin: () {},
    onReschedule: () {},
    onRecheck: () {},
    onConfirmSelfView: () {},
    onConfirmAudio: () {},
    onBack: () {},
    consultation: LobbyConsultation(
      closesAt: DateTime.now().add(const Duration(hours: 1)),
      minutes: 60,
    ),
    onMessage: () {},
  );

  for (final double scale in <double>[1.0, 2.0]) {
    testWidgets(
      'PAL85-T01: at ${(scale * 100).round()}% "Cancel this booking" is not '
      'under the help pill',
      (WidgetTester tester) async {
        await pumpWithPill(tester, quote(), textScale: scale);
        final Rect cancel = tester.getRect(
          find.byKey(const Key('booking-quote-cancel-booking')),
        );
        expect(cancel.overlaps(pill(tester)), isFalse, reason: '$cancel');
      },
    );

    testWidgets(
      'PAL85-T02: at ${(scale * 100).round()}% "Book a new consultation" is '
      'not under the help pill',
      (WidgetTester tester) async {
        await pumpWithPill(tester, lobby(), textScale: scale);
        final Finder bookNew = find.text('Book a new consultation');
        await tester.ensureVisible(bookNew);
        await tester.pumpAndSettle();
        final Rect at = tester.getRect(bookNew);
        expect(at.overlaps(pill(tester)), isFalse, reason: '$at');
      },
    );
  }

  testWidgets(
    'PAL85-T03: at 200% the lobby pins only Join and its reason; the way out '
    'moves into the content, after the readiness checks',
    (WidgetTester tester) async {
      await pumpWithPill(tester, lobby(confirmed: false));
      final Finder region = find.byKey(const Key('q-form-action-region'));
      expect(
        find.descendant(
          of: region,
          matching: find.text('Book a new consultation'),
        ),
        findsNothing,
      );
      expect(
        tester
            .widgetList<Text>(
              find.descendant(of: region, matching: find.byType(Text)),
            )
            .map((Text t) => t.data),
        <String>[
          'Join session',
          'Confirm you can be seen and heard before joining.',
        ],
      );
      // Still reachable, at the end of the scrolling content.
      final Finder bookNew = find.text('Book a new consultation');
      expect(bookNew, findsOneWidget);
      await tester.ensureVisible(bookNew);
      await tester.pumpAndSettle();
      expect(tester.getRect(bookNew).overlaps(pill(tester)), isFalse);
    },
  );

  testWidgets('PAL85-T04: at 100% the lobby still pins the way out', (
    WidgetTester tester,
  ) async {
    await pumpWithPill(tester, lobby(), textScale: 1.0);
    expect(
      find.descendant(
        of: find.byKey(const Key('q-form-action-region')),
        matching: find.text('Book a new consultation'),
      ),
      findsOneWidget,
    );
  });
}
