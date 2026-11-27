import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// NTF-13 and NTF-18 — checks over the repository rather than over a widget.
void main() {
  Set<String> messageKeys(String path) =>
      (jsonDecode(File(path).readAsStringSync()) as Map<String, Object?>).keys
          .where((String k) => !k.startsWith('@'))
          .toSet();

  test(
    'NTF13-T01 the dead key notSupportReplyTitle is gone, and the catalogues still agree',
    () {
      final Set<String> en = messageKeys('lib/core/l10n/arb/app_en.arb');
      final Set<String> pseudo = messageKeys('lib/core/l10n/arb/app_en_XA.arb');

      expect(en, isNot(contains('notSupportReplyTitle')));
      expect(pseudo, isNot(contains('notSupportReplyTitle')));
      expect(
        File(
          'lib/core/l10n/arb/app_en.arb',
        ).readAsStringSync().contains('"@notSupportReplyTitle"'),
        isFalse,
      );
      expect(pseudo, en, reason: 'key parity between the two catalogues');
    },
  );

  test(
    'NTF18-T01 every NTF ticket from NTF-2 to NTF-17 has at least one named test',
    () {
      final List<File> tests = Directory('test')
          .listSync(recursive: true)
          .whereType<File>()
          .where((File f) => f.path.endsWith('_test.dart'))
          .toList();
      final String corpus = tests.map((File f) => f.readAsStringSync()).join();

      final List<String> uncovered = <String>[
        for (int n = 2; n <= 17; n++)
          if (!RegExp('NTF$n-T[0-9]+').hasMatch(corpus)) 'NTF-$n',
      ];
      expect(
        uncovered,
        isEmpty,
        reason: 'NTF-18: each ticket is covered by at least one NTFn-Tm test',
      );
    },
  );
}
