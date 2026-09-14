import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

void main() {
  testWidgets('QTextField preserves Form validation and decoration callbacks', (
    WidgetTester tester,
  ) async {
    final GlobalKey<FormState> formKey = GlobalKey<FormState>();
    final TextEditingController controller = TextEditingController();
    addTearDown(controller.dispose);
    String? submitted;

    await pumpComponentRaw(
      tester,
      Form(
        key: formKey,
        child: QTextField(
          label: 'Password',
          controller: controller,
          prefixIcon: const Icon(Icons.lock_outline),
          suffixIcon: const Icon(Icons.visibility_off),
          validator: (String? value) => value == 'ready' ? null : 'Try again',
          onFieldSubmitted: (String value) => submitted = value,
        ),
      ),
    );

    expect(formKey.currentState!.validate(), isFalse);
    expect(find.byIcon(Icons.lock_outline), findsOneWidget);
    expect(find.byIcon(Icons.visibility_off), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'ready');
    await tester.testTextInput.receiveAction(TextInputAction.done);
    expect(submitted, 'ready');
    expect(formKey.currentState!.validate(), isTrue);
  });
}
