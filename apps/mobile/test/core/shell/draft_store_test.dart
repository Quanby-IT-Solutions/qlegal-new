import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/shell/shell.dart';

import 'in_memory_secure_store.dart';

/// NFR-OFF-03 — "form input is preserved locally and submitted on return".
void main() {
  late InMemorySecureStore storage;
  late DraftStore drafts;

  setUp(() {
    storage = InMemorySecureStore();
    drafts = DraftStore(storage);
  });

  group('FND6-T15 — what the user typed comes back', () {
    test('a draft round-trips', () async {
      await drafts.save('onb_email', <String, String>{
        'email': 'juan@example.ph',
      });
      expect(await drafts.read('onb_email'), <String, String>{
        'email': 'juan@example.ph',
      });
      expect(await drafts.has('onb_email'), isTrue);
    });

    test('an unsaved step reads empty rather than throwing', () async {
      expect(await drafts.read('never_saved'), isEmpty);
      expect(await drafts.has('never_saved'), isFalse);
    });

    test('drafts are per step, so one form cannot read another\'s', () async {
      await drafts.save('a', <String, String>{'x': '1'});
      await drafts.save('b', <String, String>{'x': '2'});
      expect((await drafts.read('a'))['x'], '1');
      expect((await drafts.read('b'))['x'], '2');
    });

    test('saving nothing clears rather than storing an empty record', () async {
      await drafts.save('step', <String, String>{'x': '1'});
      await drafts.save('step', <String, String>{});
      expect(storage.values.containsKey(DraftStore.keyFor('step')), isFalse);
    });
  });

  group('FND6-T16 — a bad draft loses the draft, never the screen', () {
    test('unparseable content reads empty and removes itself', () async {
      storage.values[DraftStore.keyFor('step')] = 'not json at all';

      expect(await drafts.read('step'), isEmpty);
      expect(
        storage.values.containsKey(DraftStore.keyFor('step')),
        isFalse,
        reason:
            'throwing here would turn a stale draft into a screen that cannot open — a '
            'worse outcome than losing the draft it was protecting',
      );
    });

    test('a JSON value of the wrong shape is discarded', () async {
      storage.values[DraftStore.keyFor('step')] = '["a", "b"]';
      expect(await drafts.read('step'), isEmpty);
    });

    test('non-string entries are dropped, the rest survives', () async {
      storage.values[DraftStore.keyFor('step')] = '{"a": "1", "b": 2}';
      expect(await drafts.read('step'), <String, String>{'a': '1'});
    });
  });

  group('FND6-T17 — the purge, and the boundary with AUTH-1', () {
    test('clearAll removes every draft', () async {
      await drafts.save('a', <String, String>{'x': '1'});
      await drafts.save('b', <String, String>{'x': '2'});

      await drafts.clearAll();

      expect(await drafts.read('a'), isEmpty);
      expect(await drafts.read('b'), isEmpty);
    });

    test(
      'the purge leaves AUTH-1\'s keys alone (SEC-05, D-02 ownership)',
      () async {
        storage.values['auth_cookie'] = 'session-material';
        await drafts.save('a', <String, String>{'x': '1'});

        await drafts.clearAll();

        expect(
          storage.values['auth_cookie'],
          'session-material',
          reason:
              'D-02 makes AUTH-1 the only code that touches the token store; same vault, '
              'different drawer',
        );
      },
    );

    test('every key written is namespaced', () async {
      await drafts.save('onb_name', <String, String>{'firstName': 'Juan'});
      expect(storage.values.keys.single, startsWith('draft_'));
    });
  });
}
