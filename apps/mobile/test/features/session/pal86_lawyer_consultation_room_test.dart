import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_controls.dart';

import '../../support/harness.dart';

/// PAL-86 (CON-DEV-7): the lawyer's consultation room at large text, and what the lawyer
/// is shown in it.
void main() {
  /// Every word of [text] sits on one line: its boxes share one top.
  void expectNoWordSplit(WidgetTester tester, String text) {
    final RenderParagraph paragraph = tester.renderObject<RenderParagraph>(
      find.text(text),
    );
    int at = 0;
    for (final String word in text.split(' ')) {
      final int start = text.indexOf(word, at);
      at = start + word.length;
      final Set<double> tops = <double>{
        for (final TextBox box in paragraph.getBoxesForSelection(
          TextSelection(baseOffset: start, extentOffset: at),
        ))
          box.top,
      };
      expect(tops, hasLength(1), reason: '"$word" in "$text" is split');
    }
  }

  testWidgets('PAL86-T01: at 2.0 text the control labels never split a word', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      SessionLiveControls(
        state: const NotarialSessionState(),
        onToggle: (_) {},
        onHelp: () {},
        onLeave: () {},
        hasCamera: true,
        hasMicrophone: true,
        canShareScreen: true,
        isConsultation: true,
      ),
      textScale: 2.0,
    );
    final Iterable<Text> labels = tester.widgetList<Text>(
      find.descendant(
        of: find.byType(SessionLiveControls),
        matching: find.byType(Text),
      ),
    );
    expect(labels, isNotEmpty);
    for (final Text label in labels) {
      expectNoWordSplit(tester, label.data!);
    }
  });

  testWidgets(
    'PAL86-T02: at 2.0 text the waiting title stays clear of the self-view',
    (WidgetTester tester) async {
      await pumpComponent(
        tester,
        NotarialSessionScreen(
          state: const NotarialSessionState(phase: ConnectionPhase.connected),
          notaryName: 'Waiting for participants',
          onToggle: (_) {},
          onHelp: () {},
          onLeave: () {},
          onRejoin: () {},
          onDone: () {},
          isConsultation: true,
          selfView: const ColoredBox(
            key: Key('pal86-self-view'),
            color: Colors.black,
          ),
        ),
        chrome: PumpChrome.page,
        theme: AppTheme.light(),
        textScale: 2.0,
      );
      final Rect title = tester.getRect(find.text('Waiting for participants'));
      final Rect self = tester.getRect(
        find.byKey(const Key('pal86-self-view')),
      );
      expect(title.overlaps(self), isFalse, reason: '$title vs $self');
    },
  );

  /// The lawyer's room as the route builds it: the signing line and the plotting
  /// handler come from the route's own decisions, so a render here follows them.
  Future<void> pumpLawyerRoom(
    WidgetTester tester, {
    required bool isConsultation,
  }) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    await pumpComponent(
      tester,
      NotarialSessionScreen(
        state: const NotarialSessionState(phase: ConnectionPhase.connected),
        notaryName: 'Waiting for participants',
        onToggle: (_) {},
        onHelp: () {},
        onLeave: () {},
        onRejoin: () {},
        onDone: () {},
        isConsultation: isConsultation,
        signingStatus: isConsultation
            ? NotarialSessionRoute.consultationSigningLine(l10n, isEnp: true)
            : null,
        onManageDocuments:
            NotarialSessionRoute.offersDocumentPlotting(
              isEnp: true,
              hasAppointment: true,
              isConsultation: isConsultation,
            )
            ? () {}
            : null,
      ),
      chrome: PumpChrome.page,
      theme: AppTheme.light(),
      textScale: 2.0,
      // The phone the device pass ran on. At the smallest supported screen (375x667)
      // the lawyer's room does not fit at 2.0: reported on PAL-86, 2026-10-08.
      surfaceSize: const Size(402, 874),
    );
  }

  testWidgets(
    "PAL86-T05: at 2.0 text the lawyer's room shows the lawyer line, never the "
    "client's",
    (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      await pumpLawyerRoom(tester, isConsultation: true);
      expect(find.text(l10n.vidSignConsultationViewOnlyLawyer), findsOneWidget);
      expect(find.text(l10n.vidSignConsultationViewOnly), findsNothing);
    },
  );

  testWidgets(
    'PAL86-T06: at 2.0 text the lawyer room offers plotting on a notarisation, '
    'never on a consultation',
    (WidgetTester tester) async {
      await pumpLawyerRoom(tester, isConsultation: true);
      expect(find.byKey(const Key('session-enp-documents')), findsNothing);

      await pumpLawyerRoom(tester, isConsultation: false);
      expect(find.byKey(const Key('session-enp-documents')), findsOneWidget);
    },
  );

  test(
    'PAL86-T03: the lawyer gets the lawyer line; the client keeps hers',
    () async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      expect(
        NotarialSessionRoute.consultationSigningLine(l10n, isEnp: true),
        l10n.vidSignConsultationViewOnlyLawyer,
      );
      expect(
        NotarialSessionRoute.consultationSigningLine(l10n, isEnp: false),
        l10n.vidSignConsultationViewOnly,
      );
      expect(
        l10n.vidSignConsultationViewOnlyLawyer,
        isNot(contains('Your lawyer')),
      );
    },
  );

  test(
    'PAL86-T04: plotting is offered on a notarisation, never a consultation',
    () {
      expect(
        NotarialSessionRoute.offersDocumentPlotting(
          isEnp: true,
          hasAppointment: true,
          isConsultation: false,
        ),
        isTrue,
      );
      expect(
        NotarialSessionRoute.offersDocumentPlotting(
          isEnp: true,
          hasAppointment: true,
          isConsultation: true,
        ),
        isFalse,
      );
      expect(
        NotarialSessionRoute.offersDocumentPlotting(
          isEnp: false,
          hasAppointment: true,
          isConsultation: false,
        ),
        isFalse,
      );
    },
  );
}
