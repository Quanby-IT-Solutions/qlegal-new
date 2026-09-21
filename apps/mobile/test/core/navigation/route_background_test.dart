import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// `WN-103` — twenty screens painted no background at all.
///
/// NAV-1's shell is a `Scaffold`, so the four routes inside it have always sat on a painted
/// surface. Every other route was on its own, and screens are deliberately transparent
/// `Material`s — the snapshot harness pumps them into an unbounded viewport, where a
/// `Scaffold` would demand infinite height. So outside the shell they rendered over
/// nothing: a black page with light cards on it.
///
/// The fix belongs to `app.dart`, which is the one wrapper every route passes through. This
/// asserts it stays there, because the failure is invisible in every widget test — those
/// pump a screen inside a `MaterialApp`, which paints its own surface.
void main() {
  test('the app paints a surface behind every route', () {
    final String app = File('lib/app.dart')
        .readAsStringSync()
        .split('\n')
        .where((String line) => !line.trimLeft().startsWith('//'))
        .join('\n');

    // Inside `builder`, so it wraps the Navigator and therefore every route — including
    // the ones outside NAV-1's shell, which is the whole point.
    final int builderAt = app.indexOf(
      'builder: (BuildContext context, Widget? child)',
    );
    expect(builderAt, greaterThan(-1), reason: 'the route wrapper moved');

    final String wrapper = app.substring(builderAt, builderAt + 200);
    expect(
      wrapper.contains('Material(') &&
          wrapper.contains('Theme.of(context).colorScheme.surface'),
      isTrue,
      reason:
          'nothing paints behind a route outside the shell, so screens render over the '
          'void — a black page with light cards on it',
    );
  });
}
