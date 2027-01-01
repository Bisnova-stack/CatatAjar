import React, { useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Layers,
  Link2,
  Plus,
  Presentation,
  Target,
  Trash2,
  UploadCloud,
  Video,
} from 'lucide-react';
import {
  AppDatabase,
  LearningObjective,
  LessonPlan,
  ResourceType,
  TeachingResource,
} from '../../types/app';
import { uid } from '../../utils/grades';
import {
  Button,
  ConfirmBar,
  Drawer,
  EmptyState,
  Field,
  Input,
  Select,
  Textarea,
  cn,
} from '../../components/ui/primitives';

interface ResourcesTabProps {
  db: AppDatabase;
  resources: TeachingResource[];
  objectives: LearningObjective[];
  lessonPlans: LessonPlan[];
  onUpsert: (payload: TeachingResource) => void;
  onDelete: (id: string) => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
}

const TYPE_META: Record<
  ResourceType,
  {
    label: string;
    iconBg: string;
    badgeCls: string;
    icon: React.ReactNode;
  }
> = {
  slide: {
    label: 'Slide',
    iconBg: 'bg-[#DBEAFE] text-[#2563EB]',
    badgeCls: 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]',
    icon: <Presentation className="h-5 w-5" />,
  },
  pdf: {
    label: 'PDF / Modul',
    iconBg: 'bg-[#FEE2E2] text-[#DC2626]',
    badgeCls: 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]',
    icon: <FileText className="h-5 w-5" />,
  },
  video: {
    label: 'Video',
    iconBg: 'bg-[#FEF3C7] text-[#D97706]',
    badgeCls: 'border-[#F2C97D] bg-[#FFFBEB] text-[#9A5B0B]',
    icon: <Video className="h-5 w-5" />,
  },
  link: {
    label: 'Tautan',
    iconBg: 'bg-[#DCFCE7] text-[#16A34A]',
    badgeCls: 'border-[#BBF7D0] bg-[#ECFDF5] text-[#166534]',
    icon: <Link2 className="h-5 w-5" />,
  },
  lkpd: {
    label: 'LKPD',
    iconBg: 'bg-[#EDE5FF] text-[#7C3AED]',
    badgeCls: 'border-[#DDD0FA] bg-[#F5F3FF] text-[#5B21B6]',
    icon: <FileText className="h-5 w-5" />,
  },
};

