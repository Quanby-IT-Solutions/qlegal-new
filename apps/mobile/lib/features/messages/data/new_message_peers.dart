import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/messages/data/qchat.dart';

/// Who a user may start a QChat with besides support: the notaries and lawyers on their
/// own requests (QC-1, PAL-112).
///
/// **Decision D-1, and why there is no people search.** The server publishes
/// `POST /messages/peers/search` and `POST /messages/peers/resolve`, and web's New chat
/// dialog uses both. Read on 2026-10-10 (`messages.service.ts` `searchPeers`, identical on
/// the deployed merged backend), the search matches any user on the platform by name or
/// email, up to eight at a time, and returns each one's email address; the only people it
/// filters out are notarial admins and secretaries with no link to the client. On a product
/// that holds notarial records that is an open directory, and QC-1 itself says not to ship
/// one. Miguel's ruling (2026-10-10): offer the people the user has actually worked with.
///
/// **What was not done, on purpose:**
/// - No search field and no `peers/search` call.
/// - No resolve-by-email. An exact-email lookup still answers "does this address have an
///   account, and what is their name" for any address typed into it.
/// - No `email` or `isVerified` on the peer: they came with the search results, which are
///   not used. Verified state is QC-7's.
///
/// **Where the people come from.** The documents list the app already holds and caches:
/// every appointment and every review request carries the `enpId` and `enpName` of the
/// notary or lawyer who took it on, and a request in the open pool carries neither. So the
/// list costs no request of its own, and still works offline.
///
/// One entry per person, named as their newest request names them. The user themself is
/// never listed (a notary's own appointments name them as the notary). A person already in
/// a conversation with the user carries that conversation's id, so choosing them reopens
/// it rather than asking the server for a second one.
List<DmPeer> workedWithPeers(
  Iterable<DocumentSummary> rows, {
  required String? selfId,
  Iterable<DmConversation> conversations = const <DmConversation>[],
}) {
  final List<DocumentSummary> newestFirst =
      rows.where((DocumentSummary row) {
        final String id = row.enpId?.trim() ?? '';
        return id.isNotEmpty && id != selfId;
      }).toList()..sort((DocumentSummary a, DocumentSummary b) {
        final int at = a.updatedAt?.millisecondsSinceEpoch ?? 0;
        final int bt = b.updatedAt?.millisecondsSinceEpoch ?? 0;
        return bt.compareTo(at);
      });

  final Map<String, DmPeer> byId = <String, DmPeer>{};
  for (final DocumentSummary row in newestFirst) {
    final String id = row.enpId!.trim();
    final String name = row.enpName?.trim() ?? '';
    final DmPeer? seen = byId[id];
    // The newest named row wins; an unnamed one only holds the place until a named one
    // arrives, so a person is never listed under their id when a name exists.
    if (seen != null && (seen.name != id || name.isEmpty)) continue;
    byId[id] = DmPeer(
      id: id,
      name: name.isNotEmpty ? name : id,
      existingConversationId: _conversationWith(id, conversations),
    );
  }
  return byId.values.toList();
}

String? _conversationWith(
  String peerId,
  Iterable<DmConversation> conversations,
) {
  for (final DmConversation conversation in conversations) {
    if (conversation.participantIds.contains(peerId)) return conversation.id;
  }
  return null;
}
