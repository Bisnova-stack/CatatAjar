import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  HardDrive,
  Lock,
  Megaphone,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AdminAuditLogRow,
  AdminMetricsResponse,
  AdminOverviewResponse,
  AdminUserRow,
  PRIMARY_ADMIN_EMAIL,
  SessionBundle,
  SystemAnnouncement,
  fetchAdminAnnouncement,
  fetchAdminAuditLogs,
  fetchAdminMetrics,
  fetchAdminOverview,
  fetchAdminUsers,
  isAuthorizedAdminSession,
  revokeAdminUserToken,
  saveAdminAnnouncement,
  updateAdminUserSubscription,
} from '../services/tursoSyncClient';
import {
  Button,
  Card,
  ConfirmBar,
  Drawer,
  EmptyState,
  Field,
  Input,
  SegmentedTabs,
  Select,
  StatusBadge,
  Textarea,
  cn,
} from '../components/ui/primitives';

interface AdminViewProps {
  cloudSession: SessionBundle | null;
  notify: (title: string, tone?: 'info' | 'success' | 'error') => void;
}

type AdminTab = 'overview' | 'infra' | 'users' | 'system';

function formatNumber(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return new Intl.NumberFormat('id-ID').format(val);
}

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateTimeID(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatShortDateID(iso: string | null | undefined): string {
  if (!iso) return 'Tanpa batas';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const AdminView: React.FC<AdminViewProps> = ({ cloudSession, notify }) => {
  const authorized = isAuthorizedAdminSession(cloudSession);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [metrics, setMetrics] = useState<AdminMetricsResponse | null>(null);
  const [usersData, setUsersData] = useState<{ total: number; users: AdminUserRow[] }>({ total: 0, users: [] });
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRow[]>([]);
  const [announcement, setAnnouncement] = useState<SystemAnnouncement>({
    enabled: false,
    title: '',
    message: '',
    tone: 'info',
  });
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);

  // Filters for Users tab
  const [search, setSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Edit Subscription Drawer
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editPlan, setEditPlan] = useState<'trial' | 'free' | 'pro' | 'school'>('trial');
  const [editStatus, setEditStatus] = useState<'active' | 'past_due' | 'expired'>('active');
  const [editMaxClasses, setEditMaxClasses] = useState('20');
  const [editValidUntil, setEditValidUntil] = useState('');
  const [savingSub, setSavingSub] = useState(false);

  // Confirm revoke session
  const [revokeTarget, setRevokeTarget] = useState<AdminUserRow | null>(null);

  const loadAllOverviewAndMetrics = useCallback(async () => {
    if (!authorized) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [ov, mt, ann, logs] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminMetrics(),
        fetchAdminAnnouncement(),
        fetchAdminAuditLogs(50),
      ]);
      setOverview(ov);
      setMetrics(mt);
      setAnnouncement({
        enabled: Boolean(ann.enabled),
        title: ann.title || '',
        message: ann.message || '',
        tone: ann.tone || 'info',
        updatedBy: ann.updatedBy,
        updatedAt: ann.updatedAt,
      });
      setAuditLogs(logs.logs || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Gagal memuat data Panel Admin.');
    } finally {
      setLoading(false);
    }
  }, [authorized]);

  const loadUsers = useCallback(async () => {
    if (!authorized) return;
    try {
      const res = await fetchAdminUsers({
        search: search.trim() || undefined,
        plan: planFilter || undefined,
        status: statusFilter || undefined,
        limit: 50,
        offset: 0,
      });
      setUsersData({ total: res.total, users: res.users });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memuat daftar akun guru.', 'error');
    }
  }, [authorized, search, planFilter, statusFilter, notify]);

  useEffect(() => {
    void loadAllOverviewAndMetrics();
  }, [loadAllOverviewAndMetrics]);

  useEffect(() => {
    if (authorized) {
      void loadUsers();
    }
  }, [authorized, loadUsers]);

  const openEditUser = (u: AdminUserRow) => {
    setEditingUser(u);
    setEditPlan(u.subscription.plan);
    setEditStatus(u.subscription.status);
    setEditMaxClasses(String(u.subscription.maxClasses || 20));
    setEditValidUntil(u.subscription.validUntil ? u.subscription.validUntil.slice(0, 10) : '');
  };

  const handleSaveSubscription = async () => {
    if (!editingUser) return;
    const maxCls = Number(editMaxClasses);
    if (!Number.isInteger(maxCls) || maxCls < 1 || maxCls > 1000) {
      notify('Batas kelas harus berupa angka bulat antara 1 sampai 1000.', 'error');
      return;
    }
    setSavingSub(true);
    try {
      await updateAdminUserSubscription(editingUser.id, {
        plan: editPlan,
        status: editStatus,
        maxClasses: maxCls,
        validUntil: editValidUntil ? new Date(`${editValidUntil}T23:59:59.000Z`).toISOString() : null,
      });
      notify(`Paket langganan ${editingUser.email} diperbarui.`, 'success');
      setEditingUser(null);
      await Promise.all([loadUsers(), loadAllOverviewAndMetrics()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui langganan.', 'error');
    } finally {
      setSavingSub(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    try {
      await revokeAdminUserToken(revokeTarget.id);
      notify(`Sesi Google ${revokeTarget.email} berhasil dicabut.`, 'success');
      setRevokeTarget(null);
      await Promise.all([loadUsers(), loadAllOverviewAndMetrics()]);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mencabut sesi akun.', 'error');
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnnouncement(true);
    try {
      const saved = await saveAdminAnnouncement({
        enabled: Boolean(announcement.enabled),
        title: (announcement.title || '').trim(),
        message: (announcement.message || '').trim(),
        tone: announcement.tone || 'info',
      });
      setAnnouncement(saved);
      notify('Pengumuman sistem berhasil disimpan.', 'success');
      const logs = await fetchAdminAuditLogs(50);
      setAuditLogs(logs.logs || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan pengumuman.', 'error');
    } finally {
      setSavingAnnouncement(false);
    }
  };

  const maxDailyRequests = useMemo(() => {
    const series = metrics?.worker.dailySeries || [];
    return Math.max(1, ...series.map((d) => d.requests));
  }, [metrics]);

  if (!authorized) {
    return (
      <Card className="p-8 max-w-lg mx-auto my-10 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#FADAD8] text-[#8B1E1E] border border-[#EEA4A0]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="text-lg font-bold text-[#0F2440]">Akses Khusus Administrator</h1>
        <p className="text-sm text-[#4F6A8C] leading-relaxed">
          Halaman ini hanya dapat dibuka dengan akun Google administrator resmi{' '}
          <strong className="text-[#0F2440]">{PRIMARY_ADMIN_EMAIL}</strong>. Verifikasi juga dikunci di sisi server
          (<code className="text-xs font-mono">worker.js</code>).
        </p>
      </Card>
    );
  }

  const onboardingPct =
    overview && overview.users.total > 0
      ? Math.round((overview.users.onboardingCompleted / overview.users.total) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl bg-[#0F294A] border border-[#1E467A] px-6 py-5 text-[#F0F6FF] shadow-sm">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#FDE68A]">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Panel Administrator</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#F0F6FF]">Pusat Kontrol CatatAjar</h1>
          <p className="text-xs text-[#C3D5EC] truncate">
            Masuk sebagai <strong>{cloudSession?.user.email}</strong>
            {overview ? ` · Skema DB v${overview.schemaVersion} · Diperbarui ${formatDateTimeID(overview.generatedAt)}` : ''}
          </p>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            void loadAllOverviewAndMetrics();
            void loadUsers();
          }}
          disabled={loading}
          className="bg-[#1B4272] border-[#3464A2] text-[#F0F6FF] hover:bg-[#23528A]"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          <span>{loading ? 'Memuat...' : 'Segarkan Data'}</span>
        </Button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          active={activeTab}
          onChange={(id) => setActiveTab(id as AdminTab)}
          tabs={[
            { id: 'overview', label: 'Ringkasan' },
            { id: 'infra', label: 'Turso & Worker API' },
            { id: 'users', label: 'Akun Guru', count: usersData.total || overview?.users.total },
            { id: 'system', label: 'Pengumuman & Log' },
          ]}
        />
      </div>

      {loadError ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#EEA4A0] bg-[#FADAD8] px-4 py-3 text-sm text-[#8B1E1E]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-semibold">Gagal mengambil data dari Worker</p>
            <p className="text-xs mt-0.5">{loadError}</p>
          </div>
        </div>
      ) : null}

      {/* TAB 1: RINGKASAN */}
      {activeTab === 'overview' ? (
        <div className="space-y-6">
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#4F6A8C]">Total Guru Terdaftar</p>
                <p className="mt-2 text-2xl font-semibold text-[#0F2440] font-mono tabular-nums">
                  {formatNumber(overview?.users.total)}
                </p>
                <p className="mt-1 text-xs text-[#4F6A8C]">+{formatNumber(overview?.users.new30d)} dalam 30 hari</p>
              </div>
              <div className="bg-[#D5E5FA] text-[#1D4ED8] border border-[#93B8EA] p-2.5 rounded-lg shrink-0">
                <Users className="h-[18px] w-[18px]" />
              </div>
            </Card>

            <Card className="p-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#4F6A8C]">Guru Aktif</p>
                <p className="mt-2 text-2xl font-semibold text-[#0F2440] font-mono tabular-nums">
                  {formatNumber(overview?.users.active7d)}
                </p>
                <p className="mt-1 text-xs text-[#4F6A8C]">
                  7 hari terakhir · {formatNumber(overview?.users.active30d)} (30 hari)
                </p>
              </div>
              <div className="bg-[#D1F2E1] text-[#0E5A36] border border-[#86D9B1] p-2.5 rounded-lg shrink-0">
                <Activity className="h-[18px] w-[18px]" />
              </div>
            </Card>

            <Card className="p-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#4F6A8C]">Selesai Onboarding</p>
                <p className="mt-2 text-2xl font-semibold text-[#0F2440] font-mono tabular-nums">{onboardingPct}%</p>
                <p className="mt-1 text-xs text-[#4F6A8C]">
                  {formatNumber(overview?.users.onboardingCompleted)} guru · {formatNumber(overview?.users.driveReady)} Drive siap
                </p>
              </div>
              <div className="bg-[#FDECC8] text-[#B45309] border border-[#F2CA7E] p-2.5 rounded-lg shrink-0">
                <CheckCircle2 className="h-[18px] w-[18px]" />
              </div>
            </Card>

            <Card className="p-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#4F6A8C]">Panggilan API (30 Hari)</p>
                <p className="mt-2 text-2xl font-semibold text-[#0F2440] font-mono tabular-nums">
                  {formatNumber(metrics?.worker.requests30d)}
                </p>
                <p className="mt-1 text-xs text-[#4F6A8C]">
                  Hari ini: {formatNumber(metrics?.worker.internalRequestsToday)} · Error: {formatNumber(metrics?.worker.errors30d)}
                </p>
              </div>
              <div className="bg-[#D5E5FA] text-[#1D4ED8] border border-[#93B8EA] p-2.5 rounded-lg shrink-0">
                <Server className="h-[18px] w-[18px]" />
              </div>
            </Card>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Sebaran Paket */}
            <Card className="lg:col-span-6 overflow-hidden">
              <div className="border-b border-[#BFD2EA] bg-[#DCE7F5] px-5 py-3.5 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0F2440]">Sebaran Paket &amp; Status Akun</h2>
                <StatusBadge tone={(overview?.subscriptions.expiringSoon7d || 0) > 0 ? 'amber' : 'emerald'}>
                  {formatNumber(overview?.subscriptions.expiringSoon7d)} hampir habis (7h)
                </StatusBadge>
              </div>
              <div className="p-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(['trial', 'free', 'pro', 'school'] as const).map((plan) => (
                  <div key={plan} className="rounded-lg border border-[#BFD2EA] bg-[#EBF2FB] p-3 text-center">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#4F6A8C]">{plan}</p>
                    <p className="mt-1 text-xl font-bold font-mono text-[#0F2440] tabular-nums">
                      {formatNumber(overview?.subscriptions.byPlan[plan])}
                    </p>
                  </div>
                ))}
              </div>
              <div className="px-5 pb-5 flex flex-wrap gap-2">
                <StatusBadge tone="emerald">
                  Aktif: {formatNumber(overview?.subscriptions.byStatus.active)}
                </StatusBadge>
                <StatusBadge tone="amber">
                  Past Due: {formatNumber(overview?.subscriptions.byStatus.past_due)}
                </StatusBadge>
                <StatusBadge tone="rose">
                  Expired: {formatNumber(overview?.subscriptions.byStatus.expired)}
                </StatusBadge>
                <StatusBadge tone="slate">
                  Token Dicabut: {formatNumber(overview?.users.revoked)}
                </StatusBadge>
              </div>
            </Card>

            {/* Kesehatan Sistem & Total Konten */}
            <Card className="lg:col-span-6 overflow-hidden">
              <div className="border-b border-[#BFD2EA] bg-[#DCE7F5] px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[#0F2440]">Statistik Data &amp; Integrasi</h2>
              </div>
              <div className="p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-[#BFD2EA] bg-[#EBF2FB] p-3">
                    <p className="text-[11px] text-[#4F6A8C]">Total Kelas</p>
                    <p className="text-lg font-bold font-mono text-[#0F2440] tabular-nums">
                      {formatNumber(overview?.contentTotals.classes)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#BFD2EA] bg-[#EBF2FB] p-3">
                    <p className="text-[11px] text-[#4F6A8C]">Total Siswa</p>
                    <p className="text-lg font-bold font-mono text-[#0F2440] tabular-nums">
                      {formatNumber(overview?.contentTotals.students)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#BFD2EA] bg-[#EBF2FB] p-3">
                    <p className="text-[11px] text-[#4F6A8C]">Modul Ajar</p>
                    <p className="text-lg font-bold font-mono text-[#0F2440] tabular-nums">
                      {formatNumber(overview?.contentTotals.lessonPlans)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#BFD2EA] bg-[#EBF2FB] p-3">
                    <p className="text-[11px] text-[#4F6A8C]">Jurnal KBM</p>
                    <p className="text-lg font-bold font-mono text-[#0F2440] tabular-nums">
                      {formatNumber(overview?.contentTotals.journals)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <StatusBadge tone={overview?.dbStatus === 'ok' ? 'emerald' : 'rose'}>
                    Turso DB: {overview?.dbStatus === 'ok' ? 'Terhubung' : 'Cek Koneksi'}
                  </StatusBadge>
                  <StatusBadge tone={overview?.integrations.tursoApiConfigured ? 'emerald' : 'amber'}>
                    Turso Usage API: {overview?.integrations.tursoApiConfigured ? 'Live' : 'Estimasi SQL'}
                  </StatusBadge>
                  <StatusBadge tone={overview?.integrations.cloudflareApiConfigured ? 'emerald' : 'amber'}>
                    CF Analytics API: {overview?.integrations.cloudflareApiConfigured ? 'Live' : 'Log Internal'}
                  </StatusBadge>
                </div>
                <p className="text-[11px] text-[#4F6A8C]">
                  Privasi terjaga: Panel admin hanya menampilkan angka agregat dan metadata akun — isi nilai siswa dan
                  API key Gemini pribadi guru tidak pernah dikirim ke halaman ini.
                </p>
              </div>
            </Card>
          </div>
        </div>
      ) : null}

      {/* TAB 2: TURSO & WORKER API */}
      {activeTab === 'infra' ? (
        <div className="space-y-6">
          {/* Turso Usage Cards */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-[#1D4ED8]" />
                <h2 className="text-base font-semibold text-[#0F2440]">Pemakaian Turso Database (Bulan Berjalan)</h2>
              </div>
              <StatusBadge tone={metrics?.turso.live ? 'emerald' : 'amber'}>
                {metrics?.turso.live ? 'Data Live Turso API' : 'Estimasi Lokal SQL'}
              </StatusBadge>
            </div>

            {metrics?.turso.error && !metrics.turso.live ? (
              <div className="rounded-lg border border-[#F2CA7E] bg-[#FDECC8] px-4 py-2.5 text-xs text-[#8A4B08]">
                {metrics.turso.error} Tambahkan via{' '}
                <code className="font-mono font-semibold">npx wrangler secret put TURSO_API_TOKEN</code> (beserta{' '}
                <code className="font-mono">TURSO_ORG</code> &amp; <code className="font-mono">TURSO_DB_NAME</code>)
                untuk menampilkan kuota resmi <em>Rows Read / Written</em> secara langsung.
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Card className="p-5">
                <p className="text-xs font-medium text-[#4F6A8C]">Rows Read</p>
                <p className="mt-2 text-2xl font-bold font-mono text-[#0F2440] tabular-nums">
                  {metrics?.turso.live ? formatNumber(metrics.turso.rowsRead) : 'Perlu Token'}
                </p>
                <p className="mt-1 text-xs text-[#4F6A8C]">
                  {metrics?.turso.live ? 'Bulan ini (Turso Platform API)' : 'Isi TURSO_API_TOKEN untuk data live'}
                </p>
              </Card>

              <Card className="p-5">
                <p className="text-xs font-medium text-[#4F6A8C]">Rows Written</p>
                <p className="mt-2 text-2xl font-bold font-mono text-[#0F2440] tabular-nums">
                  {metrics?.turso.live ? formatNumber(metrics.turso.rowsWritten) : 'Perlu Token'}
                </p>
                <p className="mt-1 text-xs text-[#4F6A8C]">
                  {metrics?.turso.live ? 'Bulan ini (Turso Platform API)' : 'Isi TURSO_API_TOKEN untuk data live'}
                </p>
              </Card>

              <Card className="p-5 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#4F6A8C]">Storage Used</p>
                  <p className="mt-2 text-2xl font-bold font-mono text-[#0F2440] tabular-nums">
                    {formatBytes(
                      metrics?.turso.live ? metrics.turso.storageBytes : metrics?.turso.estimatedStorageBytes,
                    )}
                  </p>
                  <p className="mt-1 text-xs text-[#4F6A8C] tabular-nums">
                    {formatNumber(metrics?.turso.totalTableRows)} total baris tersimpan
                  </p>
                </div>
                <div className="bg-[#D5E5FA] text-[#1D4ED8] border border-[#93B8EA] p-2.5 rounded-lg shrink-0">
                  <HardDrive className="h-[18px] w-[18px]" />
                </div>
              </Card>
            </div>
          </section>

          {/* Cloudflare Worker Usage */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Server className="h-4 w-4 text-[#1D4ED8]" />
                <h2 className="text-base font-semibold text-[#0F2440]">Pemanggilan API Cloudflare Worker (30 Hari)</h2>
              </div>
              <StatusBadge tone={metrics?.worker.live ? 'emerald' : 'blue'}>
                {metrics?.worker.live ? 'Data Live Cloudflare Analytics' : 'Penghitung Internal Worker'}
              </StatusBadge>
            </div>

            {metrics?.worker.error && !metrics.worker.live ? (
              <div className="rounded-lg border border-[#93B8EA] bg-[#DCE7F5] px-4 py-2.5 text-xs text-[#1E3A5F]">
                {metrics.worker.error} Saat ini menampilkan penghitung internal Worker yang tersimpan di tabel{' '}
                <code className="font-mono">api_usage_daily</code>. Tambahkan{' '}
                <code className="font-mono">CF_API_TOKEN</code> &amp; <code className="font-mono">CF_ACCOUNT_ID</code>{' '}
                bila ingin menarik metrik resmi Cloudflare GraphQL (termasuk CPU time P50/P99).
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="p-4">
                <p className="text-xs font-medium text-[#4F6A8C]">Total Requests (30h)</p>
                <p className="mt-1.5 text-xl font-bold font-mono text-[#0F2440] tabular-nums">
                  {formatNumber(metrics?.worker.requests30d)}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-[#4F6A8C]">Requests Hari Ini</p>
                <p className="mt-1.5 text-xl font-bold font-mono text-[#0F2440] tabular-nums">
                  {formatNumber(metrics?.worker.internalRequestsToday)}
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-[#4F6A8C]">Error (4xx / 5xx)</p>
                <p className="mt-1.5 text-xl font-bold font-mono text-[#0F2440] tabular-nums">
                  {formatNumber(metrics?.worker.internalErrors4xx30d)} /{' '}
                  <span className="text-[#8B1E1E]">{formatNumber(metrics?.worker.internalErrors5xx30d)}</span>
                </p>
              </Card>
              <Card className="p-4">
                <p className="text-xs font-medium text-[#4F6A8C]">CPU Time (P50 / P99)</p>
                <p className="mt-1.5 text-xl font-bold font-mono text-[#0F2440] tabular-nums">
                  {metrics?.worker.cpuTimeP50Ms !== null && metrics?.worker.cpuTimeP50Ms !== undefined
                    ? `${metrics.worker.cpuTimeP50Ms} / ${metrics.worker.cpuTimeP99Ms} ms`
                    : '—'}
                </p>
              </Card>
            </div>

            {/* Daily Bar Chart */}
            <Card className="p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-[#0F2440]">Tren Pemanggilan Harian</h3>
                <span className="text-xs text-[#4F6A8C]">Maks: {formatNumber(maxDailyRequests)} req/hari</span>
              </div>
              {(metrics?.worker.dailySeries || []).length === 0 ? (
                <p className="text-xs text-[#4F6A8C] py-6 text-center">
                  Belum ada catatan trafik harian. Trafik akan terisi otomatis saat guru menggunakan aplikasi cloud.
                </p>
              ) : (
                <div className="flex items-end gap-1.5 h-36 overflow-x-auto pb-1">
                  {(metrics?.worker.dailySeries || []).slice(-30).map((d) => {
                    const heightPct = Math.max(4, Math.round((d.requests / maxDailyRequests) * 100));
                    return (
                      <div
                        key={d.day}
                        title={`${d.day}: ${formatNumber(d.requests)} requests (${d.errors} errors)`}
                        className="flex flex-col items-center justify-end flex-1 min-w-[16px] h-full gap-1 group"
                      >
                        <div className="w-full flex items-end justify-center h-[112px]">
                          <div
                            className={cn(
                              'w-full max-w-[26px] rounded-t-md transition-all',
                              d.errors > 0 ? 'bg-[#D97706]' : 'bg-[#1D4ED8] group-hover:bg-[#1E40AF]',
                            )}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-[9px] font-mono text-[#4F6A8C]">{d.day.slice(5)}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Tables Breakdown Side by Side */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="overflow-hidden">
                <div className="border-b border-[#BFD2EA] bg-[#DCE7F5] px-5 py-3">
                  <h3 className="text-sm font-semibold text-[#0F2440]">Rincian Endpoint Worker (30 Hari)</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E6EEF8] text-[#334E6F] border-b border-[#BFD2EA]">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Endpoint</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Requests</th>
                        <th className="px-4 py-2.5 font-semibold text-right">4xx</th>
                        <th className="px-4 py-2.5 font-semibold text-right">5xx</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#BFD2EA]">
                      {(metrics?.worker.endpoints || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-6 text-center text-[#4F6A8C]">
                            Belum ada data endpoint tercatat.
                          </td>
                        </tr>
                      ) : (
                        (metrics?.worker.endpoints || []).map((ep) => (
                          <tr key={ep.endpoint} className="hover:bg-[#E8F0FA]">
                            <td className="px-4 py-2.5 font-mono font-medium text-[#0F2440]">{ep.endpoint}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(ep.requests)}</td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#8A4B08]">
                              {formatNumber(ep.errors4xx)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#8B1E1E]">
                              {formatNumber(ep.errors5xx)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>

              <Card className="overflow-hidden">
                <div className="border-b border-[#BFD2EA] bg-[#DCE7F5] px-5 py-3">
                  <h3 className="text-sm font-semibold text-[#0F2440]">Ukuran Tabel Turso (Estimasi JSON)</h3>
                </div>
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#E6EEF8] text-[#334E6F] border-b border-[#BFD2EA] sticky top-0">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Tabel</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Baris</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Ukuran</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#BFD2EA]">
                      {(metrics?.turso.tables || []).map((tbl) => (
                        <tr key={tbl.name} className="hover:bg-[#E8F0FA]">
                          <td className="px-4 py-2 font-mono text-[#0F2440]">{tbl.name}</td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums">{formatNumber(tbl.rows)}</td>
                          <td className="px-4 py-2 text-right font-mono tabular-nums text-[#4F6A8C]">
                            {tbl.bytes > 0 ? formatBytes(tbl.bytes) : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          </section>
        </div>
      ) : null}

      {/* TAB 3: AKUN GURU */}
      {activeTab === 'users' ? (
        <div className="space-y-4">
          <Card className="p-4 flex flex-col gap-3 md:flex-row md:items-end">
            <div className="flex-1 min-w-0">
              <Field label="Cari Guru">
                <div className="relative">
                  <Search className="h-4 w-4 text-[#647E9E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Cari nama atau email Google..."
                    className="pl-9"
                  />
                </div>
              </Field>
            </div>
            <div className="w-full md:w-40">
              <Field label="Paket">
                <Select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
                  <option value="">Semua Paket</option>
                  <option value="trial">Trial</option>
                  <option value="free">Free</option>
                  <option value="pro">Pro</option>
                  <option value="school">School</option>
                </Select>
              </Field>
            </div>
            <div className="w-full md:w-40">
              <Field label="Status">
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="">Semua Status</option>
                  <option value="active">Active</option>
                  <option value="past_due">Past Due</option>
                  <option value="expired">Expired</option>
                </Select>
              </Field>
            </div>
            <Button variant="secondary" onClick={() => void loadUsers()}>
              Filter
            </Button>
          </Card>

          <Card className="overflow-hidden">
            {usersData.users.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="Tidak ada akun guru ditemukan"
                  description="Ubah filter pencarian atau tunggu guru pertama mendaftar melalui Google Sign-In."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#DCE7F5] text-[#243D5C] border-b border-[#BFD2EA]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Akun Guru</th>
                      <th className="px-4 py-3 font-semibold">Paket &amp; Status</th>
                      <th className="px-4 py-3 font-semibold">Masa Aktif</th>
                      <th className="px-4 py-3 font-semibold">Pemakaian</th>
                      <th className="px-4 py-3 font-semibold">Kesiapan</th>
                      <th className="px-4 py-3 font-semibold">Login Terakhir</th>
                      <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#BFD2EA]">
                    {usersData.users.map((u) => (
                      <tr key={u.id} className="hover:bg-[#E8F0FA] align-top">
                        <td className="px-4 py-3 min-w-[200px]">
                          <p className="font-semibold text-[#0F2440]">{u.name || 'Tanpa Nama'}</p>
                          <p className="text-[#4F6A8C] mt-0.5 break-all">{u.email}</p>
                          {u.role === 'admin' ? (
                            <StatusBadge tone="amber" className="mt-1">
                              Admin
                            </StatusBadge>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 space-y-1">
                          <StatusBadge tone="blue">{u.subscription.plan.toUpperCase()}</StatusBadge>
                          <div>
                            <StatusBadge
                              tone={
                                u.subscription.status === 'active'
                                  ? 'emerald'
                                  : u.subscription.status === 'past_due'
                                  ? 'amber'
                                  : 'rose'
                              }
                            >
                              {u.subscription.status}
                            </StatusBadge>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#243D5C]">
                          <p className="tabular-nums">{formatShortDateID(u.subscription.validUntil)}</p>
                          <p className="text-[11px] text-[#4F6A8C]">Maks {u.subscription.maxClasses} kelas</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#243D5C] tabular-nums">
                          <p>{u.counts.classes} kelas · {u.counts.students} siswa</p>
                          <p className="text-[11px] text-[#4F6A8C]">{u.counts.journals} jurnal KBM</p>
                        </td>
                        <td className="px-4 py-3 space-y-1">
                          <StatusBadge tone={u.onboardingCompleted ? 'emerald' : 'slate'}>
                            {u.onboardingCompleted ? 'Onboarded' : 'Belum Onboarding'}
                          </StatusBadge>
                          <div>
                            <StatusBadge tone={u.tokenStatus === 'revoked' ? 'rose' : u.driveReady ? 'emerald' : 'slate'}>
                              {u.tokenStatus === 'revoked' ? 'Sesi Dicabut' : u.driveReady ? 'Drive Siap' : 'Drive Belum'}
                            </StatusBadge>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#4F6A8C] tabular-nums">
                          {formatDateTimeID(u.lastLoginAt)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                          <Button size="sm" variant="secondary" onClick={() => openEditUser(u)}>
                            Kelola Paket
                          </Button>
                          {u.id !== cloudSession?.user.id && u.tokenStatus !== 'revoked' ? (
                            <Button size="sm" variant="danger" onClick={() => setRevokeTarget(u)}>
                              Cabut
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* TAB 4: PENGUMUMAN & AUDIT LOG */}
      {activeTab === 'system' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          <Card className="lg:col-span-5 overflow-hidden">
            <div className="border-b border-[#BFD2EA] bg-[#DCE7F5] px-5 py-3.5 flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-[#1D4ED8]" />
              <h2 className="text-sm font-semibold text-[#0F2440]">Banner Pengumuman Global</h2>
            </div>
            <form onSubmit={handleSaveAnnouncement} className="p-5 space-y-4">
              <label className="flex items-center justify-between gap-3 rounded-lg border border-[#BFD2EA] bg-[#EBF2FB] px-3.5 py-2.5 cursor-pointer">
                <span className="text-xs font-semibold text-[#0F2440]">Tampilkan di Dashboard seluruh guru</span>
                <input
                  type="checkbox"
                  checked={Boolean(announcement.enabled)}
                  onChange={(e) => setAnnouncement((prev) => ({ ...prev, enabled: e.target.checked }))}
                  className="h-4 w-4 accent-[#1D4ED8]"
                />
              </label>

              <Field label="Tipe Pesan">
                <Select
                  value={announcement.tone || 'info'}
                  onChange={(e) =>
                    setAnnouncement((prev) => ({
                      ...prev,
                      tone: e.target.value as SystemAnnouncement['tone'],
                    }))
                  }
                >
                  <option value="info">Info (Biru)</option>
                  <option value="success">Pembaruan Selesai (Hijau)</option>
                  <option value="warning">Peringatan / Jadwal Maintenance (Amber)</option>
                  <option value="danger">Penting / Gangguan (Merah)</option>
                </Select>
              </Field>

              <Field label="Judul Singkat" hint="Maks 120 karakter">
                <Input
                  value={announcement.title || ''}
                  maxLength={120}
                  onChange={(e) => setAnnouncement((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="Contoh: Pemeliharaan Terjadwal Minggu Malam"
                />
              </Field>

              <Field label="Isi Pengumuman" hint="Maks 600 karakter">
                <Textarea
                  rows={3}
                  maxLength={600}
                  value={announcement.message || ''}
                  onChange={(e) => setAnnouncement((prev) => ({ ...prev, message: e.target.value }))}
                  placeholder="Tuliskan informasi penting atau pembaruan fitur untuk semua guru..."
                />
              </Field>

              {announcement.message ? (
                <div
                  className={cn(
                    'rounded-lg border px-3.5 py-2.5 text-xs',
                    announcement.tone === 'danger' && 'border-[#EEA4A0] bg-[#FADAD8] text-[#8B1E1E]',
                    announcement.tone === 'warning' && 'border-[#F2CA7E] bg-[#FDECC8] text-[#8A4B08]',
                    announcement.tone === 'success' && 'border-[#86D9B1] bg-[#D1F2E1] text-[#0E5A36]',
                    (!announcement.tone || announcement.tone === 'info') &&
                      'border-[#93B8EA] bg-[#D5E5FA] text-[#133C8A]',
                  )}
                >
                  <p className="font-semibold">{announcement.title || 'Preview Pengumuman'}</p>
                  <p className="mt-0.5">{announcement.message}</p>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[#4F6A8C]">
                  {announcement.updatedAt ? `Terakhir: ${formatDateTimeID(announcement.updatedAt)}` : 'Belum pernah diubah'}
                </span>
                <Button type="submit" variant="primary" size="sm" disabled={savingAnnouncement}>
                  {savingAnnouncement ? 'Menyimpan...' : 'Simpan Pengumuman'}
                </Button>
              </div>
            </form>
          </Card>

          <Card className="lg:col-span-7 overflow-hidden">
            <div className="border-b border-[#BFD2EA] bg-[#DCE7F5] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[#0F2440]">Log Audit Admin</h2>
            </div>
            {auditLogs.length === 0 ? (
              <p className="p-6 text-xs text-[#4F6A8C] text-center">Belum ada riwayat perubahan admin.</p>
            ) : (
              <div className="divide-y divide-[#BFD2EA] max-h-[500px] overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="px-5 py-3 text-xs space-y-1 hover:bg-[#E8F0FA]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge
                        tone={
                          log.action === 'REVOKE_TOKEN'
                            ? 'rose'
                            : log.action === 'UPDATE_ANNOUNCEMENT'
                            ? 'blue'
                            : 'amber'
                        }
                      >
                        {log.action}
                      </StatusBadge>
                      <span className="text-[11px] text-[#4F6A8C] tabular-nums">
                        {formatDateTimeID(log.createdAt)}
                      </span>
                    </div>
                    <p className="text-[#0F2440]">
                      Oleh <strong>{log.adminEmail}</strong>
                      {log.targetEmail ? (
                        <>
                          {' '}
                          → target <strong>{log.targetEmail}</strong>
                        </>
                      ) : null}
                    </p>
                    <p className="font-mono text-[11px] text-[#4F6A8C] break-all">
                      {JSON.stringify(log.detail)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* Edit Subscription Drawer */}
      <Drawer
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Kelola Paket & Akses Guru"
        subtitle={editingUser ? `${editingUser.name || 'Guru'} · ${editingUser.email}` : undefined}
        widthClass="max-w-md"
        footer={
          <>
            <Button size="sm" variant="secondary" onClick={() => setEditingUser(null)}>
              Batal
            </Button>
            <Button size="sm" variant="primary" disabled={savingSub} onClick={() => void handleSaveSubscription()}>
              {savingSub ? 'Menyimpan...' : 'Simpan Perubahan'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Paket Langganan">
            <Select
              value={editPlan}
              onChange={(e) => setEditPlan(e.target.value as 'trial' | 'free' | 'pro' | 'school')}
            >
              <option value="trial">Trial</option>
              <option value="free">Free</option>
              <option value="pro">Pro</option>
              <option value="school">School</option>
            </Select>
          </Field>

          <Field label="Status Akun">
            <Select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as 'active' | 'past_due' | 'expired')}
            >
              <option value="active">Active (Dapat menyimpan data)</option>
              <option value="past_due">Past Due</option>
              <option value="expired">Expired (Terkunci push sync)</option>
            </Select>
          </Field>

          <Field label="Batas Maksimal Kelas" hint="1 – 1000">
            <Input
              type="number"
              min={1}
              max={1000}
              value={editMaxClasses}
              onChange={(e) => setEditMaxClasses(e.target.value)}
            />
          </Field>

          <Field label="Masa Aktif Hingga" hint="Kosongkan untuk tanpa batas">
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={editValidUntil}
                onChange={(e) => setEditValidUntil(e.target.value)}
              />
              {editValidUntil ? (
                <Button size="sm" variant="ghost" onClick={() => setEditValidUntil('')} title="Hapus batas tanggal">
                  <XCircle className="h-4 w-4" />
                </Button>
              ) : null}
            </div>
          </Field>
        </div>
      </Drawer>

      {/* Confirm Revoke Dialog */}
      {revokeTarget ? (
        <ConfirmBar
          title="Cabut Sesi Google Guru?"
          message={`Token Google Drive milik ${revokeTarget.email} akan dicabut dan dihapus dari server. Pengguna harus login ulang menggunakan Google untuk menyinkronkan kembali.`}
          confirmLabel="Ya, Cabut Sesi"
          onConfirm={() => void handleConfirmRevoke()}
          onCancel={() => setRevokeTarget(null)}
        />
      ) : null}
    </div>
  );
};
