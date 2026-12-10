import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  FOTO_CONSTRAINTS,
  type PautaFotoRecord,
  type PhotoDraftItem,
} from '../types/pauta';

export async function fetchPautaPhotos(
  pautaId: string,
): Promise<PautaFotoRecord[]> {
  const colPath = `pautas_anpa/${pautaId}/fotos`;
  try {
    const snap = await getDocs(
      query(collection(db, 'pautas_anpa', pautaId, 'fotos'), limit(FOTO_CONSTRAINTS.maxPhotos)),
    );
    const items: PautaFotoRecord[] = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PautaFotoRecord, 'id'>),
    }));
    items.sort((a, b) => a.ordem - b.ordem);
    return items;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colPath);
  }
}

export async function syncPautaPhotos(
  pautaId: string,
  autorUid: string,
  existingPhotos: PautaFotoRecord[],
  draftPhotos: PhotoDraftItem[],
): Promise<number> {
  const colPath = `pautas_anpa/${pautaId}/fotos`;
  const retainedIds = new Set(
    draftPhotos
      .map((item) => item.existingDocId)
      .filter((id): id is string => Boolean(id)),
  );

  for (const existing of existingPhotos) {
    if (!retainedIds.has(existing.id)) {
      const docPath = `${colPath}/${existing.id}`;
      try {
        await deleteDoc(doc(db, 'pautas_anpa', pautaId, 'fotos', existing.id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      }
    }
  }

  for (let index = 0; index < draftPhotos.length; index += 1) {
    const item = draftPhotos[index];
    const legenda = item.legenda.trim().slice(0, FOTO_CONSTRAINTS.legenda.maxLength);
    const credito = item.credito.trim().slice(0, FOTO_CONSTRAINTS.credito.maxLength);

    if (item.existingDocId) {
      const prev = existingPhotos.find((p) => p.id === item.existingDocId);
      const unchanged =
        prev &&
        (prev.legenda ?? '') === legenda &&
        (prev.credito ?? '') === credito &&
        prev.ordem === index;

      if (!unchanged) {
        const docPath = `${colPath}/${item.existingDocId}`;
        try {
          await updateDoc(
            doc(db, 'pautas_anpa', pautaId, 'fotos', item.existingDocId),
            {
              legenda,
              credito,
              ordem: index,
              atualizadoEm: serverTimestamp(),
            },
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, docPath);
        }
      }
    } else {
      try {
        await addDoc(collection(db, 'pautas_anpa', pautaId, 'fotos'), {
          pautaId,
          autorUid,
          nomeArquivo: item.nomeArquivo.slice(0, FOTO_CONSTRAINTS.nomeArquivo.maxLength),
          dataUrl: item.dataUrl,
          legenda,
          credito,
          ordem: index,
          criadoEm: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, colPath);
      }
    }
  }

  return draftPhotos.length;
}
