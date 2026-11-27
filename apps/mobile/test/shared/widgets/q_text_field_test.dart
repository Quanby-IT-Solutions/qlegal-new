import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/shared/widgets/widgets.dart';

import '../../support/harness.dart';

/// The input field and its below-field error slot.
void main() {
  testWidgets('the label is persistent, not a placeholder', (
    WidgetTester tester,
  ) async {
    final TextEditingController controller = TextEditingController();
    addTearDown(controller.dispose);

    await pumpComponent(
      tester,
      QTextField(
        label: 'Email address',
        controller: controller,
        hintText: 'Enter your email address',
      ),
    );

    expect(find.text('Email address'), findsOneWidget);

    // Still there after typing — which is the whole difference between a label and a
    // placeholder for a user who looks away mid-form.
    await tester.enterText(find.byType(TextField), 'sean@example.com');
    await tester.pump();
    expect(find.text('Email address'), findsOneWidget);
  });

  testWidgets('the error appears below the field, with an icon (SF-07)', (
    WidgetTester tester,
  ) async {
    final TextEditingController controller = TextEditingController(
      text: 'sean@example',
    );
    addTearDown(controller.dispose);

    await pumpComponent(
      tester,
      QTextField(
        label: 'Email address',
        controller: controller,
        errorText: 'That email address is missing a domain.',
      ),
    );

    expect(
      find.text('That email address is missing a domain.'),
      findsOneWidget,
    );
    expect(find.byIcon(Icons.error_outline), findsOneWidget);

    final double fieldBottom = tester.getBottomLeft(find.byType(TextField)).dy;
    final double errorTop = tester
        .getTopLeft(find.text('That email address is missing a domain.'))
        .dy;
    expect(errorTop, greaterThanOrEqualTo(fieldBottom));
  });

  testWidgets('the error is announced, not merely drawn (SF-30)', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    final TextEditingController controller = TextEditingController();
    addTearDown(controller.dispose);

    await pumpComponent(
      tester,
      QTextField(
        label: 'Email address',
        controller: controller,
        errorText: 'Enter an email address.',
      ),
    );

    expect(
      tester
          .getSemantics(find.text('Enter an email address.'))
          .getSemanticsData()
          .flagsCollection
          .isLiveRegion,
      isTrue,
    );

    handle.dispose();
  });

  testWidgets('helper text gives way to the error, never both at once', (
    WidgetTester tester,
  ) async {
    final TextEditingController controller = TextEditingController();
    addTearDown(controller.dispose);

    await pumpComponent(
      tester,
      QTextField(
        label: 'Email address',
        controller: controller,
        helperText: 'We will send your verification link here.',
        errorText: 'Enter an email address.',
      ),
    );

    expect(find.text('Enter an email address.'), findsOneWidget);
    expect(
      find.text('We will send your verification link here.'),
      findsNothing,
      reason: 'two competing messages under one field is noise',
    );
  });

  testWidgets('a disabled field explains why (SF-08)', (
    WidgetTester tester,
  ) async {
    final TextEditingController controller = TextEditingController(
      text: 'QL-2026-0826-001',
    );
    addTearDown(controller.dispose);

    await pumpComponent(
      tester,
      QTextField(
        label: 'Reference number',
        controller: controller,
        enabled: false,
        disabledReason:
            'Your reference number is set when your request is created.',
      ),
    );

    expect(
      find.text('Your reference number is set when your request is created.'),
      findsOneWidget,
    );
  });

  testWidgets('a field cannot be disabled without a reason', (
    WidgetTester tester,
  ) async {
    final TextEditingController controller = TextEditingController();
    addTearDown(controller.dispose);

    expect(
      () => QTextField(
        label: 'Reference number',
        controller: controller,
        enabled: false,
      ),
      throwsAssertionError,
    );
  });
}
