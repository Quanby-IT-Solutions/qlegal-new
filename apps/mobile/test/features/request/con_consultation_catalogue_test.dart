import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/presentation/widgets/appointment_cancel_sheet.dart';
import 'package:mobile/features/request/presentation/widgets/booking_quote_content.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_screen.dart';
import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// CON-19 (PAL-70) — the catalogue holds, and the consultation screens survive the longest strings at the
/// largest text size.
///
/// Every screen the consultation tickets changed is rendered in the pseudo-locale
/// (`app_en_XA.arb`: accented and padded to about 140%, wrapped in guillemets) at 2.0, the
/// largest contractual scale (`SnapshotHarness.contractualScales`). A layout overflow
/// raises during layout, so `takeException` catches it; a line cut short by `maxLines` is
/// read off every paragraph, since a clipped status is a lost status.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const double largest = 2.0;
  final DateTime at = DateTime.utc(2026, 10, 8, 2);

  Future<void> pump(WidgetTester tester, Widget child, {PumpChrome? chrome}) =>
      pumpComponent(
        tester,
        child,
        chrome: chrome ?? PumpChrome.page,
        theme: AppTheme.light(),
        locale: AppLocale.pseudo,
        textScale: largest,
      );

  void expectNothingCutOff(WidgetTester tester, {Finder? within}) {
    expect(tester.takeException(), isNull);
    final Finder text = find.byType(RichText, skipOffstage: false);
    final Iterable<RenderParagraph> paragraphs = tester
        .renderObjectList<RenderParagraph>(
          within == null
              ? text
              : find.descendant(
                  of: within,
                  matching: text,
                  skipOffstage: false,
                ),
        );
    expect(paragraphs, isNotEmpty);
    for (final RenderParagraph p in paragraphs) {
      expect(
        p.didExceedMaxLines,
        isFalse,
        reason: 'cut off: "${p.text.toPlainText()}"',
      );
    }
    // Proof the pseudo-locale is what rendered, not English.
    expect(
      paragraphs.any((RenderParagraph p) => p.text.toPlainText().contains('«')),
      isTrue,
    );
  }

  test(
    'CON19-T01: every English message has a pseudo-locale twin, and no more',
    () {
      Set<String> keys(String file) =>
          (jsonDecode(File('lib/core/l10n/arb/$file').readAsStringSync())
                  as Map<String, Object?>)
              .keys
              .where((String k) => !k.startsWith('@'))
              .toSet();
      final Set<String> en = keys('app_en.arb');
      final Set<String> xa = keys('app_en_XA.arb');
      expect(en.difference(xa), isEmpty, reason: 'in en, missing from en_XA');
      expect(xa.difference(en), isEmpty, reason: 'in en_XA, not in en');
      // The consultation keys, by name, so a parity pass that lost them all still fails.
      for (final String key in <String>[
        'docStatusConsultationComplete',
        'apptCancelReasonOtherLawyer',
        'vidEndedConsultationTitle',
        'reqQuoteConsultationTitle',
      ]) {
        expect(en, contains(key));
      }
    },
  );

  testWidgets('CON19-T02 booking: the consultation quote', (tester) async {
    await pump(
      tester,
      BookingQuoteContent(
        quote: BookingQuote(
          appointmentId: 'r1',
          isPaymentRequired: true,
          totalFeePhp: 129,
          isPaid: false,
          sessionMode: SessionMode.remote,
          purpose: AppointmentPurpose.consultation,
          durationMinutes: 90,
          scheduledAt: at,
        ),
        selectedSlot: null,
        isAccepted: false,
        isAwaitingPayment: false,
        onSlotSelected: (DateTime _) {},
      ),
      chrome: PumpChrome.component,
    );
    expectNothingCutOff(tester);
  });

  for (final bool closed in <bool>[false, true]) {
    testWidgets(
      'CON19-T02 session: the lobby, window ${closed ? 'closed' : 'open'}',
      (tester) async {
        await pump(
          tester,
          SessionLobbyScreen(
            readiness: SessionReadiness(
              results: const <CheckResult>[
                CheckResult.passed(ReadinessCheck.camera),
                CheckResult.passed(ReadinessCheck.microphone),
              ],
              hasConfirmedSelfView: true,
              hasConfirmedAudio: true,
            ),
            scheduledAt: at,
            onJoin: () {},
            onReschedule: () {},
            onRecheck: () {},
            onConfirmSelfView: () {},
            onConfirmAudio: () {},
            onBack: () {},
            consultation: LobbyConsultation(
              closesAt: at.add(const Duration(minutes: 90)),
              minutes: 90,
              isClosed: closed,
            ),
            onMessage: () {},
          ),
        );
        expectNothingCutOff(tester);
      },
    );
  }

  testWidgets('CON19-T02 ended: the consultation complete panel', (
    tester,
  ) async {
    await pump(
      tester,
      NotarialSessionScreen(
        state: const NotarialSessionState().ended(),
        notaryName: 'Atty. Maria Reyes',
        onToggle: (_) {},
        onHelp: () {},
        onLeave: () {},
        onRejoin: () {},
        onDone: () {},
        isConsultation: true,
      ),
    );
    expectNothingCutOff(tester);
  });

  testWidgets(
    'CON19-T02 documents: a consultation row in every consultation state',
    (tester) async {
      await pump(
        tester,
        Scaffold(
          body: DocumentListScreen(
            list: DocumentList(
              documents: <DocumentSummary>[
                for (final PlainStatus status in <PlainStatus>[
                  PlainStatus.waitingForNotary,
                  PlainStatus.quoteReady,
                  PlainStatus.consultationBooked,
                  PlainStatus.sessionLive,
                  PlainStatus.consultationComplete,
                ])
                  DocumentSummary(
                    id: status.name,
                    title: 'Consultation',
                    status: status,
                    purpose: AppointmentPurpose.consultation,
                    enpName: 'Atty. Maria Reyes',
                    scheduledAt: at,
                    durationMinutes: 90,
                  ),
              ],
            ),
            now: DateTime.utc(2026, 10, 6),
            onOpen: (_) {},
            onGetHelp: (_) {},
          ),
        ),
      );
      // The rows only. The status filter chips above them are not consultation copy, and
      // one of them is cut at 2.0 in plain English as well ("Waiting for notary  1"
      // exceeds its three lines), a pre-existing WN-227 / DES-20 defect reported
      // separately rather than hidden here.
      expectNothingCutOff(
        tester,
        within: find.byType(QCard, skipOffstage: false),
      );
    },
  );

  testWidgets('CON19-T02 cancel: the consultation cancel sheet', (
    tester,
  ) async {
    await pump(
      tester,
      AppointmentCancelSheet(
        appointmentId: 'a-1',
        isConsultation: true,
        loadPreview: (_) async => const CancelPreview(
          appointmentId: 'a-1',
          isFirstFreeCancellation: false,
          cancellationFeePhp: 50,
          deferFeeToNextQuotePhp: 50,
          creditToTokenPhp: 150,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expectNothingCutOff(tester);
  });
}
