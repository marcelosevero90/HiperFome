'use client';

import { useState } from 'react';
import { Upload, Loader2, X } from 'lucide-react';

export function ImageUploader({
  label,
  value,
  onChange,
  placeholder = 'https://... ou envie uma imagem',
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  placeholder?: string;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao enviar imagem.');
        return;
      }
      if (data.url) onChange(data.url);
    } catch {
      setError('Falha ao enviar arquivo.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <label className="hf-label">{label}</label>
      <div className="flex items-start gap-3">
        {value ? (
          <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#E6E6E6] shrink-0 bg-[#FAFAFA]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt={label} className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="Remover imagem"
              className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : null}
        <div className="flex-1 space-y-1.5">
          <div className="flex gap-2">
            <input
              type="text"
              className="hf-input text-xs"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder={placeholder}
            />
            <label className="btn-hf-secondary shrink-0 px-3 text-xs cursor-pointer">
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">Enviar</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFile}
                className="sr-only"
                disabled={uploading}
              />
            </label>
          </div>
          {error && <p className="text-xs text-[#D93829]">{error}</p>}
        </div>
      </div>
    </div>
  );
}
