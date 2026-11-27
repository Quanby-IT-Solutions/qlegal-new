import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';

void main() {
  testWidgets('support code is labelled as a support reference', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
    final FailureCopy copy = FailureCopy.of(
      l10n,
      FailureMapper.of(FailureKind.server),
    );

    expect(copy.supportCode, 'Support reference: QL20');
    expect(copy.supportCode, isNot(contains('server')));
  });

  testWidgets('pseudo locale preserves the support-reference meaning', (
    WidgetTester tester,
  ) async {
    final AppL10n l10n = await AppL10n.delegate.load(AppLocale.pseudo);
    final String label = FailureCopy.of(
      l10n,
      FailureMapper.of(FailureKind.server),
    ).supportCode;

    expect(label, contains('Šûppôřţ řéféřéñçé'));
    expect(label, contains('QL20'));
  });
}
