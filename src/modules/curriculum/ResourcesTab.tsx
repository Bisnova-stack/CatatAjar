import React, { useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Plus,
  Presentation,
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
  BadgeTone,
  Button,
  Card,
  ConfirmBar,
  Drawer,
  EmptyState,
  Field,
  Input,
  Select,
  StatusBadge,
  Textarea,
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

const TYPE_META: Record<ResourceType, { label: string; tone: BadgeTone; icon: React.ReactNode }> = {
  slide: { label: 'Slide', tone: 'blue', icon: <Presentation className="h-4 w-4 text-blue-600" /> },
  pdf: { label: 'PDF / Modul', tone: 'rose', icon: <FileText className="h-4 w-4 text-[#8B1E1E]" /> },
  video: { label: 'Video', tone: 'amber', icon: <Video className="h-4 w-4 text-amber-600" /> },
  link: { label: 'Tautan', tone: 'emerald', icon: <Link2 className="h-4 w-4 text-[#1D4ED8]" /> },
  lkpd: { label: 'LKPD', tone: 'slate', icon: <FileText className="h-4 w-4 text-[#334E6F]" /> },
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
      // Save Drive-ready metadata without bloating localStorage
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
      <Card className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-44">
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | ResourceType)}
              aria-label="Filter tipe media"
            >
              <option value="all">Semua Tipe Media</option>
              <option value="slide">Slide Presentasi</option>
              <option value="pdf">PDF / Modul</option>
              <option value="video">Video Pembelajaran</option>
              <option value="link">Tautan Eksternal</option>
              <option value="lkpd">LKPD</option>
            </Select>
          </div>
          <div className="w-60">
            <Select
              value={tpFilter}
              onChange={(e) => setTpFilter(e.target.value)}
              aria-label={`Filter ${labels.tujuan}`}
            >
              <option value="all">Semua {labels.tujuan}</option>
              {objectives.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.kode} — {o.elemen}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <Button variant="primary" size="sm" onClick={openNew}>
          <Plus className="h-3.5 w-3.5" />
          Tambah Bahan Ajar
        </Button>
      </Card>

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
        <EmptyState
          icon={<FolderOpen className="h-5 w-5" />}
          title="Katalog bahan ajar masih kosong"
          description="Simpan slide, PDF, LKPD, video, atau tautan per TP agar siap dipakai langsung saat mengisi Jurnal Mengajar."
          actionLabel="Tambah Bahan Ajar"
          onAction={openNew}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleResources.map((res) => {
            const meta = TYPE_META[res.resourceType];
            const tp = db.objectives.find((o) => o.id === res.tpId);
            const plan = db.lessonPlans.find((p) => p.id === res.lessonPlanId);
            const canOpen = isExternalLink(res.urlOrDriveId) || isDataUrl(res.urlOrDriveId);
            return (
              <Card key={res.id} className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#D3E1F4] shrink-0">
                      {meta.icon}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <StatusBadge tone={meta.tone}>{meta.label}</StatusBadge>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(res)}
                        aria-label="Hapus bahan ajar"
                        className="rounded-lg p-1.5 text-[#647E9E] hover:bg-[#FADAD8] hover:text-[#8B1E1E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-[#0F2440] leading-snug">{res.title}</h3>
                    {res.notes ? <p className="text-xs text-[#4F6A8C] mt-1 line-clamp-2">{res.notes}</p> : null}
                    {res.fileName ? (
                      <p className="text-[11px] font-mono text-[#647E9E] mt-1.5 truncate">{res.fileName}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {tp ? <StatusBadge tone="emerald">{tp.kode}</StatusBadge> : null}
                    {plan ? (
                      <StatusBadge tone="slate" className="max-w-[180px] truncate">
                        {plan.judul}
                      </StatusBadge>
                    ) : null}
                  </div>
                </div>

                <div className="border-t border-[#BFD2EA]/80 pt-3 flex items-center justify-between text-xs">
                  <span className="text-[#647E9E] truncate max-w-[160px]">
                    {res.urlOrDriveId.startsWith('gdrive://') ? 'Siap Unggah Drive' : res.createdAt}
                  </span>
                  {canOpen ? (
                    <a
                      href={res.urlOrDriveId}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={isDataUrl(res.urlOrDriveId) ? res.fileName || res.title : undefined}
                      className="inline-flex items-center gap-1 font-medium text-[#1E40AF] hover:text-[#1E40AF]"
                    >
                      {isDataUrl(res.urlOrDriveId) ? 'Unduh' : 'Buka'}
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <span className="text-[#647E9E]">Tersimpan</span>
                  )}
                </div>
              </Card>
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
            <span className="block text-xs font-medium text-[#243D5C]">Atau Unggah Berkas Lokal (Siap Folder Drive Bahan_Ajar)</span>
            <input ref={fileRef} type="file" className="hidden" onChange={handleFilePick} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#94B2D8] bg-[#DCE7F5]/60 px-4 py-4 text-xs font-medium text-[#334E6F] hover:border-[#1D4ED8] hover:bg-[#D5E5FA]/40"
            >
              <UploadCloud className="h-4 w-4 text-[#647E9E]" />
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
