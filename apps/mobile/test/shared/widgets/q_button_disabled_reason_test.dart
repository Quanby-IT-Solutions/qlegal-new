import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// SF-08's assertion is a crash, and it fired on two real screens.
///
/// `QButton` asserts that a disabled control explains itself. A caller that writes
/// `onPressed: busy ? null : ...` satisfies the analyzer and then throws on the first
/// build where `busy` is true — a red screen, in release-mode terms a blank one, on
/// whichever screen the user was mid-task on. It reached production on the support chat's
/// send button and on password recovery's resend: both places a user has already hit a
/// problem and is asking for help.
///
/// The component has `isLoading` for exactly this — it disables the button *and* names
/// what is happening. This test refuses the hand-rolled form outright, because the
/// assertion only fires in the state the developer did not exercise.
void main() {
  test('no QButton is disabled without a reason or a loading state', () {
    final RegExp call = RegExp(
      r'QButton\.(primary|secondary|tertiary|destructive)\(',
    );
    final List<String> offenders = <String>[];

    for (final FileSystemEntity entity in Directory(
      'lib',
    ).listSync(recursive: true)) {
      if (entity is! File || !entity.path.endsWith('.dart')) continue;
      final String source = entity.readAsStringSync();

      for (final RegExpMatch match in call.allMatches(source)) {
        // Walk to the matching close paren so nested calls are not mistaken for the end.
        int depth = 1;
        int i = match.end;
        for (; i < source.length && depth > 0; i++) {
          if (source[i] == '(') depth++;
          if (source[i] == ')') depth--;
        }
        final String body = source.substring(match.end, i);

        final bool canBeNull =
            RegExp(r'onPressed:\s*[^,]*\?\s*null').hasMatch(body) ||
            RegExp(r'onPressed:\s*null').hasMatch(body);
        if (!canBeNull) continue;
        if (body.contains('disabledReason') || body.contains('isLoading')) {
          continue;
        }

        final int line =
            '\n'.allMatches(source.substring(0, match.start)).length + 1;
        offenders.add('${entity.path}:$line');
      }
    }

    expect(
      offenders,
      isEmpty,
      reason:
          'these buttons can become disabled with nothing to explain them, and QButton '
          'throws when that happens:\n  ${offenders.join('\n  ')}\n'
          'Pass isLoading + loadingLabel for work in flight, or disabledReason.',
    );
  });
}
