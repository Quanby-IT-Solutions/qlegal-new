import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/widgets/request_sent_screen.dart';

import '../../support/harness.dart';

const String _uuid = '25e22075-eb04-4ea7-860b-cafb1ebcc90f';

void main() {
  test('a bare uuid is shortened to eight upper-case characters', () {
    expect(const SubmittedRequest(id: _uuid).displayReference, '25E22075');
    expect(
      const SubmittedRequest(id: _uuid, reference: 'APT-9').displayReference,
      'APT-9',
    );
    expect(const SubmittedRequest(id: 'a1').displayReference, 'a1');
  });

  testWidgets('the sent screen never shows the raw id and keeps the list clear '
      'of the pinned action', (WidgetTester tester) async {
    await pumpComponent(
      tester,
      RequestSentScreen(
        request: const SubmittedRequest(id: _uuid),
        onDone: () {},
      ),
      chrome: PumpChrome.page,
      surfaceSize: const Size(402, 874),
    );
    await tester.pumpAndSettle();

    expect(find.text(_uuid), findsNothing);
    expect(find.text('25E22075'), findsOneWidget);

    final Rect action = tester.getRect(
      find.byKey(const Key('q-form-action-region')),
    );
    final Rect scroll = tester.getRect(
      find.byKey(const Key('q-form-content-scroll')),
    );
    // The scrolling content ends where the pinned action begins.
    expect(scroll.bottom, lessThanOrEqualTo(action.top));

    final Finder scrollable = find.descendant(
      of: find.byKey(const Key('q-form-content-scroll')),
      matching: find.byType(Scrollable),
    );
    await tester.drag(scrollable, const Offset(0, -2000));
    await tester.pumpAndSettle();
    final Rect heading = tester.getRect(find.text('What happens next?'));
    expect(heading.bottom, lessThanOrEqualTo(action.top));
  });
}
