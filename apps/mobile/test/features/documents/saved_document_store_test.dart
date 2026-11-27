import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/documents/data/saved_document_store.dart';

import '../../core/shell/in_memory_secure_store.dart';

/// MQA-6 F1 (PAL-181): what lets a downloaded notarized document open offline.
void main() {
  late Directory folder;
  late InMemorySecureStore vault;
  late SavedDocumentStore store;

  setUp(() {
    folder = Directory.systemTemp.createTempSync('saved-docs');
    vault = InMemorySecureStore();
    store = SavedDocumentStore(vault, folder: () async => folder);
  });
  tearDown(() => folder.deleteSync(recursive: true));

  File write(String name) =>
      File('${folder.path}/$name')..writeAsBytesSync(<int>[0x25, 0x50]);

  test(
    'MQA6-S01: a sealed copy on the phone opens with its password',
    () async {
      final File file = write('Deed (notarized).pdf');
      await store.remember(
        'apt-1',
        null,
        const SavedDocument(
          fileName: 'Deed (notarized).pdf',
          sealed: true,
          password: 'pw-1',
        ),
      );

      final ({File file, String? password})? copy = await store.openable(
        'apt-1',
        null,
      );
      expect(copy?.file.path, file.path);
      expect(copy?.password, 'pw-1');
    },
  );

  test('MQA6-S02: an unsealed copy is not opened without asking', () async {
    write('Deed.pdf');
    await store.remember(
      'apt-1',
      null,
      const SavedDocument(fileName: 'Deed.pdf', sealed: false),
    );
    expect(await store.openable('apt-1', null), isNull);
  });

  test('MQA6-S03: a record whose file is gone opens nothing', () async {
    await store.remember(
      'apt-1',
      null,
      const SavedDocument(fileName: 'Gone.pdf', sealed: true),
    );
    expect(await store.openable('apt-1', null), isNull);
    expect(await store.isDownloaded('apt-1', null), isFalse);
  });

  test('MQA6-S04: Download is remembered, and a later read keeps it', () async {
    write('Deed (notarized).pdf');
    const SavedDocument read = SavedDocument(
      fileName: 'Deed (notarized).pdf',
      sealed: true,
    );
    await store.remember('apt-1', null, read);
    expect(await store.isDownloaded('apt-1', null), isFalse);

    await store.remember(
      'apt-1',
      null,
      const SavedDocument(
        fileName: 'Deed (notarized).pdf',
        sealed: true,
        downloaded: true,
      ),
    );
    await store.remember('apt-1', null, read);
    expect(await store.isDownloaded('apt-1', null), isTrue);
  });

  test(
    'MQA6-S05: each document of an appointment has its own record',
    () async {
      write('A (notarized).pdf');
      await store.remember(
        'apt-1',
        'file-a',
        const SavedDocument(fileName: 'A (notarized).pdf', sealed: true),
      );
      expect(await store.openable('apt-1', 'file-a'), isNotNull);
      expect(await store.openable('apt-1', 'file-b'), isNull);
      expect(await store.openable('apt-1', null), isNull);
    },
  );

  test('MQA6-S06: the purge deletes the files and the records, and nothing '
      'else', () async {
    final File file = write('Deed (notarized).pdf');
    await store.remember(
      'apt-1',
      null,
      const SavedDocument(
        fileName: 'Deed (notarized).pdf',
        sealed: true,
        password: 'pw-1',
      ),
    );
    vault.values['documents_list'] = '{}';

    await store.clearAll();

    expect(file.existsSync(), isFalse);
    expect(
      vault.values.keys.where(
        (String k) => k.startsWith(SavedDocumentStore.prefix),
      ),
      isEmpty,
    );
    expect(vault.values['documents_list'], '{}');
  });

  test('MQA6-S07: a corrupt record reads as nothing saved', () async {
    vault.values[SavedDocumentStore.keyFor('apt-1', null)] = 'not json';
    expect(await store.recall('apt-1', null), isNull);
    expect(await store.openable('apt-1', null), isNull);
  });
}
