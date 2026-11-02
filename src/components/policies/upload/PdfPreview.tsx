/**
 * The uploaded policy PDF, shown beside the policy form while it is reviewed (Upload Policy).
 * Loaded once from the backend (the reading's creator only, until the policy is saved) as a blob,
 * shown in the browser's own PDF viewer; `page` jumps to a page (the form's "page N" links).
 * The blob URL is released when the preview closes.
 */
'use client';

import React, { useEffect, useState } from 'react';
import { ExternalLink, FileText, Loader2 } from 'lucide-react';
import { getErrorMessage } from '../../../lib/api';
import { getExtractionDocument } from '../../../lib/extractions';

export const PdfPreview: React.FC<{ jobId: string; fileName: string; page: number }> = ({ jobId, fileName, page }) => {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setUrl(null);
    setError(null);
    getExtractionDocument(jobId).then(
      (blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
        setUrl(objectUrl);
      },
      (err) => !cancelled && setError(getErrorMessage(err, 'The PDF could not be shown.'))
    );
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [jobId]);

  return (
    <div className="rounded-card bg-white shadow-card overflow-hidden flex flex-col h-[70vh] lg:h-[calc(100vh-7.5rem)]">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-slate-100 text-sm">
        <FileText className="w-4 h-4 text-rose-600 shrink-0" />
        <span className="font-semibold text-slate-900 truncate flex-1">{fileName}</span>
        <span className="text-xs text-slate-500">Page {page}</span>
        {url && <a href={`${url}#page=${page}`} target="_blank" rel="noreferrer" className="text-xs text-primary-700 inline-flex items-center gap-1 hover:underline"><ExternalLink className="w-3.5 h-3.5" />Open</a>}
      </div>
      {error ? (
        <p className="p-4 text-sm text-rose-700">{error}</p>
      ) : url ? (
        // key: a new page number reloads the viewer at that page
        <iframe key={page} src={`${url}#page=${page}`} title={`PDF: ${fileName}`} className="w-full flex-1 bg-slate-100" />
      ) : (
        <div className="flex-1 flex items-center justify-center text-sm text-slate-500 gap-2"><Loader2 className="w-4 h-4 animate-spin" />Loading the PDF…</div>
      )}
    </div>
  );
};
