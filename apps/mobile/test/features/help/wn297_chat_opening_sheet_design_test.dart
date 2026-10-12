import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/help/presentation/widgets/chat_opening_sheet.dart';
import 'package:mobile/features/messages/data/qchat.dart';

import '../../support/harness.dart';
import '../../support/snapshot_harness.dart';

/// `WN-297` — the chat wait, at every scale and in each of its three states.
///
/// Through the FND-2 harness rather than a test of its own: a surface a user reads while
/// they wait is a surface that has to survive 200% text, bold text, high contrast and the
/// pseudo-locale, and this is the one capture path that checks all of them and writes the
/// evidence PNGs.
void main() {
  /// A conversation that never arrives: the sheet stays in its opening state, which is
  /// the state the harness should see it in.
  Future<DmConversation?> never() => Completer<DmConversation?>().future;

  Widget sheet({required Future<DmConversation?> Function() open}) =>
      ChatOpeningSheet(
        open: open,
        onDismiss: () {},
        onOpened: (DmConversation _) {},
        onCall: () {},
      );

  testWidgets('WN297-D01 — the wait survives every scale', (
    WidgetTester tester,
  ) async {
    await SnapshotHarness.verify(
      tester,
      name: 'wn-297/chat-opening',
      builder: (BuildContext context) => sheet(open: never),
      // **Bare, not the component chrome.** A sheet owns its own scrolling, and wrapping
      // it in the harness's scroll view would hide exactly the overflow this checks for.
      chrome: PumpChrome.bare,
    );
  });

  testWidgets('WN297-D02 — and so does "nobody is on chat"', (
    WidgetTester tester,
  ) async {
    // The ending with the most content: a title, two sentences and two actions.
    await SnapshotHarness.verify(
      tester,
      name: 'wn-297/chat-unavailable',
      builder: (BuildContext context) => sheet(open: () async => null),
      chrome: PumpChrome.bare,
    );
  });

  testWidgets('WN297-D03 — and so does the failure, which carries three', (
    WidgetTester tester,
  ) async {
    await SnapshotHarness.verify(
      tester,
      name: 'wn-297/chat-failed',
      builder: (BuildContext context) =>
          sheet(open: () async => throw Exception('the connection dropped')),
      chrome: PumpChrome.bare,
    );
  });

  testWidgets('WN297-D04 — the longest-string sample fits too', (
    WidgetTester tester,
  ) async {
    await SnapshotHarness.verifyPseudoLocalised(
      tester,
      name: 'wn-297/chat-unavailable',
      builder: (BuildContext context) => sheet(open: () async => null),
      chrome: PumpChrome.bare,
    );
  });
}
