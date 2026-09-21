import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Every Google sign-in control is Google's own button, not one of ours.
///
/// **Google's branding guidelines rule out the alternative twice.** Using "the Google icon
/// or logo by itself without the button boundary and without text" is listed among the
/// things not to do, and a custom button must additionally be set in Google Sans Medium on
/// a white, light, dark or neutral background — which our design system's secondary button
/// is not. The supplied asset is pre-approved and settles both.
///
/// A source-level check, because the failure mode is a *new* Google control added to a
/// screen that does not exist yet, and no widget test can cover one of those.
///
/// @see https://developers.google.com/identity/branding-guidelines
void main() {
  test('no Google control is rebuilt out of our own button', () {
    // The catalogue labels a Google control can carry. New copy would have to come from
    // the catalogue too, so this stays exhaustive.
    const List<String> googleLabels = <String>[
      'l10n.signInWithGoogle',
      'l10n.onbUseGoogleAction',
      'context.l10n.signInWithGoogle',
      'context.l10n.onbUseGoogleAction',
    ];

    final List<String> homeMade = <String>[];

    for (final FileSystemEntity entity in Directory(
      'lib',
    ).listSync(recursive: true)) {
      if (entity is! File || !entity.path.endsWith('.dart')) continue;
      if (entity.path.contains('/l10n/')) continue;
      final String source = entity.readAsStringSync();

      for (final String label in googleLabels) {
        int from = 0;
        while (true) {
          final int at = source.indexOf(label, from);
          if (at < 0) break;
          from = at + 1;

          // A Google label passed to `QButton` means somebody has rebuilt the control.
          // Passed as `semanticLabel` to `GoogleSignInButton` it is exactly right.
          final int open = source.lastIndexOf('QButton.', at);
          final int correct = source.lastIndexOf('GoogleSignInButton(', at);
          if (open > correct) {
            final int line =
                '\n'.allMatches(source.substring(0, at)).length + 1;
            homeMade.add('${entity.path}:$line');
          }
        }
      }
    }

    expect(
      homeMade,
      isEmpty,
      reason:
          'these are our button wearing Google copy, which their branding guidelines do '
          'not permit:\n  ${homeMade.join('\n  ')}\n'
          'Use `GoogleSignInButton`, which renders the asset Google supplies.',
    );
  });
}
