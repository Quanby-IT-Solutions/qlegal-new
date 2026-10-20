import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/documents/domain/document_file_name.dart';

/// SHIP-1: a downloaded document is named after its title, with one `.pdf`.
///
/// Seen on 2026-10-16: Android saved `ien-test-20261016-124051.pdf.pdf`, and the iPhone
/// listed `<uuid>-notarized.pdf` in Files.
void main() {
  group('documentFileName', () {
    test('a sealed copy of a title ending in .pdf keeps one extension', () {
      expect(
        '${documentFileName('ien-test-20261016-124051.pdf', sealed: true)}.pdf',
        'ien-test-20261016-124051 (notarized).pdf',
      );
    });

    test('the trailing extension is dropped in any case, even twice', () {
      expect(documentFileName('Deed.PDF', sealed: false), 'Deed');
      expect(documentFileName('Deed.pdf.pdf', sealed: false), 'Deed');
      expect(documentFileName('Deed.Pdf ', sealed: false), 'Deed');
    });

    test(
      'an unsealed copy has no suffix, so it never shadows the sealed one',
      () {
        expect(documentFileName('Deed of Sale', sealed: false), 'Deed of Sale');
        expect(
          documentFileName('Deed of Sale', sealed: true),
          'Deed of Sale (notarized)',
        );
      },
    );

    test('path separators and refused characters cannot name a folder', () {
      expect(
        documentFileName('../Lease 1/2: "draft"?', sealed: false),
        'Lease 1 2 draft',
      );
      expect(documentFileName(r'a\b|c*d<e>f', sealed: false), 'a b c d e f');
      expect(documentFileName('line\nbreak', sealed: false), 'line break');
    });

    test('an empty or missing title falls back to a generic name', () {
      expect(documentFileName(null, sealed: false), 'Document');
      expect(documentFileName('   ', sealed: true), 'Document (notarized)');
      expect(documentFileName('.pdf', sealed: false), 'Document');
    });

    test(
      'a long title is cut, so the name stays inside file-system limits',
      () {
        final String name = documentFileName('x' * 400, sealed: true);
        expect(name.length, lessThanOrEqualTo(120 + ' (notarized)'.length));
      },
    );

    test('the disambiguator is a short id, after the suffix', () {
      expect(
        documentFileName(
          'Deed',
          sealed: true,
          disambiguator: '7f3a9c2e-1111-2222',
        ),
        'Deed (notarized) 7f3a9c2e',
      );
    });
  });

  group('documentTitleIsShared', () {
    test(
      'two rows with the same title, compared as file names, are shared',
      () {
        expect(
          documentTitleIsShared('Deed.pdf', <String>[
            'Deed',
            'deed.pdf',
            'Lease',
          ]),
          isTrue,
        );
      },
    );

    test('a title only this row carries is not shared', () {
      expect(documentTitleIsShared('Deed', <String>['Deed', 'Lease']), isFalse);
    });
  });
}
