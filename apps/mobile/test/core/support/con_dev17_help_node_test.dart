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

    final SemanticsNode help = tester.getSemantics(
      find.bySemanticsLabel('Get help'),
    );
    final Rect pill = tester.getRect(find.text('Get help'));
    expect(help.label, 'Get help');
    expect(help.flagsCollection.isButton, isTrue);
    // Not the full screen it used to report ([0,0][402,874]).
    expect(help.rect.width, lessThan(402 / 2));
    expect(help.rect.height, lessThan(874 / 4));
    // And it is the node around the pill: the label's own box sits inside it.
    final Rect global = MatrixUtils.transformRect(help.transform!, help.rect);
    expect(global.overlaps(pill), isTrue);
    semantics.dispose();
  });

  testWidgets('CONDEV17-T05 — the screen is read before "Get help"', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle semantics = tester.ensureSemantics();
    await pump(tester);

    final List<String> order = <String>[];
    void walk(SemanticsNode node) {
      if (node.label.isNotEmpty) order.add(node.label);
      // The order TalkBack moves through, not the order the nodes were built in.
      node
          .debugListChildrenInOrder(DebugSemanticsDumpOrder.traversalOrder)
          .forEach(walk);
    }

    SemanticsNode root = tester.getSemantics(find.bySemanticsLabel('Get help'));
    while (root.parent != null) {
      root = root.parent!;
    }
    walk(root);
    final int title = order.indexWhere(
      (String l) => l.contains('Screen title'),
    );
    final int help = order.indexOf('Get help');
    expect(title, greaterThan(-1));
    expect(help, greaterThan(title), reason: order.join(' | '));
    semantics.dispose();
  });
}
