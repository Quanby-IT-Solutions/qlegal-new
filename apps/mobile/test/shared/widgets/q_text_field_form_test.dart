import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

void main() {
  testWidgets('participates in Form validation', (WidgetTester tester) async {
    final GlobalKey<FormState> formKey = GlobalKey<FormState>();
    final TextEditingController controller = TextEditingController();
    addTearDown(controller.dispose);
    await pumpComponentRaw(
      tester,
      Form(
        key: formKey,
        child: QTextField(
          label: 'Password',
          controller: controller,
          validator: (String? value) => value == 'ready' ? null : 'Try again',
        ),
      ),
    );

    expect(formKey.currentState!.validate(), isFalse);
    await tester.enterText(find.byType(TextField), 'ready');
    expect(formKey.currentState!.validate(), isTrue);
  });

  testWidgets('renders typed prefix and suffix widgets', (
    WidgetTester tester,
  ) async {
    final TextEditingController controller = TextEditingController();
    addTearDown(controller.dispose);
    await pumpComponentRaw(
      tester,
      QTextField(
        label: 'Password',
        controller: controller,
        prefixIcon: const Icon(Icons.lock_outline),
        suffixIcon: const Icon(Icons.visibility_off),
      ),
    );
    expect(find.byIcon(Icons.lock_outline), findsOneWidget);
    expect(find.byIcon(Icons.visibility_off), findsOneWidget);
  });

  testWidgets('forwards the keyboard submission value', (
    WidgetTester tester,
  ) async {
    final TextEditingController controller = TextEditingController();
    addTearDown(controller.dispose);
    String? submitted;
    await pumpComponentRaw(
      tester,
      QTextField(
        label: 'Code',
        controller: controller,
        semanticsIdentifier: 'code-input',
        textInputAction: TextInputAction.done,
        onFieldSubmitted: (String value) => submitted = value,
      ),
    );
    await tester.tap(find.bySemanticsIdentifier('code-input'));
    tester.testTextInput.enterText('ready');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    expect(submitted, 'ready');
  });
}
