import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';

/// NTF-19 finding 5 — TalkBack puts its own ". " before the role it reads after a label,
/// so a label that already ends in a full stop was heard as "finishes.. Switch", and a
/// card whose body ended in one as "download.. Sep 27".
void main() {
  test(
    'parts are joined once, with no full stop doubled or left at the end',
    () {
      expect(
        QSemantics.spoken(<String?>[
          'Vibration',
          'A short buzz when something finishes.',
        ]),
        'Vibration. A short buzz when something finishes',
      );
      expect(
        QSemantics.spoken(<String?>[
          'Unread',
          'New message',
          'Open it to download.',
          'Sep 27, 2026',
        ]),
        'Unread. New message. Open it to download. Sep 27, 2026',
      );
    },
  );

  test('empty and missing parts are skipped, so nothing reads as ". ."', () {
    expect(
      QSemantics.spoken(<String?>['Unread', 'Title', '', null, '  ', 'Now']),
      'Unread. Title. Now',
    );
  });

  test(
    'a part already ending in ? or ! keeps it and is not given another stop',
    () {
      expect(QSemantics.spoken(<String?>['Ready?', 'Yes!']), 'Ready? Yes!');
    },
  );
}
