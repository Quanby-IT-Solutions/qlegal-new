import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/session/data/session_runtime.dart';
import 'package:mobile/features/session/presentation/widgets/session_chat_panel.dart';

import '../../support/harness.dart';

/// Send posts one message per press.
///
/// The control is an `IconButton.filled`, which is outside the library's guard — its only
/// protection was `isSending`, and that comes back from the parent on the **next** frame.
/// Two presses inside one frame both passed it, and this posts into the record of a live
/// notarial session.
void main() {
  testWidgets('three presses send one message', (WidgetTester tester) async {
    final List<String> sent = <String>[];
    final Completer<bool> gate = Completer<bool>();

    await tester.binding.setSurfaceSize(const Size(402, 900));
    addTearDown(() => tester.binding.setSurfaceSize(null));

    await pumpComponentRaw(
      tester,
      SessionChatPanel(
        messages: const <SessionMessage>[],
        selfUserId: 'me',
        onClose: () {},
        onSend: (String body) {
          sent.add(body);
          return gate.future;
        },
      ),
    );

    await tester.enterText(find.byType(TextField), 'on the record');
    await tester.pump();

    final Finder send = find.byIcon(Icons.send);
    await tester.tap(send);
    await tester.tap(send);
    await tester.tap(send);
    await tester.pump();

    expect(
      sent,
      <String>['on the record'],
      reason: 'the same sentence must not be posted three times',
    );

    gate.complete(true);
    await tester.pump();
  });
}
