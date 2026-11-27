import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/session_state.dart';
import 'package:mobile/features/session/presentation/widgets/session_live_view.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// `WN-246` — the live session had controls with no shape and actions with no order.
///
/// Reported from a device as "seems no design at all", and the render agreed: bare glyphs
/// on the bar with the words breaking mid-word underneath them, and above them a stack of
/// full-width buttons — up to three of them `QButton.primary` at once — touching each
/// other with no space, floating straight on the video.
///
/// These assertions are the decisions, not the pixels: one primary, real clearance, a
/// label that sets on one line, and a plate that spends its contrast on the state worth
/// noticing.
void main() {
  Widget view({
    bool canShareScreen = false,
    bool isMicrophoneOn = true,
    VoidCallback? onSign,
    VoidCallback? onManageDocuments,
    VoidCallback? onViewDocument,
    bool isConsultation = false,
  }) => MaterialApp(
    theme: AppTheme.light(),
    locale: AppLocale.english,
    localizationsDelegates: AppL10n.localizationsDelegates,
    supportedLocales: AppLocale.supported,
    home: Scaffold(
      body: SessionLiveView(
        state: NotarialSessionState(isMicrophoneOn: isMicrophoneOn),
        notaryName: 'Atty. Maria Reyes',
        onToggle: (SessionControl _) {},
        onHelp: () {},
        onLeave: () {},
        onRejoin: () {},
        hasCamera: true,
        hasMicrophone: true,
        canShareScreen: canShareScreen,
        isShowingScreenShare: false,
        unreadMessages: 0,
        signingStatusIsError: false,
        isConsultation: isConsultation,
        onSign: onSign,
        onManageDocuments: onManageDocuments,
        onViewDocument: onViewDocument,
      ),
    ),
  );

  Future<void> onAPhone(WidgetTester tester, Widget widget) async {
    await tester.binding.setSurfaceSize(const Size(390, 844));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(widget);
    await tester.pump();
  }

  group('WN246-T01 — the session asks for one thing at a time', () {
    testWidgets('only one action is primary, however many are available', (
      WidgetTester tester,
    ) async {
      await onAPhone(
        tester,
        view(
          onSign: () {},
          onViewDocument: () {},
          onManageDocuments: () {},
          isConsultation: true,
        ),
      );

      final Iterable<QButton> buttons = tester
          .widgetList<QButton>(find.byType(QButton))
          .where((QButton b) => b.variant == QButtonVariant.primary);
      expect(
        buttons,
        hasLength(1),
        reason:
            'DES-28 allows one primary per screen, and three identical royal-blue bars '
            'say nothing about which one matters',
      );
      expect(
        buttons.single.label,
        'Sign now',
        reason:
            'the signature the session is waiting on outranks reading and plotting',
      );
    });

    testWidgets('the others are still offered, at a lower weight', (
      WidgetTester tester,
    ) async {
      await onAPhone(
        tester,
        view(onSign: () {}, onViewDocument: () {}, onManageDocuments: () {}),
      );

      for (final Key key in <Key>[
        const Key('session-live-read-document'),
        const Key('session-enp-documents'),
      ]) {
        final QButton button = tester.widget<QButton>(find.byKey(key));
        expect(button.variant, QButtonVariant.secondary, reason: '$key');
        expect(button.onPressed, isNotNull, reason: '$key');
      }
    });

    testWidgets('stacked actions keep SF-11 clearance between them', (
      WidgetTester tester,
    ) async {
      await onAPhone(tester, view(onSign: () {}, onViewDocument: () {}));

      final Rect sign = tester.getRect(
        find.byKey(const Key('session-sign-action')),
      );
      final Rect read = tester.getRect(
        find.byKey(const Key('session-live-read-document')),
      );
      expect(
        read.top - sign.bottom,
        greaterThanOrEqualTo(AppSizing.minNeighbourSpacing),
        reason: 'these were in adjacent Paddings with no gap at all',
      );
    });

    testWidgets('with nothing to do, no plate is drawn over the video', (
      WidgetTester tester,
    ) async {
      await onAPhone(tester, view());
      expect(find.byKey(const Key('session-action-dock')), findsNothing);
    });
  });

  group('WN246-T02 — the control labels set on one line', () {
    testWidgets('the approved five stay on one row', (
      WidgetTester tester,
    ) async {
      await onAPhone(tester, view());

      final double muteY = tester
          .getCenter(find.byKey(const Key('session-control-microphone')))
          .dy;
      final double endY = tester
          .getCenter(find.byKey(const Key('session-control-leave')))
          .dy;
      expect(muteY, endY, reason: 'five fit across a 390 pt phone');
    });

    testWidgets('a sixth breaks the row rather than the words', (
      WidgetTester tester,
    ) async {
      await onAPhone(tester, view(canShareScreen: true));

      final double muteY = tester
          .getCenter(find.byKey(const Key('session-control-microphone')))
          .dy;
      final double endY = tester
          .getCenter(find.byKey(const Key('session-control-leave')))
          .dy;
      expect(
        endY,
        greaterThan(muteY),
        reason:
            'six across leaves 53 pt a column and "Unmute" breaks in half there — the '
            'state the bar shipped in wherever a screen can be shared',
      );

      for (final String control in <String>[
        'microphone',
        'camera',
        'screenShare',
      ]) {
        expect(
          tester.getSize(find.byKey(Key('session-control-$control'))).width,
          greaterThanOrEqualTo(AppSizing.minTouchTarget + AppSpacing.md),
          reason: control,
        );
      }
    });

    testWidgets('ending the session keeps its own clearance', (
      WidgetTester tester,
    ) async {
      await onAPhone(tester, view());

      final Rect help = tester.getRect(
        find.byKey(const Key('session-control-help')),
      );
      final Rect end = tester.getRect(
        find.byKey(const Key('session-control-leave')),
      );
      expect(
        end.left - help.right,
        greaterThanOrEqualTo(AppSizing.destructiveNeighbourSpacing),
        reason:
            'SF-11 wants 16 around a destructive action; the row had none between any of '
            'them, so End sat flush against Help',
      );
    });
  });

  group('WN246-T03 — the loud plate marks the state worth noticing', () {
    Color plateOf(WidgetTester tester, String control) {
      final DecoratedBox box = tester.widget<DecoratedBox>(
        find
            .descendant(
              of: find.byKey(Key('session-control-$control')),
              matching: find.byType(DecoratedBox),
            )
            .first,
      );
      return (box.decoration as BoxDecoration).color!;
    }

    testWidgets('a muted microphone is the solid one, a live one is quiet', (
      WidgetTester tester,
    ) async {
      final ColorScheme scheme = AppTheme.light().colorScheme;

      await onAPhone(tester, view(isMicrophoneOn: false));
      expect(
        plateOf(tester, 'microphone'),
        scheme.onInverseSurface,
        reason:
            'the one question anyone asks mid-call is whether their mic is off',
      );

      await onAPhone(tester, view(isMicrophoneOn: true));
      expect(
        plateOf(tester, 'microphone'),
        isNot(scheme.onInverseSurface),
        reason:
            'filling the plate for the normal state lit three of the five and left the '
            'exception looking ordinary',
      );
    });

    testWidgets('ending the session never borrows another control\'s plate', (
      WidgetTester tester,
    ) async {
      await onAPhone(tester, view(isMicrophoneOn: false));
      expect(
        plateOf(tester, 'leave'),
        AppTheme.light().colorScheme.errorContainer,
      );
      expect(plateOf(tester, 'leave'), isNot(plateOf(tester, 'microphone')));
    });
  });
}
