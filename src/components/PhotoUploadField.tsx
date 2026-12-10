import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ImagePlus, Trash2, Upload } from 'lucide-react';
import { FOTO_CONSTRAINTS, type PhotoDraftItem } from '../types/pauta';
import { compressImageFile } from '../utils/imageCompressor';

interface PhotoUploadFieldProps {
  photos: PhotoDraftItem[];
  onChange: (next: PhotoDraftItem[]) => void;
  disabled?: boolean;
  compact?: boolean;
}

export function PhotoUploadField({
  photos,
  onChange,
  disabled = false,
  compact = false,
}: PhotoUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [processing, setProcessing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const remainingSlots = FOTO_CONSTRAINTS.maxPhotos - photos.length;

  async function processFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);

    if (remainingSlots <= 0) {
      setErrorMsg(
        `Limite de ${FOTO_CONSTRAINTS.maxPhotos} fotos atingido. Remova uma foto para adicionar outra.`,
      );
      return;
    }

    const selected = Array.from(fileList).slice(0, remainingSlots);
    if (fileList.length > remainingSlots) {
      setErrorMsg(
        `Apenas ${remainingSlots} foto(s) adicionada(s) para respeitar o máximo de ${FOTO_CONSTRAINTS.maxPhotos} por pauta.`,
      );
    }

    setProcessing(true);
    try {
      const nextItems: PhotoDraftItem[] = [];
      for (const file of selected) {
        const compressed = await compressImageFile(file);
        nextItems.push({
          localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          nomeArquivo: compressed.nomeArquivo,
          dataUrl: compressed.dataUrl,
          legenda: '',
          credito: '',
        });
      }
      onChange([...photos, ...nextItems]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível processar uma das imagens selecionadas.',
      );
    } finally {
      setProcessing(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    void processFiles(e.target.files);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    if (disabled || processing) return;
    void processFiles(e.dataTransfer.files);
  }

  function handleRemove(localId: string) {
    setErrorMsg(null);
    onChange(photos.filter((item) => item.localId !== localId));
  }

  function handleUpdateField(
    localId: string,
    field: 'legenda' | 'credito',
    value: string,
  ) {
    onChange(
      photos.map((item) =>
        item.localId === localId ? { ...item, [field]: value } : item,
      ),
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-4 mb-2">
        <label className="block text-sm font-bold text-[#003366]">
          Fotos para Composição da Matéria (opcional)
        </label>
        <span className="text-xs text-slate-500 tabular-nums shrink-0">
          {photos.length}/{FOTO_CONSTRAINTS.maxPhotos} fotos
        </span>
      </div>

      {remainingSlots > 0 && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled && !processing) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`rounded-lg border border-dashed transition-colors ${
            compact ? 'p-4' : 'p-5'
          } text-center ${
            dragActive
              ? 'border-[#007a87] bg-[#e6f3f5]'
              : 'border-slate-300 bg-slate-50/70 hover:border-[#007a87]/70'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            disabled={disabled || processing}
            onChange={handleFileChange}
            className="sr-only"
            id={compact ? 'admin-foto-upload' : 'pauta-foto-upload'}
          />

          <div className="flex flex-col items-center gap-2">
            <ImagePlus className="w-6 h-6 text-[#007a87]" aria-hidden="true" />
            <p className="text-xs sm:text-sm text-slate-600">
              {processing
                ? 'Otimizando fotos selecionadas...'
                : 'Arraste suas fotos aqui ou escolha arquivos do celular ou computador'}
            </p>
            <button
              type="button"
              disabled={disabled || processing}
              onClick={() => inputRef.current?.click()}
              className="mt-1 inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#003366] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {processing ? 'Processando...' : 'Selecionar fotos (JPG, PNG, WebP)'}
              </span>
            </button>
            <p className="text-[11px] text-slate-500">
              Até {FOTO_CONSTRAINTS.maxPhotos} fotos nítidas em formato horizontal ou vertical. Para grandes pacotes ou vídeos, informe um link do Drive nos detalhes extras.
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <p role="alert" className="mt-2 text-xs font-medium text-red-700">
          {errorMsg}
        </p>
      )}

      {photos.length > 0 && (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {photos.map((photo, index) => (
            <div
              key={photo.localId}
              className="rounded-lg border border-slate-200 bg-white overflow-hidden flex flex-col"
            >
              <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
                <img
                  src={photo.dataUrl}
                  alt={photo.legenda || `Foto ${index + 1} da pauta`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemove(photo.localId)}
                  aria-label={`Remover foto ${index + 1}`}
                  className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 hover:bg-red-700 text-white transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="font-semibold text-[#003366]">
                    Foto {index + 1}
                  </span>
                  <span className="truncate">{photo.nomeArquivo}</span>
                </div>

                <input
                  type="text"
                  disabled={disabled}
                  maxLength={FOTO_CONSTRAINTS.legenda.maxLength}
                  value={photo.legenda}
                  onChange={(e) =>
                    handleUpdateField(photo.localId, 'legenda', e.target.value)
                  }
                  placeholder="Legenda breve (quem está na foto, momento)"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#007a87]"
                />

                <input
                  type="text"
                  disabled={disabled}
                  maxLength={FOTO_CONSTRAINTS.credito.maxLength}
                  value={photo.credito}
                  onChange={(e) =>
                    handleUpdateField(photo.localId, 'credito', e.target.value)
                  }
                  placeholder="Crédito da foto (ex.: Foto: João Silva)"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#007a87]"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
