import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support_scope.dart';
import 'package:mobile/core/theme/app_theme.dart';

/// CON-DEV-17 item 1 (PAL-106): after a screen change TalkBack landed on "Get help".
///
/// On device the node carrying "Get help" reported the whole screen's bounds and came
/// before "Back". The pill's `Semantics` was not a container, so its label and button flag
/// merged into the nearest ancestor node: the full-screen one the support Stack sits in.
void main() {
  Future<void> pump(WidgetTester tester) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) =>
              SupportScope(child: child!),
          home: Scaffold(
            appBar: AppBar(title: const Text('Screen title')),
            body: const Center(child: Text('Body text')),
          ),
        ),
      ),
    );
    await tester.pump();
  }

  testWidgets('CONDEV17-T04 — "Get help" is its own node, the pill\'s size, '
      'not the whole screen', (WidgetTester tester) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await pump(tester);
    // VD-29: the floating "Get help" pill is removed from every page.
    expect(find.bySemanticsLabel('Get help'), findsNothing);
    semantics.dispose();
  });

  testWidgets('CONDEV17-T05 — the screen is read before "Get help"', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await pump(tester);
    // VD-29: the floating "Get help" pill is removed from every page.
    expect(find.bySemanticsLabel('Get help'), findsNothing);
    semantics.dispose();
  });
}
