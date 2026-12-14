import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_typography.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_screen.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';

import '../support/evidence.dart';

/// The iPhone's largest text setting on the screens that cannot scroll (decided
/// 2026-10-07, Miguel): a fixed screen stops growing at 200%, a scrolling one keeps
/// growing, and neither splits a word or cuts a label short.
void main() {
  /// iOS "Accessibility extra extra extra large": 53 pt body over the default 17 pt.
  const double iosLargest = 53 / 17;
  const List<Size> phones = <Size>[Size(402, 874), Size(375, 667)];

  /// The font the app ships, not the evidence font: Montserrat sets wider than Roboto, and
  /// measured in Roboto the session room fitted at this size while the phone overflowed.
  Future<String> loadAppFont(WidgetTester tester) async {
    await ensureEvidenceFonts(tester); // the icon font
    await tester.runAsync(() async {
      final FontLoader loader = FontLoader(AppTypeScale.fontFamily);
      for (final String face in <String>[
        'Regular',
        'Medium',
        'SemiBold',
        'Bold',
      ]) {
        final File file = File('assets/fonts/montserrat/Montserrat-$face.ttf');
        loader.addFont(
          Future<ByteData>.value(ByteData.sublistView(file.readAsBytesSync())),
        );
      }
      await loader.load();
    });
    return AppTypeScale.fontFamily;
  }

  Future<void> pump(
    WidgetTester tester,
    Widget home, {
    required Size size,
    double textScale = iosLargest,
  }) async {
    final String family = await loadAppFont(tester);
    await tester.binding.setSurfaceSize(size);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    // The phone's own insets: the iPhone 17's status bar and home indicator, the SE's
    // status bar. The help button's band is added by the real SupportScope below.
    final EdgeInsets insets = size.height > 800
        ? const EdgeInsets.only(top: 62, bottom: 34)
        : const EdgeInsets.only(top: 20);
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(fontFamily: family),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(
              textScaler: TextScaler.linear(textScale),
              padding: insets,
              viewPadding: insets,
            ),
            child: SupportScope(child: child!),
          ),
          home: home,
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 100));
  }

  /// Text that a user cannot fully read: cut short, or a word split across lines.
  List<String> unreadable(WidgetTester tester) {
    final List<String> found = <String>[];
    void visit(RenderObject node) {
      if (node is RenderParagraph && node.attached && node.hasSize) {
        final String plain = node.text.toPlainText();
        if (node.didExceedMaxLines) found.add('cut short: "$plain"');
        for (final RegExpMatch word in RegExp(r'\S+').allMatches(plain)) {
          if (word.end - word.start < 2) continue;
          final Set<double> tops = <double>{
            for (final TextBox box in node.getBoxesForSelection(
              TextSelection(baseOffset: word.start, extentOffset: word.end),
            ))
              box.top.roundToDouble(),
          };
          if (tops.length > 1) found.add('split "${word.group(0)}"');
        }
      }
      node.visitChildren(visit);
    }

    tester.binding.rootElement?.renderObject?.visitChildren(visit);
    return found;
  }

  Widget room() => NotarialSessionScreen(
    state: const NotarialSessionState(),
    notaryName: 'Atty. Reyes',
    onToggle: (SessionControl _) {},
    onHelp: () {},
    onLeave: () {},
    onRejoin: () {},
    onDone: () {},
    onOpenChat: () {},
    isConsultation: true,
    hasCamera: false,
    hasMicrophone: false,
    onRetryMedia: () {},
    onMediaSettings: () {},
    consultationDocuments: const <ConsultationDocumentEntry>[
      ConsultationDocumentEntry(name: 'Lease agreement.pdf'),
    ],
  );

  for (final Size phone in phones) {
    final String at = '${phone.width.toInt()}x${phone.height.toInt()}';

    testWidgets('LT-T01 ($at): the session room at the largest text has every '
        'control on screen and nothing overflowing', (
      WidgetTester tester,
    ) async {
      final List<String> errors = <String>[];
      final FlutterExceptionHandler? previous = FlutterError.onError;
      FlutterError.onError = (FlutterErrorDetails d) =>
          errors.add(d.exceptionAsString().split('\n').first);
      try {
        await pump(tester, room(), size: phone);
      } finally {
        FlutterError.onError = previous;
      }
      expect(errors, isEmpty, reason: errors.join('\n'));
      for (final (String name, Finder control) in <(String, Finder)>[
        ('No microphone', find.byTooltip('No microphone')),
        ('No camera', find.byTooltip('No camera')),
        ('Leave', find.text('Leave')),
        // Speaker and Help are under More, as on web.
        ('More', find.byKey(const Key('session-tab-more'))),
      ]) {
        expect(
          control.hitTestable(),
          findsOneWidget,
          reason: '$name is not on screen',
        );
      }
      expect(unreadable(tester), isEmpty);
    });

    testWidgets('LT-T02 ($at): the room draws at 200% at most, so the larger '
        'setting looks exactly like 200%', (WidgetTester tester) async {
      await pump(tester, room(), size: phone);
      final double atLargest = tester.getSize(find.text('Leave')).height;
      expect(
        MediaQuery.textScalerOf(tester.element(find.text('Leave'))).scale(10),
        SessionLiveView.maxTextScale * 10,
      );
      await pump(tester, room(), size: phone, textScale: 2.0);
      expect(tester.getSize(find.text('Leave')).height, atLargest);
    });

    testWidgets('LT-T03 ($at): the lawyer quote sheet at the largest text splits '
        'no word and cuts no label short', (WidgetTester tester) async {
      await pump(
        tester,
        EnpQuoteSheet(
          record: EnpRecord(<String, dynamic>{
            'id': 'review-1',
            'title': 'Device pass: consultation, no document',
            'clientName': 'Test One',
            'status': 'pending',
            'sessionMode': 'remote',
            'appointmentPurpose': 'consultation',
            'quoteDurationMinutes': 30,
            'quoteFeePhp': 50,
            'proposedSlots': <String>[
              DateTime.now()
                  .add(const Duration(days: 2))
                  .toUtc()
                  .toIso8601String(),
            ],
            'files': <dynamic>[],
          }),
          onSend: (_) async {},
        ),
        size: phone,
      );
      final List<String> found = <String>[];
      final ScrollableState scroll = tester.state<ScrollableState>(
        find.byType(Scrollable).first,
      );
      // Walk the whole sheet, a screen at a time, so fields below the fold are read too.
      while (true) {
        found.addAll(unreadable(tester));
        // A floating label sits in the border's gap: on a second line it runs over the
        // value, which is what letting it wrap did on the phone.
        for (final String label in <String>[
          'Consultation duration',
          'Consultation fee (PHP)',
          'Notes to client (optional)',
        ]) {
          for (final Element e in find.text(label).evaluate()) {
            final RenderParagraph p = e.renderObject! as RenderParagraph;
            final Set<double> tops = <double>{
              for (final TextBox box in p.getBoxesForSelection(
                TextSelection(baseOffset: 0, extentOffset: label.length),
              ))
                box.top.roundToDouble(),
            };
            if (tops.length > 1) {
              found.add('label on ${tops.length} lines: "$label"');
            }
          }
        }
        final double before = scroll.position.pixels;
        scroll.position.jumpTo(
          (before + phone.height / 2).clamp(0, scroll.position.maxScrollExtent),
        );
        await tester.pump();
        if (scroll.position.pixels == before) break;
      }
      expect(found.toSet(), isEmpty);
    });
  }
}
