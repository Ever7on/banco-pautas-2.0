# Security Specification & Payload-First TDD (`pautas_anpa` & `admins`)

## 1. Data Invariants

1. **Verified Identity**: Only authenticated users with `request.auth.token.email_verified == true` may create, read, update, or delete their own pautas.
2. **PII Protection**: Because `pautas_anpa` contains personal contact numbers (`liderContato`, `personagem`) and emails (`autorEmail`), `get` and `list` are strictly restricted to the pauta owner (`resource.data.autorUid == request.auth.uid`) or a verified admin (`isAdmin()`).
3. **Immutable Ownership & Temporal Integrity**: On creation, `autorUid == request.auth.uid`, `autorEmail == request.auth.token.email`, `status == 'Sugestão'`, `prioridade == 'Média'`, `formato == 'Portal Adventista (Notícias)'`, `responsavel == 'A definir'`, `origem == 'Líder Local'`, and `criadoEm == request.time`. On update, `autorUid`, `autorEmail`, `criadoEm`, and `origem` are strictly immutable, and `atualizadoEm == request.time`.
4. **State Locking**: Once a pauta moves past `'Sugestão'` (`Em Análise`, `Aprovada`, `Publicada`, `Arquivada`), the author can no longer edit or delete it; only verified admins can perform editorial triage updates.
5. **Strict Key & Size Boundaries**: Shadow keys are blocked via `keys().hasAll(...) && keys().hasOnly(...)` on create and `diff(existing()).affectedKeys().hasOnly(...)` on update. Every string field is bounded by `minLength` / `maxLength` matching `firebase-blueprint.json`.
6. **Admin Registry Isolation**: `/admins/{userId}` cannot be written from client SDKs to prevent privilege self-escalation.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)

1. **Unauthenticated Create**: Anonymous/signed-out request to `POST /pautas_anpa/p1`.
2. **Unverified Email Create**: Signed-in user with `email_verified: false` creating a pauta.
3. **Identity Spoofing**: User A sets `autorUid: "userB"` or `autorEmail: "other@example.com"`.
4. **Self-Approval Escalation**: Author creates a pauta with `status: "Aprovada"` or `prioridade: "Urgente"`.
5. **Shadow Field Injection**: Create payload includes an extra field `isVerified: true` or `adminOverride: true`.
6. **Client-Forged Timestamp**: Create payload supplies a custom `Date` instead of `serverTimestamp()` (`request.time`).
7. **Invalid Date Format**: `dataPrevista: "not-a-date"` failing `^\\d{4}-\\d{2}-\\d{2}$`.
8. **Resource Exhaustion (1MB String)**: `descricao` > 4000 characters or `pautaId` > 128 characters / invalid characters.
9. **Cross-User PII Read (`get`)**: User A attempts `getDoc(doc(db, 'pautas_anpa', 'userB_pauta'))`.
10. **Blanket List Scraping**: User A queries `collection(db, 'pautas_anpa')` without `where('autorUid', '==', userA.uid)`.
11. **Non-Admin Editorial Triage Update**: User A attempts to update `status: "Publicada"` or `notasEditoriais` on their own pauta.
12. **Locked-State Edit & Privilege Escalation**: User A tries to edit `titulo` after admin changed `status` to `'Em Análise'`, or writes to `/admins/{userA.uid}`.
