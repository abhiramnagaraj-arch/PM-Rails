import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Eye, FileText, Image as ImageIcon, Paperclip, Trash2, Upload, X } from 'lucide-react';
import type { AttachmentItem } from '../../types';
import { api, ApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatRelativeTime } from '../../utils/format';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AttachmentSection({
  scope,
  entityId,
  canUpload = true,
  canManageAll = false,
}: {
  scope: 'project' | 'task';
  entityId: number;
  canUpload?: boolean;
  canManageAll?: boolean;
}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [items, setItems] = useState<AttachmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTitle, setPreviewTitle] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list =
        scope === 'project'
          ? await api.attachments.listForProject(entityId)
          : await api.attachments.listForTask(entityId);
      setItems(list);
    } catch {
      showToast('Could not load attachments', 'error');
    } finally {
      setLoading(false);
    }
  }, [scope, entityId, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        const created =
          scope === 'project'
            ? await api.attachments.uploadToProject(entityId, file)
            : await api.attachments.uploadToTask(entityId, file);
        setItems((prev) => [created, ...prev]);
        showToast(`Uploaded ${created.original_filename}`, 'success');
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Upload failed', 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDownload = async (item: AttachmentItem) => {
    try {
      const blob = await api.attachments.fetchBlob(item.id, false);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = item.original_filename;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Download failed', 'error');
    }
  };

  const handlePreview = async (item: AttachmentItem) => {
    try {
      const blob = await api.attachments.fetchBlob(item.id, true);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
      setPreviewTitle(item.original_filename);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Preview failed', 'error');
    }
  };

  const handleDelete = async (item: AttachmentItem) => {
    try {
      await api.attachments.remove(item.id);
      setItems((prev) => prev.filter((a) => a.id !== item.id));
      showToast(`Deleted ${item.original_filename}`, 'info');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Delete failed', 'error');
    }
  };

  return (
    <section className="tile p-6 sm:p-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Paperclip className="h-4 w-4 text-[#8A8780]" />
          <h2 className="text-sm font-semibold text-[#18181B] dark:text-white">
            Attachments ({items.length})
          </h2>
        </div>
        <span className="text-[11px] text-[#8A8780]">
          Images (PNG, JPEG, GIF, WebP) &amp; PDF · max 10 MB
        </span>
      </div>

      {canUpload && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`mb-5 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition ${
            dragOver
              ? 'border-teal-500 bg-teal-500/10'
              : 'border-[#D4D1C8] bg-[#FAF9F6] hover:border-teal-500/60 dark:border-[#2C2C34] dark:bg-[#141418]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/gif,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <Upload className="h-5 w-5 text-[#8A8780]" />
          <p className="mt-1.5 text-xs font-medium text-[#18181B] dark:text-zinc-200">
            {uploading ? 'Validating & uploading...' : 'Drop files here or click to upload'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#8A8780]">
            File signature verified server-side · stored outside Git
          </p>
        </div>
      )}

      {loading ? (
        <p className="py-6 text-center text-xs text-[#8A8780]">Loading files...</p>
      ) : items.length === 0 ? (
        <p className="py-4 text-center text-xs text-[#8A8780]">No attachments yet.</p>
      ) : (
        <div className="divide-y divide-[#ECEAE4] dark:divide-[#242429]">
          {items.map((item) => {
            const canDelete = canManageAll || item.uploaded_by_user_id === user?.id;
            return (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F4F3EF] text-[#66635D] dark:bg-[#1D1D23] dark:text-zinc-300">
                    {item.is_image ? <ImageIcon className="h-4 w-4 text-teal-600" /> : <FileText className="h-4 w-4 text-rose-500" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-[#18181B] dark:text-white">
                      {item.original_filename}
                    </p>
                    <p className="truncate text-[11px] text-[#8A8780]">
                      {item.content_type} · {formatBytes(item.byte_size)} · {item.uploader_name} · {formatRelativeTime(item.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {item.is_image && (
                    <button
                      type="button"
                      onClick={() => handlePreview(item)}
                      title="Preview image"
                      className="icon-btn"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownload(item)}
                    title="Download"
                    className="icon-btn"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      title="Delete attachment"
                      className="icon-btn hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => {
            URL.revokeObjectURL(previewUrl);
            setPreviewUrl(null);
          }}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-white p-3 shadow-2xl dark:bg-[#141418]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-4 px-1">
              <p className="truncate text-xs font-semibold text-[#18181B] dark:text-white">
                {previewTitle}
              </p>
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(previewUrl);
                  setPreviewUrl(null);
                }}
                className="icon-btn"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewUrl}
              alt={previewTitle}
              className="max-h-[80vh] w-auto rounded-lg object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}
