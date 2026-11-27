import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/q_text_field.dart';

import '../support/harness.dart';

/// MQA-11 (PAL-186), 10/29: read through the accessibility tree on the emulator, the
/// Requests search field was two stops for a screen reader. The first carried the label
/// twice ("Search requests" / "Search requests") and could not be tapped; the second was
/// the real edit box, with no label at all. Every plain `QTextField` was built the same
/// way. A field is one stop: its label, once, on the node that takes the tap.
void main() {
  List<SemanticsNode> textFieldNodes(WidgetTester tester) {
    final List<SemanticsNode> found = <SemanticsNode>[];
    bool visit(SemanticsNode node) {
      if (node.getSemanticsData().flagsCollection.isTextField) found.add(node);
      node.visitChildren(visit);
      return true;
    }

    visit(
      tester.getSemantics(find.byType(MaterialApp)).owner!.rootSemanticsNode!,
    );
    return found;
  }

  for (final ({String shape, Widget? icon}) variant
      in <({String shape, Widget? icon})>[
        (shape: 'plain', icon: null),
        (shape: 'boxed', icon: const Icon(Icons.mail_outline)),
      ]) {
    testWidgets(
      'MQA11-S01 a ${variant.shape} field is one stop, labelled once',
      (WidgetTester tester) async {
        final SemanticsHandle handle = tester.ensureSemantics();
        await pumpComponent(
          tester,
          QTextField(
            label: 'Search requests',
            controller: TextEditingController(),
            leadingIcon: variant.icon,
          ),
        );

        final List<SemanticsNode> fields = textFieldNodes(tester);
        expect(fields, hasLength(1), reason: 'one stop per field');
        final SemanticsData data = fields.single.getSemanticsData();
        expect(data.label, 'Search requests');
        expect(data.hasAction(SemanticsAction.tap), isTrue);
        handle.dispose();
      },
    );
  }
}