export const ResourcesTab: React.FC<ResourcesTabProps> = ({
  db,
  resources,
  objectives,
  lessonPlans,
  onUpsert,
  onDelete,
  notify,
}) => {
  const labels = db.settings.labels;
  const [typeFilter, setTypeFilter] = useState<'all' | ResourceType>('all');
  const [tpFilter, setTpFilter] = useState<string>('all');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<TeachingResource | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    title: '',
    resourceType: 'pdf' as ResourceType,
    tpId: '',
    lessonPlanId: '',
    urlOrDriveId: '',
    fileName: '',
    notes: '',
  });

  const visibleResources = useMemo(() => {
    return resources.filter((r) => {
      if (typeFilter !== 'all' && r.resourceType !== typeFilter) return false;
      if (tpFilter !== 'all' && r.tpId !== tpFilter) return false;
      return true;
    });
  }, [resources, typeFilter, tpFilter]);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1_500_000) {
      setForm((prev) => ({
        ...prev,
        fileName: file.name,
        urlOrDriveId: `gdrive://Bahan_Ajar/${file.name}`,
        title: prev.title || file.name.replace(/\.[^.]+$/, ''),
      }));
      notify('Berkas >1,5 MB dicatat sebagai metadata siap unggah ke folder Drive Bahan_Ajar.', 'info');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        fileName: file.name,
        urlOrDriveId: String(reader.result || ''),
        title: prev.title || file.name.replace(/\.[^.]+$/, ''),
      }));
      notify(`Berkas "${file.name}" siap disimpan ke katalog.`, 'info');
    };
    reader.readAsDataURL(file);
  };

  const openNew = () => {
    setForm({
      title: '',
      resourceType: 'pdf',
      tpId: objectives[0]?.id || '',
      lessonPlanId: '',
      urlOrDriveId: '',
      fileName: '',
      notes: '',
    });
    setDrawerOpen(true);
  };

  const saveForm = () => {
    if (!form.title.trim()) {
      notify('Judul bahan ajar wajib diisi.', 'error');
      return;
    }
    const payload: TeachingResource = {
      id: uid('res'),
      tpId: form.tpId,
      lessonPlanId: form.lessonPlanId,
      title: form.title.trim(),
      resourceType: form.resourceType,
      urlOrDriveId: form.urlOrDriveId.trim() || `gdrive://Bahan_Ajar/${form.title.trim()}`,
      fileName: form.fileName || undefined,
      notes: form.notes.trim(),
      createdAt: new Date().toISOString().slice(0, 10),
    };
    onUpsert(payload);
    setDrawerOpen(false);
    notify('Bahan ajar ditambahkan. Materi terkait otomatis muncul di Jurnal Mengajar.', 'success');
  };

  const isExternalLink = (val: string) => /^https?:\/\//i.test(val);
  const isDataUrl = (val: string) => val.startsWith('data:');

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)] md:flex-row md:items-end md:justify-between">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 flex-1 max-w-2xl">
          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <Layers className="h-3.5 w-3.5 text-[#2563EB]" />
              Tipe Media
            </span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | ResourceType)}
              aria-label="Filter tipe media"
              className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            >
              <option value="all">Semua Tipe Media</option>
              <option value="slide">Slide Presentasi</option>
              <option value="pdf">PDF / Modul</option>
              <option value="video">Video Pembelajaran</option>
              <option value="link">Tautan Eksternal</option>
              <option value="lkpd">LKPD</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <Target className="h-3.5 w-3.5 text-[#2563EB]" />
              Rujukan {labels.tujuan}
            </span>
            <select
              value={tpFilter}
              onChange={(e) => setTpFilter(e.target.value)}
              aria-label={`Filter ${labels.tujuan}`}
              className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            >
              <option value="all">Semua {labels.tujuan}</option>
              {objectives.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.kode} — {o.elemen}
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(37,99,235,0.24)] transition-all hover:bg-[#1D4ED8] shrink-0"
        >
          <Plus className="h-4 w-4" />
          Tambah Bahan Ajar
        </button>
      </div>

      {pendingDelete ? (
        <ConfirmBar
          message={`Hapus bahan ajar "${pendingDelete.title}" dari katalog?`}
          onConfirm={() => {
            onDelete(pendingDelete.id);
            setPendingDelete(null);
            notify('Bahan ajar dihapus.', 'info');
          }}
          onCancel={() => setPendingDelete(null)}
        />
      ) : null}

      {visibleResources.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
          <EmptyState
            icon={<FolderOpen className="h-5 w-5 text-[#2563EB]" />}
            title="Katalog bahan ajar masih kosong"
            description="Simpan slide, PDF, LKPD, video, atau tautan per TP agar siap dipakai langsung saat mengisi Jurnal Mengajar."
            actionLabel="Tambah Bahan Ajar"
            onAction={openNew}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleResources.map((res) => {
            const meta = TYPE_META[res.resourceType];
            const tp = db.objectives.find((o) => o.id === res.tpId);
            const plan = db.lessonPlans.find((p) => p.id === res.lessonPlanId);
            const canOpen = isExternalLink(res.urlOrDriveId) || isDataUrl(res.urlOrDriveId);
            return (
              <div
                key={res.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#DCE6F3] bg-white p-5 shadow-[0_2px_10px_rgba(15,41,74,0.04)] transition-all hover:border-[#BBD4F7] hover:shadow-[0_6px_18px_rgba(15,41,74,0.07)]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-xl', meta.iconBg)}>
                      {meta.icon}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                          meta.badgeCls,
                        )}
                      >
                        {meta.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(res)}
                        aria-label="Hapus bahan ajar"
                        className="rounded-lg p-1.5 text-[#647E9E] transition-colors hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold leading-snug text-[#0F2440]">{res.title}</h3>
                    {res.notes ? (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#4F6A8C]">{res.notes}</p>
                    ) : null}
                    {res.fileName ? (
                      <p className="mt-1.5 truncate text-[11px] font-medium text-[#647E9E]">{res.fileName}</p>
                    ) : null}
                  </div>
                  {(tp || plan) ? (
                    <div className="flex flex-wrap gap-1.5">
                      {tp ? (
                        <span className="inline-flex items-center rounded-full border border-[#BBF7D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#166534]">
                          {tp.kode}
                        </span>
                      ) : null}
                      {plan ? (
                        <span className="inline-flex max-w-[190px] truncate items-center rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569]">
                          {plan.judul}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center justify-between border-t border-[#EDF2F8] pt-3 text-xs">
                  <span className="max-w-[170px] truncate font-medium tabular-nums text-[#647E9E]">
                    {res.urlOrDriveId.startsWith('gdrive://') ? 'Siap Unggah Drive' : res.createdAt}
                  </span>
                  {canOpen ? (
                    <a
                      href={res.urlOrDriveId}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={isDataUrl(res.urlOrDriveId) ? res.fileName || res.title : undefined}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#EFF6FF] px-2.5 py-1 font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                    >
                      {isDataUrl(res.urlOrDriveId) ? 'Unduh' : 'Buka'}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-semibold text-[#64748B]">
                      Tersimpan
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Tambah Bahan Ajar & Media"
        subtitle="Tautkan ke TP/Modul agar langsung muncul di Jurnal Mengajar"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={saveForm}>
              Simpan ke Katalog
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Judul Bahan Ajar" required>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Contoh: Slide Materi Bilangan Bulat"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipe Media">
              <Select
                value={form.resourceType}
                onChange={(e) => setForm({ ...form, resourceType: e.target.value as ResourceType })}
              >
                <option value="slide">Slide</option>
                <option value="pdf">PDF / Modul</option>
                <option value="video">Video</option>
                <option value="link">Tautan</option>
                <option value="lkpd">LKPD</option>
              </Select>
            </Field>
            <Field label={`Tautkan ke ${labels.tujuan}`}>
              <Select value={form.tpId} onChange={(e) => setForm({ ...form, tpId: e.target.value })}>
                <option value="">— Umum —</option>
                {objectives.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.kode} — {o.elemen}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={`Tautkan ke ${labels.modulAjar} (Opsional)`}>
            <Select
              value={form.lessonPlanId}
              onChange={(e) => setForm({ ...form, lessonPlanId: e.target.value })}
            >
              <option value="">— Tidak ada —</option>
              {lessonPlans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.judul}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tautan Eksternal / ID Google Drive">
            <Input
              value={form.urlOrDriveId}
              onChange={(e) => setForm({ ...form, urlOrDriveId: e.target.value })}
              placeholder="https://drive.google.com/... atau https://youtube.com/..."
            />
          </Field>
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#183153]">
              Atau Unggah Berkas Lokal (Siap Folder Drive Bahan_Ajar)
            </span>
            <input ref={fileRef} type="file" className="hidden" onChange={handleFilePick} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#93B8EA] bg-[#F8FBFF] px-4 py-4 text-xs font-semibold text-[#1E3A5F] transition-colors hover:border-[#2563EB] hover:bg-[#EFF6FF]"
            >
              <UploadCloud className="h-5 w-5 text-[#2563EB]" />
              {form.fileName ? `Terpilih: ${form.fileName}` : 'Pilih berkas PDF, PPT, gambar, atau LKPD'}
            </button>
          </div>
          <Field label="Catatan Penggunaan">
            <Textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Keterangan singkat penggunaan di kelas..."
            />
          </Field>
        </div>
      </Drawer>
    </div>
  );
};
