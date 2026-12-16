import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/shell/draft_store.dart';
import 'package:mobile/core/shell/shell_provider.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/template_specs.dart';
import 'package:mobile/features/enp/presentation/templates/templates_catalog.dart';

/// A working draft kept on this phone (web `qlegal:legal-template:{id}` in `localStorage`).
class TemplateDraft {
  const TemplateDraft({
    required this.values,
    required this.step,
    required this.updatedAt,
  });
  final Values values;
  final int step;
  final DateTime updatedAt;
}

/// Local drafts of the template fill-in, one per template id.
///
/// A draft holds names, addresses and ID numbers, so it goes through [DraftStore] — the
/// Keychain/Keystore-backed vault the sign-out purge clears — never plain shared
/// preferences.
class TemplateDraftStore {
  const TemplateDraftStore(this._drafts);
  final DraftStore _drafts;

  static String stepId(String templateId) => 'template_$templateId';

  Future<TemplateDraft?> load(String templateId) async {
    final Map<String, String> raw = await _drafts.read(stepId(templateId));
    final String? data = raw['data'];
    if (data == null) return null;
    try {
      final Object? decoded = jsonDecode(data);
      if (decoded is! Map) return null;
      return TemplateDraft(
        values: Map<String, dynamic>.from(decoded),
        step: int.tryParse(raw['step'] ?? '') ?? 0,
        updatedAt: DateTime.tryParse(raw['updatedAt'] ?? '') ?? DateTime.now(),
      );
    } on FormatException {
      return null;
    }
  }

  Future<void> save(String templateId, Values values, int step, DateTime now) =>
      _drafts.save(stepId(templateId), <String, String>{
        'data': jsonEncode(values),
        'step': '$step',
        'updatedAt': now.toIso8601String(),
      });

  Future<void> clear(String templateId) => _drafts.clear(stepId(templateId));
}

final Provider<TemplateDraftStore> templateDraftStoreProvider =
    Provider<TemplateDraftStore>(
      (Ref ref) => TemplateDraftStore(ref.watch(draftStoreProvider)),
    );

/// The drafts that exist, by template id, for the list's "Draft" pills and Continue card.
final FutureProvider<Map<String, TemplateDraft>> templateDraftsProvider =
    FutureProvider.autoDispose<Map<String, TemplateDraft>>((Ref ref) async {
      final TemplateDraftStore store = ref.watch(templateDraftStoreProvider);
      final List<MapEntry<String, TemplateDraft?>> all =
          await Future.wait(<Future<MapEntry<String, TemplateDraft?>>>[
            for (final TemplateInfo t in legalTemplatesEn)
              if (templateSpecFor(t.id) != null)
                store
                    .load(t.id)
                    .then(
                      (TemplateDraft? d) =>
                          MapEntry<String, TemplateDraft?>(t.id, d),
                    ),
          ]);
      return <String, TemplateDraft>{
        for (final MapEntry<String, TemplateDraft?> e in all)
          if (e.value != null) e.key: e.value!,
      };
    });
