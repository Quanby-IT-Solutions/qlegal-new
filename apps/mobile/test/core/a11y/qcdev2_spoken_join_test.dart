import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';

/// QC-DEV-2 (PAL-124): a spoken label never reads two full stops in a row.
///
/// `QSemantics.spoken` already existed (NTF-19 finding 5, CON-DEV-16); ten labels still
/// built themselves with a bare `join('. ')`, so text that ended in its own full stop was
/// read "looking into it.. Ticket".
void main() {
  group('QCDEV2-T01 — between parts', () {
    test('a part that ends a sentence is not given a second stop', () {
      expect(
        QSemantics.spoken(<String>['We are looking into it.', 'Ticket 12']),
        'We are looking into it. Ticket 12',
      );
      expect(
        QSemantics.spoken(<String>['Did it go?', '9:00 AM']),
        'Did it go? 9:00 AM',
      );
      expect(QSemantics.spoken(<String>['Done!', 'Seen']), 'Done! Seen');
      expect(
        QSemantics.spoken(<String>['Sending…', 'later']),
        'Sending… later',
      );
    });

    test('any other part is followed by ". ", as before', () {
      expect(
        QSemantics.spoken(<String>['Messages', '3 unread']),
        'Messages. 3 unread',
      );
    });

    test('blank and missing parts are skipped', () {
      expect(QSemantics.spoken(<String?>['a', null, '  ', 'b']), 'a. b');
    });
  });

  test('QCDEV2-T02 — no label in lib/ is built with a bare join(\'. \')', () {
    final List<String> offenders = <String>[
      for (final FileSystemEntity f in Directory(
        'lib',
      ).listSync(recursive: true))
        if (f is File && f.path.endsWith('.dart'))
          for (final (int i, String line) in f.readAsLinesSync().indexed)
            if (line.contains("join('. ')") &&
                !line.trimLeft().startsWith('//'))
              '${f.path}:${i + 1}',
    ];
    expect(offenders, isEmpty);
  });
}
