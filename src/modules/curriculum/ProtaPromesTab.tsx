import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Lock, Wand2 } from 'lucide-react';
import {
  AppDatabase,
  ClassRoom,
  LearningObjective,
  PromesMapping,
} from '../../types/app';
import { LockedWeekInfo } from '../../hooks/useTeachingMaterialsData';
import {
  exportObjectivesDocx,
  exportObjectivesPdf,
  exportProtaPromesXlsx,
} from '../../services/exportService';
import { getSemesterMonths, getShortMonthLabel, getWeeksCountForMonth } from '../../utils/grades';
import {
  ActionMenu,
  Button,
  Card,
  EmptyState,
  SegmentedTabs,
  StatusBadge,
  cn,
} from '../../components/ui/primitives';

interface ProtaPromesTabProps {
  db: AppDatabase;
  filteredObjectives: LearningObjective[];
  promesMappings: PromesMapping[];
  activeClass: ClassRoom | undefined;
  academicYear: string;
  getLockedWeeks: (sem: 'Ganjil' | 'Genap') => Map<string, LockedWeekInfo>;
  computeEffectiveJP: (jpPerMinggu: number, sem?: 'Ganjil' | 'Genap' | 'Tahunan') => number;
  onSetCellJP: (tpId: string, sem: 'Ganjil' | 'Genap', month: number, weekNumber: number, jpCount: number) => void;
  onAutoDistribute: (classObjectives: LearningObjective[], jpPerWeek: number, sem: 'Ganjil' | 'Genap') => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ProtaPromesTab: React.FC<ProtaPromesTabProps> = ({
  db,
  filteredObjectives,
  promesMappings,
  activeClass,
  academicYear,
  getLockedWeeks,
  computeEffectiveJP,
  onSetCellJP,
  onAutoDistribute,
  notify,
}) => {
  const labels = db.settings.labels;
  const [subMode, setSubMode] = useState<'prota' | 'promes'>('prota');
  const [promesSemester, setPromesSemester] = useState<'Ganjil' | 'Genap'>(db.settings.profile.semester);

  useEffect(() => {
    setPromesSemester(db.settings.profile.semester);
  }, [db.settings.profile.semester]);

  const jpPerMinggu = activeClass?.jpPerMinggu || 4;
  const effectiveYearJP = computeEffectiveJP(jpPerMinggu, 'Tahunan');
  const effectiveSemJP = computeEffectiveJP(jpPerMinggu, promesSemester);

  const totalPlanYearJP = useMemo(
    () => filteredObjectives.reduce((sum, o) => sum + (Number(o.alokasiJP) || 0), 0),
    [filteredObjectives],
  );
  const ganjilJP = useMemo(
    () => filteredObjectives.filter((o) => o.semester === 'Ganjil').reduce((s, o) => s + o.alokasiJP, 0),
    [filteredObjectives],
  );
  const genapJP = useMemo(
    () => filteredObjectives.filter((o) => o.semester === 'Genap').reduce((s, o) => s + o.alokasiJP, 0),
    [filteredObjectives],
  );
  const diffYear = totalPlanYearJP - effectiveYearJP;

  // Promes matrix data
  const months = getSemesterMonths(promesSemester);
  const lockedMap = getLockedWeeks(promesSemester);
  const promesObjectives = useMemo(
    () => filteredObjectives.filter((o) => o.semester === promesSemester),
    [filteredObjectives, promesSemester],
  );

  const cellMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of promesMappings) {
      if (m.semester === promesSemester && (!academicYear || m.academicYear === academicYear)) {
        map.set(`${m.tpId}-${m.month}-${m.weekNumber}`, m.jpCount);
      }
    }
    return map;
  }, [promesMappings, promesSemester, academicYear]);

  const ganjilObjectives = useMemo(() => filteredObjectives.filter((o) => o.semester === 'Ganjil'), [filteredObjectives]);
  const genapObjectives = useMemo(() => filteredObjectives.filter((o) => o.semester === 'Genap'), [filteredObjectives]);
  const lockedGanjil = getLockedWeeks('Ganjil');
  const lockedGenap = getLockedWeeks('Genap');

  const rmeSem = useMemo(() => {
    let totalCalWeeks = 0;
    let nonEff = 0;
    months.forEach((m) => {
      const wc = getWeeksCountForMonth(m, academicYear);
      totalCalWeeks += wc;
      for (let w = 1; w <= wc; w++) {
        if (lockedMap.has(`${m}-M${w}`)) nonEff += 1;
      }
    });
    const eff = totalCalWeeks - nonEff;
    return { totalCalWeeks, nonEff, eff };
  }, [months, lockedMap, academicYear]);

  const weeklyTotals = useMemo(() => {
    const totals: number[] = [];
    months.forEach((m) => {
      for (let w = 1; w <= 5; w++) {
        let sum = 0;
        promesObjectives.forEach((tp) => {
          sum += cellMap.get(`${tp.id}-${m}-${w}`) || 0;
        });
        totals.push(sum);
      }
    });
    return totals;
  }, [months, promesObjectives, cellMap]);

  const lockedEntries = useMemo(() => Array.from(lockedMap.entries()), [lockedMap]);

  const getDistributedForTp = (tpId: string) => {
    let total = 0;
    months.forEach((m) => {
      for (let w = 1; w <= 5; w++) {
        total += cellMap.get(`${tpId}-${m}-${w}`) || 0;
      }
    });
    return total;
  };

  const cycleCellJP = (tp: LearningObjective, month: number, week: number) => {
    const current = cellMap.get(`${tp.id}-${month}-${week}`) || 0;
    const step = Math.max(1, Math.min(2, jpPerMinggu));
    let next = 0;
    if (current === 0) next = Math.min(step, jpPerMinggu);
    else if (current < jpPerMinggu) next = Math.min(current + step, jpPerMinggu);
    else next = 0;
    onSetCellJP(tp.id, promesSemester, month, week, next);
  };

  return (
    <div className="space-y-5">
      {/* Control Strip */}
      <Card className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <SegmentedTabs
            tabs={[
              { id: 'prota', label: `${labels.prota} (Tahunan)` },
              { id: 'promes', label: `${labels.promes} (Matriks Mingguan)` },
            ]}
            active={subMode}
            onChange={(v) => setSubMode(v as 'prota' | 'promes')}
          />
          {subMode === 'promes' ? (
            <SegmentedTabs
              tabs={[
                { id: 'Ganjil', label: 'Ganjil (Jul–Des)' },
                { id: 'Genap', label: 'Genap (Jan–Jun)' },
              ]}
              active={promesSemester}
              onChange={(v) => setPromesSemester(v as 'Ganjil' | 'Genap')}
            />
          ) : null}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {subMode === 'promes' && promesObjectives.length > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                onAutoDistribute(promesObjectives, jpPerMinggu, promesSemester);
                notify(`JP Semester ${promesSemester} didistribusikan otomatis ke minggu efektif.`, 'success');
              }}
            >
              <Wand2 className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Distribusi Otomatis
            </Button>
          ) : null}
          <ActionMenu
            items={[
              {
                label: 'Ekspor Excel (.xlsx)',
                onClick: () =>
                  exportProtaPromesXlsx(filteredObjectives, activeClass, db.settings, {
                    promesMappings,
                    lockedGanjil,
                    lockedGenap,
                    effectiveYearJP,
                  }),
                disabled: filteredObjectives.length === 0,
              },
              {
                label: 'Ekspor Word (.docx)',
                onClick: () =>
                  exportObjectivesDocx(filteredObjectives, activeClass, db.settings, {
                    effectiveYearJP,
                    lockedMap,
                  }),
                disabled: filteredObjectives.length === 0,
              },
              {
                label: 'Cetak PDF Resmi',
                onClick: () =>
                  exportObjectivesPdf(filteredObjectives, activeClass, db.settings, {
                    promesMappings,
                    promesSemester,
                    lockedMap,
                    effectiveYearJP,
                  }),
                disabled: filteredObjectives.length === 0,
              },
            ]}
          />
        </div>
      </Card>

      {/* Prota Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-[#4F6A8C]">JP Efektif Setahun (Kalender)</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F2440]">
            {effectiveYearJP} <span className="text-xs font-normal text-[#4F6A8C]">JP</span>
          </p>
          <p className="text-[11px] text-[#4F6A8C] mt-0.5">{jpPerMinggu} JP/minggu × minggu efektif</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#4F6A8C]">Total Alokasi {labels.tujuan}</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F2440]">
            {totalPlanYearJP} <span className="text-xs font-normal text-[#4F6A8C]">JP</span>
          </p>
          <p className="text-[11px] text-[#4F6A8C] mt-0.5">
            Ganjil {ganjilJP} JP · Genap {genapJP} JP
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#4F6A8C]">Keseimbangan Waktu</p>
          <div className="mt-2">
            {diffYear === 0 ? (
              <StatusBadge tone="emerald">Pas Sesuai Kalender</StatusBadge>
            ) : diffYear < 0 ? (
              <StatusBadge tone="amber">Kurang {Math.abs(diffYear)} JP Terpetakan</StatusBadge>
            ) : (
              <StatusBadge tone="rose">Berlebih {diffYear} JP</StatusBadge>
            )}
          </div>
          <p className="text-[11px] text-[#4F6A8C] mt-1.5">
            Berdasarkan Kalender Akademik di Kelas &amp; Jadwal
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#4F6A8C]">Efektif Semester {promesSemester}</p>
          <p className="mt-1 text-2xl font-semibold font-mono tabular-nums text-[#0F2440]">
            {effectiveSemJP} <span className="text-xs font-normal text-[#4F6A8C]">JP</span>
          </p>
          <p className="text-[11px] text-[#4F6A8C] mt-0.5">Minggu libur/ujian otomatis terkunci</p>
        </Card>
      </div>

      {filteredObjectives.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title={`Belum ada data untuk ${labels.prota} / ${labels.promes}`}
          description={`Isi daftar ${labels.tujuan} di sub-tab pertama terlebih dahulu agar terhubung otomatis ke sini.`}
        />
      ) : subMode === 'prota' ? (
        <div className="space-y-4">
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-[#BFD2EA] bg-[#DCE7F5]/80 text-left text-xs font-medium text-[#4F6A8C]">
                  <th className="px-4 py-3 w-12">No</th>
                  <th className="px-4 py-3 w-24">Kode</th>
                  <th className="px-4 py-3 w-28">Semester</th>
                  <th className="px-4 py-3">{labels.tujuan} / Materi Pokok</th>
                  <th className="px-4 py-3 w-24 text-right">Alokasi JP</th>
                  <th className="px-4 py-3 w-36 text-right">Porsi Tahun</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#BFD2EA]/80">
                {(
                  [
                    { label: 'Semester Ganjil', items: ganjilObjectives, subtotal: ganjilJP, offset: 0 },
                    { label: 'Semester Genap', items: genapObjectives, subtotal: genapJP, offset: ganjilObjectives.length },
                  ] as const
                ).map((group) =>
                  group.items.length === 0 ? null : (
                    <React.Fragment key={group.label}>
                      {group.items.map((obj, idx) => {
                        const pct = effectiveYearJP > 0 ? Math.round((obj.alokasiJP / effectiveYearJP) * 100) : 0;
                        return (
                          <tr key={obj.id} className="hover:bg-[#DCE7F5]">
                            <td className="px-4 py-3.5 font-mono text-xs text-[#4F6A8C]">{group.offset + idx + 1}</td>
                            <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#1E40AF]">{obj.kode}</td>
                            <td className="px-4 py-3.5">
                              <StatusBadge tone={obj.semester === 'Ganjil' ? 'blue' : 'slate'}>{obj.semester}</StatusBadge>
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="text-[#0F2440]">{obj.tujuanText}</p>
                              <p className="text-xs text-[#4F6A8C] mt-0.5">{obj.elemen}</p>
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono tabular-nums font-semibold text-[#0F2440]">
                              {obj.alokasiJP} JP
                            </td>
                            <td className="px-4 py-3.5 text-right font-mono tabular-nums text-xs text-[#4F6A8C]">
                              {pct}%
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-[#DCE7F5]/60 text-xs font-semibold text-[#243D5C]">
                        <td colSpan={4} className="px-4 py-2.5 text-right">
                          Subtotal {group.label}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{group.subtotal} JP</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#4F6A8C]">
                          {effectiveYearJP > 0 ? Math.round((group.subtotal / effectiveYearJP) * 100) : 0}%
                        </td>
                      </tr>
                    </React.Fragment>
                  ),
                )}
                <tr className="bg-[#D3E1F4]/90 font-semibold text-[#0F2440]">
                  <td colSpan={4} className="px-4 py-3.5 text-right text-xs uppercase tracking-wide text-[#243D5C]">
                    Total Alokasi Tahunan / Efektif Kalender
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                    {totalPlanYearJP} / {effectiveYearJP} JP
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {diffYear === 0 ? (
                      <StatusBadge tone="emerald">Pas</StatusBadge>
                    ) : diffYear < 0 ? (
                      <StatusBadge tone="amber">{diffYear} JP</StatusBadge>
                    ) : (
                      <StatusBadge tone="rose">+{diffYear} JP</StatusBadge>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </Card>

          {/* Compact Rincian Minggu Efektif (RME) summary */}
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#334E6F]">
            <div>
              <strong className="text-[#0F2440]">Rincian Minggu Efektif Semester {promesSemester}:</strong>{' '}
              {rmeSem.totalCalWeeks} minggu kalender − {rmeSem.nonEff} minggu tidak efektif (Libur/Ujian) ={' '}
              <strong className="text-[#1E40AF]">{rmeSem.eff} minggu efektif</strong> × {jpPerMinggu} JP/minggu ={' '}
              <strong className="font-mono text-[#0F2440]">{effectiveSemJP} JP</strong>
            </div>
            {lockedEntries.length > 0 ? (
              <span className="text-[11px] text-[#4F6A8C]">
                {lockedEntries.length} slot minggu terkunci dari Kalender Akademik
              </span>
            ) : null}
          </Card>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4F6A8C] px-1">
            <span>
              Klik sel minggu efektif untuk mengisi/menambah JP (maks {jpPerMinggu} JP/minggu). Klik lagi untuk mengosongkan.
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-3.5 w-3.5 rounded bg-[#1D4ED8]" /> Terjadwal JP
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded bg-[#BFD2EA] border border-[#94B2D8]">
                  <Lock className="h-2.5 w-2.5 text-[#4F6A8C]" />
                </span>
                Libur / Ujian (Terkunci)
              </span>
            </div>
          </div>

          {promesObjectives.length === 0 ? (
            <Card className="p-8 text-center text-sm text-[#4F6A8C]">
              Belum ada {labels.tujuan} untuk Semester {promesSemester}. Ubah filter semester di atas atau tambah di sub-tab pertama.
            </Card>
          ) : (
            <>
            <Card className="overflow-hidden">
              <div className="overflow-auto max-h-[calc(100vh-300px)]">
              <table className="w-full min-w-[1120px] border-collapse text-xs tabular-nums">
                <thead className="sticky top-0 z-20 bg-[#DCE7F5]">
                  <tr className="bg-[#DCE7F5] text-[#334E6F] border-b border-[#BFD2EA]">
                    <th rowSpan={2} className="sticky left-0 z-30 bg-[#DCE7F5] border-r border-[#BFD2EA] px-3 py-2 text-left min-w-[220px]">
                      {labels.tujuan}
                    </th>
                    <th rowSpan={2} className="border-r border-[#BFD2EA] px-2 py-2 text-center w-20">
                      JP / Dist.
                    </th>
                    {months.map((m) => (
                      <th
                        key={m}
                        colSpan={5}
                        className="border-r border-[#BFD2EA] px-1 py-1.5 text-center font-semibold text-[#0F2440]"
                      >
                        {getShortMonthLabel(m)}
                      </th>
                    ))}
                  </tr>
                  <tr className="bg-[#DCE7F5] text-[10px] text-[#4F6A8C] border-b border-[#BFD2EA]">
                    {months.map((m) => {
                      const wc = getWeeksCountForMonth(m, academicYear);
                      return [1, 2, 3, 4, 5].map((w) => {
                        const outOfMonth = w > wc;
                        const lockInfo = lockedMap.get(`${m}-M${w}`);
                        return (
                          <th
                            key={`${m}-${w}`}
                            title={
                              outOfMonth
                                ? `${getShortMonthLabel(m)} hanya memiliki ${wc} minggu`
                                : lockInfo
                                  ? `Terkunci: ${lockInfo.reason}`
                                  : `${getShortMonthLabel(m)} Minggu ${w}`
                            }
                            className={cn(
                              'w-7 py-1 text-center font-mono border-r border-[#BFD2EA]/70',
                              outOfMonth
                                ? 'bg-[#D3E1F4] text-[#94B2D8]'
                                : lockInfo
                                  ? 'bg-[#BFD2EA]/80 text-[#4F6A8C]'
                                  : '',
                            )}
                          >
                            {outOfMonth ? '—' : lockInfo ? <Lock className="h-2.5 w-2.5 mx-auto" /> : w}
                          </th>
                        );
                      });
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#BFD2EA]/80">
                  {promesObjectives.map((tp, rowIdx) => {
                    const distributed = getDistributedForTp(tp.id);
                    const statusTone =
                      distributed === tp.alokasiJP
                        ? 'emerald'
                        : distributed < tp.alokasiJP
                          ? 'amber'
                          : 'rose';
                    const isEven = rowIdx % 2 === 1;
                    return (
                      <tr key={tp.id} className={cn('group hover:bg-[#D5E5FA]/70', isEven ? 'bg-[#E9F0FA]' : 'bg-[#F2F6FC]')}>
                        <td
                          className={cn(
                            'sticky left-0 z-10 border-r border-[#94B2D8] px-3 py-2.5 group-hover:bg-[#D5E5FA]',
                            isEven ? 'bg-[#E9F0FA]' : 'bg-[#F2F6FC]',
                          )}
                        >
                          <span className="font-mono font-semibold text-[#1E40AF]">{tp.kode}</span>
                          <p className="text-[11px] text-[#334E6F] line-clamp-1 mt-0.5">{tp.tujuanText}</p>
                        </td>
                        <td className="border-r border-[#94B2D8] px-2 py-2.5 text-center">
                          <StatusBadge tone={statusTone} className="px-2 py-0 text-[10px] font-mono tabular-nums">
                            {distributed}/{tp.alokasiJP}
                          </StatusBadge>
                        </td>
                        {months.map((m) => {
                          const wc = getWeeksCountForMonth(m, academicYear);
                          return [1, 2, 3, 4, 5].map((w) => {
                            const outOfMonth = w > wc;
                            const lockInfo = lockedMap.get(`${m}-M${w}`);
                            const jp = cellMap.get(`${tp.id}-${m}-${w}`) || 0;
                            if (outOfMonth) {
                              return (
                                <td
                                  key={`${m}-${w}`}
                                  title={`${getShortMonthLabel(m)} hanya memiliki ${wc} minggu`}
                                  className="border-r border-[#B2C8E4] bg-[#D8E4F2] text-center p-0"
                                >
                                  <div className="h-9 w-full flex items-center justify-center text-[#8CA6C8] cursor-not-allowed">
                                    —
                                  </div>
                                </td>
                              );
                            }
                            if (lockInfo) {
                              return (
                                <td
                                  key={`${m}-${w}`}
                                  title={`Terkunci (${lockInfo.jenis}): ${lockInfo.reason}`}
                                  className="border-r border-[#B2C8E4] bg-[#CBD8EA] text-center p-0"
                                >
                                  <div className="h-9 w-full flex items-center justify-center text-[#4F6A8C] cursor-not-allowed">
                                    <Lock className="h-3 w-3" />
                                  </div>
                                </td>
                              );
                            }
                            return (
                              <td key={`${m}-${w}`} className="border-r border-[#B2C8E4] p-0.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => cycleCellJP(tp, m, w)}
                                  title={`${tp.kode} · ${getShortMonthLabel(m)} M${w}: ${jp > 0 ? `${jp} JP` : 'Kosong'} (klik untuk ubah)`}
                                  className={cn(
                                    'h-8 w-full rounded font-mono text-[11px] font-bold transition-colors focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/40',
                                    jp > 0
                                      ? 'bg-[#1D4ED8] text-[#F0F6FF] shadow-2xs hover:bg-[#1E40AF]'
                                      : 'border border-dashed border-[#94B2D8] bg-[#E3ECF7] text-[#647E9E] hover:border-solid hover:border-[#1D4ED8] hover:bg-[#D5E5FA] hover:text-[#1E40AF]',
                                  )}
                                >
                                  {jp > 0 ? jp : '·'}
                                </button>
                              </td>
                            );
                          });
                        })}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-[#DCE7F5] border-t border-[#BFD2EA] text-[10px] font-semibold text-[#243D5C]">
                    <td className="sticky left-0 z-10 bg-[#DCE7F5] border-r border-[#BFD2EA] px-3 py-2 text-right">
                      Total JP / Minggu (maks {jpPerMinggu})
                    </td>
                    <td className="border-r border-[#BFD2EA] px-2 py-2 text-center font-mono tabular-nums">
                      {weeklyTotals.reduce((a, b) => a + b, 0)}/{promesObjectives.reduce((s, o) => s + o.alokasiJP, 0)}
                    </td>
                    {weeklyTotals.map((sum, idx) => {
                      const m = months[Math.floor(idx / 5)];
                      const w = (idx % 5) + 1;
                      const outOfMonth = w > getWeeksCountForMonth(m, academicYear);
                      const isLocked = lockedMap.has(`${m}-M${w}`);
                      const over = sum > jpPerMinggu;
                      return (
                        <td
                          key={`tot-${idx}`}
                          title={over ? `Melebihi alokasi ${jpPerMinggu} JP/minggu!` : undefined}
                          className={cn(
                            'border-r border-[#BFD2EA]/60 text-center py-2 font-mono',
                            outOfMonth && 'bg-[#E9F0FA] text-[#BFD2EA]',
                            !outOfMonth && isLocked && 'bg-[#D3E1F4]/90 text-[#94B2D8]',
                            !outOfMonth && !isLocked && over && 'bg-[#FADAD8] text-[#8B1E1E] font-bold',
                            !outOfMonth && !isLocked && !over && sum > 0 && 'text-[#1E40AF]',
                          )}
                        >
                          {outOfMonth || isLocked ? '' : sum > 0 ? sum : ''}
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
              </div>
            </Card>
            {lockedEntries.length > 0 ? (
              <Card className="p-3.5 text-xs text-[#334E6F]">
                <strong className="text-[#183153] mr-1.5">Keterangan Minggu Terkunci (Libur / Ujian):</strong>
                {lockedEntries.map(([key, info], i) => {
                  const [mStr, wPart] = key.split('-');
                  return (
                    <span key={key}>
                      {i > 0 ? ' · ' : ''}
                      <span className="font-mono font-semibold text-[#243D5C]">
                        {getShortMonthLabel(Number(mStr))} {wPart}
                      </span>{' '}
                      ({info.reason})
                    </span>
                  );
                })}
              </Card>
            ) : null}
          </>
          )}
        </div>
      )}
    </div>
  );
};
