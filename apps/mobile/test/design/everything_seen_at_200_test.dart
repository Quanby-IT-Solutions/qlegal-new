import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:mobile/core/theme/app_theme.dart';

import '../support/evidence.dart';
import '../support/harness.dart';
import 'support/notario_screen_entry.dart';
import 'support/notario_screen_manifest.dart';

/// At 200% text every client reference screen is still fully seen (Miguel, 2026-10-07).
///
/// Renders every screen in the reference pack at 2.0 on the smallest supported phone, in
/// the evidence font, and fails on anything a user would not see: an overflow, a
/// paragraph cut short of its lines, text past the screen edge, or a word split across
/// lines. A code (a reference number, an email, an amount) counts as one word: it is
/// never split, and shrinks only if it cannot fit (`QWordSafeText`), decided the same day.
Future<void> main() async {
  TestWidgetsFlutterBinding.ensureInitialized();
  SharedPreferences.setMockInitialValues(<String, Object>{});
  final SharedPreferences preferences = await SharedPreferences.getInstance();

  /// What a user cannot see on the screen as rendered, one line per problem.
  List<String> unseen(WidgetTester tester) {
    final List<String> found = <String>[];
    final double width = kSmallestSupportedScreen.width;
    void visit(RenderObject node) {
      if (node is RenderParagraph && node.hasSize && node.attached) {
        final String plain = node.text.toPlainText();
        final String text = plain.trim();
        if (text.isNotEmpty) {
          final String short = text.length > 40
              ? '${text.substring(0, 40)}…'
              : text;
          if (node.didExceedMaxLines) found.add('cut short: "$short"');
          final Offset at = node.localToGlobal(Offset.zero);
          if (at.dx < -0.5 || at.dx + node.size.width > width + 0.5) {
            found.add('past the edge: "$short"');
          }
          for (final RegExpMatch word in RegExp(r'\S+').allMatches(plain)) {
            if (word.end - word.start < 2) continue;
            final Set<double> tops = <double>{
              for (final TextBox box in node.getBoxesForSelection(
                TextSelection(baseOffset: word.start, extentOffset: word.end),
              ))
                box.top.roundToDouble(),
            };
            if (tops.length > 1) {
              found.add('split word "${word.group(0)}" in "$short"');
            }
          }
        }
      }
      node.visitChildren(visit);
    }

    final RenderObject? root = tester.binding.rootElement?.renderObject;
    if (root != null) visit(root);
    return found.toSet().toList();
  }

  for (final NotarioScreenEntry screen in NotarioScreenManifest.screens(
    preferences,
  )) {
    testWidgets('${screen.fileName} is fully seen at 200%', (
      WidgetTester tester,
    ) async {
      final String? family = await ensureEvidenceFonts(tester);
      final List<String> problems = <String>[];
      final FlutterExceptionHandler? previous = FlutterError.onError;
      FlutterError.onError = (FlutterErrorDetails details) {
        problems.add('error: ${details.exceptionAsString().split('\n').first}');
      };
      try {
        await pumpComponent(
          tester,
          Builder(builder: screen.builder),
          chrome: PumpChrome.page,
          textScale: 2.0,
          theme: AppTheme.light(fontFamily: family),
        );
        await tester.pump(const Duration(milliseconds: 100));
        final List<String> seen = unseen(tester);
        // VD-45 follow-up (Vencent): on the Messages list the conversation name and
        // preview are always one line and end in "..." when they do not fit, so a
        // cut-short line there is intended.
        if (screen.fileName.startsWith('20-messages')) {
          seen.removeWhere((String p) => p.startsWith('cut short: '));
        }
        problems.addAll(seen);
      } finally {
        FlutterError.onError = previous;
      }
      await tester.pumpWidget(const SizedBox.shrink());
      await tester.pump();
      expect(problems, isEmpty, reason: problems.join('\n'));
    });
  }
}
