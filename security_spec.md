# Security Specification & Payload-First TDD (`pautas_anpa`, `pautas_anpa/{pautaId}/fotos` & `admins`)

## 1. Data Invariants

1. **Verified Identity**: Only authenticated users with `request.auth.token.email_verified == true` may create, read, update, or delete their own pautas and photos.
2. **PII Protection**: Because `pautas_anpa` contains personal contact numbers (`liderContato`, `personagem`) and emails (`autorEmail`), `get` and `list` are strictly restricted to the pauta owner (`resource.data.autorUid == request.auth.uid`) or a verified admin (`isAdmin()`).
3. **Immutable Ownership & Temporal Integrity**: On creation, `autorUid == request.auth.uid`, `autorEmail == request.auth.token.email`, `status == 'Sugestão'`, `prioridade == 'Média'`, `formato == 'Portal Adventista (Notícias)'`, `responsavel == 'A definir'`, `origem == 'Líder Local'`, and `criadoEm == request.time`. On update, `autorUid`, `autorEmail`, `criadoEm`, and `origem` are strictly immutable, and `atualizadoEm == request.time`.
4. **State Locking**: Once a pauta moves past `'Sugestão'` (`Em Produção`, `Em Aprovação`, `Publicado`), the author can no longer edit or delete the pauta or its photos; only verified admins can perform editorial triage updates (including `notasEditoriais` and `linkPublicacao`).
5. **Master Gate on Photo Subcollection**: Access to `/pautas_anpa/{pautaId}/fotos/{fotoId}` verifies parent pauta existence (`exists()`) and ownership (`get()`), enforces strict JPEG/WebP Data URL format (`<= 500000` bytes) to block XSS/SVG payloads and document bloat, and caps `fotosCount` (`0..5`).
6. **Strict Key & Size Boundaries**: Shadow keys are blocked via `keys().hasAll(...) && keys().hasOnly(...)` on create and `diff(existing()).affectedKeys().hasOnly(...)` on update. Every string field is bounded by `minLength` / `maxLength` matching `firebase-blueprint.json`.
7. **Admin Registry Isolation**: `/admins/{userId}` cannot be written from client SDKs to prevent privilege self-escalation.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)

1. **Unauthenticated Create**: Anonymous/signed-out request to `POST /pautas_anpa/p1`.
2. **Unverified Email Create**: Signed-in user with `email_verified: false` creating a pauta or photo.
3. **Identity Spoofing**: User A sets `autorUid: "userB"` or `autorEmail: "other@example.com"`.
4. **Self-Approval Escalation**: Author creates a pauta with `status: "Publicado"` or `prioridade: "Urgente"`.
5. **Shadow Field Injection**: Create payload includes an extra field `isVerified: true` or `adminOverride: true`.
6. **Client-Forged Timestamp**: Create payload supplies a custom `Date` instead of `serverTimestamp()` (`request.time`).
7. **Invalid Link / Date Format**: `dataPrevista: "not-a-date"` or `linkMaterial`/`linkPublicacao: "javascript:alert(1)"` failing URL regex.
8. **Resource Exhaustion / XSS Photo Payload**: `descricao` > 4000 chars, `dataUrl` > 500000 chars, or `data:image/svg+xml;base64,...` instead of JPEG/WebP.
9. **Cross-User PII & Photo Read (`get`)**: User A attempts `getDoc` on User B's pauta or photo subcollection.
10. **Blanket List Scraping**: User A queries `collection(db, 'pautas_anpa')` without `where('autorUid', '==', userA.uid)`.
11. **Non-Admin Editorial Triage Update**: User A attempts to update `status: "Publicado"`, `notasEditoriais`, or `linkPublicacao` on their own pauta.
12. **Orphan Photo / Locked-State Edit**: User A uploads a photo to a non-existent `pautaId`, another user's `pautaId`, or a pauta already moved to `'Em Produção'`.
