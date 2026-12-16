import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/templates_catalog.dart';

/// Shared structural checks every template spec must pass, so a spec cannot ship with a
/// blank pointing at a field that does not exist (spec §4.6 C).
void checkTemplateSpec(String id, TemplateSpec Function() build) {
  group('spec $id', () {
    late TemplateSpec spec;
    setUp(() => spec = build());

    test('is a catalogue template with 1-6 steps, each with fields', () {
      expect(spec.id, id);
      expect(templateInfo(id), isNotNull);
      expect(spec.steps.length, inInclusiveRange(1, 6));
      for (final TStep s in spec.steps) {
        expect(s.title, isNotEmpty);
        expect(s.fields, isNotEmpty, reason: 'step ${s.title}');
      }
      expect(spec.whatYouNeed, isNotEmpty);
    });

    test('defaults cover every field and group key', () {
      final Values d = spec.defaults();
      for (final TStep s in spec.steps) {
        for (final TSection sec in s.sections) {
          for (final TItem i in sec.items) {
            if (i is TField) {
              expect(d.containsKey(i.key), isTrue, reason: i.key);
            }
            if (i is TGroup) {
              expect(d[i.key], isA<List<dynamic>>(), reason: i.key);
              expect(
                (d[i.key] as List<dynamic>).length,
                greaterThanOrEqualTo(i.min),
              );
            }
          }
        }
      }
      expect(identical(spec.defaults(), spec.defaults()), isFalse);
    });

    test(
      'the document builds from defaults and every blank points at a field',
      () {
        final Values d = spec.defaults();
        final List<DocBlock> blocks = spec.document(d);
        expect(blocks, isNotEmpty);
        final Set<String> top = <String>{};
        final Map<String, TGroup> groups = <String, TGroup>{};
        for (final TStep s in spec.steps) {
          for (final TSection sec in s.sections) {
            for (final TItem i in sec.items) {
              if (i is TField) top.add(i.key);
              if (i is TGroup) groups[i.key] = i;
            }
          }
        }
        for (final DocBlock b in blocks) {
          for (final Seg seg in b.segs) {
            if (seg is! FieldSeg) continue;
            final List<String> p = seg.fieldKey.split('.');
            final bool ok = p.length == 1
                ? top.contains(p[0])
                : groups.containsKey(p[0]) &&
                      int.tryParse(p[1]) != null &&
                      (p.length == 2
                          ? groups[p[0]]!.scalar
                          : groups[p[0]]!.fields.any(
                              (TField f) => f.key == p[2],
                            ));
            expect(ok, isTrue, reason: 'blank ${seg.fieldKey} has no field');
          }
        }
      },
    );

    test('filling a text field changes the document', () {
      final Values d = spec.defaults();
      final int before = emptyBlanks(spec.document(d)).length;
      expect(before, greaterThan(0), reason: 'a fresh document has blanks');
      for (final TField f in spec.allFields.where(
        (TField f) => d[f.key] is String,
      )) {
        if (f.type == TFieldType.checkbox) continue;
        d[f.key] = f.options.isNotEmpty
            ? f.options.first
            : (f.digitsOnly ? '12' : 'Sample');
      }
      expect(emptyBlanks(spec.document(d)).length, lessThan(before));
    });
  });
}
