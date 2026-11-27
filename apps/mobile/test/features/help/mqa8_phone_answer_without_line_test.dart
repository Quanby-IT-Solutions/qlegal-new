import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/help/domain/help_entry.dart';

/// MQA-8 (PAL-183), 2026-10-29: "Can someone help me on the phone?" answered "Yes. Call
/// us" while the build had no number to call (Annex E #9 is open; staging and production
/// configs leave `SUPPORT_HOTLINE` empty), and the page offered only chat.
void main() {
  late AppL10n l10n;
  setUpAll(() async => l10n = await AppL10n.delegate.load(AppLocale.english));

  FaqItem phone(List<FaqItem> items) =>
      items.singleWhere((FaqItem i) => i.question == l10n.helpFaqPhoneQuestion);

  test('with no hotline, the answer does not promise a call', () {
    final String answer = phone(FaqItem.all(l10n)).answer;
    expect(answer, isNot(contains('Call us')));
    expect(answer, l10n.helpFaqPhoneAnswerNoLine);
  });

  test('with a hotline, the answer says to call', () {
    expect(
      phone(FaqItem.all(l10n, hasPhoneLine: true)).answer,
      l10n.helpFaqPhoneAnswer,
    );
  });
}
