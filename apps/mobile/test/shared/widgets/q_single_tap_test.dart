import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// `WN-297` — a control cannot be spammed into doing its work twice.
///
/// Reported from a device: the Help screen's "Chat with us" row was pressed repeatedly
/// while it looked like nothing was happening, and every press opened a conversation and
/// pushed a screen — a stack of identical threads for the user, and a pile of openings for
/// the team at the other end. The guard belongs to the library, because the next control
/// to start slow work will not remember to write it.
void main() {
  group('an action that is still working', () {
    testWidgets('runs once however many taps land on it', (
      WidgetTester tester,
    ) async {
      int runs = 0;
      final Completer<void> working = Completer<void>();
      await pumpComponent(
        tester,
        QButton.primary(
          label: 'Chat with us',
          onPressed: () async {
            runs++;
            await working.future;
          },
        ),
      );

      await tester.tap(find.text('Chat with us'));
      await tester.pump();
      await tester.tap(find.text('Chat with us'));
      await tester.tap(find.text('Chat with us'));
      await tester.tap(find.text('Chat with us'));
      await tester.pump();

      expect(
        runs,
        1,
        reason: 'the taps that land while the first one is working are ignored',
      );

      // And the control comes back: the guard is "not twice at once", not "once ever".
      working.complete();
      await tester.pumpAndSettle();
      await tester.tap(find.text('Chat with us'));
      await tester.pump();
      expect(runs, 2);
    });

    testWidgets("is released when it fails, because retry is the user's tap", (
      WidgetTester tester,
    ) async {
      // Failure as a screen actually meets it: the action catches, shows what happened
      // and leaves the user to decide — so the control has to be pressable again.
      int runs = 0;
      Completer<void> attempt = Completer<void>();
      await pumpComponent(
        tester,
        QButton.primary(
          label: 'Chat with us',
          onPressed: () async {
            runs++;
            try {
              await attempt.future;
            } on Object {
              // The screen says so; this test only cares that the control reopens.
            }
          },
        ),
      );

      await tester.tap(find.text('Chat with us'));
      await tester.pump();
      attempt.completeError(Exception('the connection dropped'));
      await tester.pumpAndSettle();

      attempt = Completer<void>()..complete();
      await tester.tap(find.text('Chat with us'));
      await tester.pumpAndSettle();

      expect(runs, 2);
    });
  });

  testWidgets('an instant action still answers every tap', (
    WidgetTester tester,
  ) async {
    // Nothing changes for a control that finishes before the next tap can arrive —
    // otherwise the guard would start refusing taps people meant.
    int runs = 0;
    await pumpComponent(
      tester,
      QButton.primary(label: 'Continue', onPressed: () => runs++),
    );

    await tester.tap(find.text('Continue'));
    await tester.pump();
    await tester.tap(find.text('Continue'));
    await tester.pump();

    expect(runs, 2);
  });

  testWidgets('a null action leaves the control disabled', (
    WidgetTester tester,
  ) async {
    await pumpComponent(
      tester,
      const QSingleTap(action: null, builder: _buildRow),
    );

    expect(
      tester.widget<InkWell>(find.byType(InkWell)).onTap,
      isNull,
      reason: 'the guard hands on a null activation rather than an inert tap',
    );
  });
}

Widget _buildRow(BuildContext context, VoidCallback? activate) =>
    InkWell(onTap: activate, child: const Text('A row'));
