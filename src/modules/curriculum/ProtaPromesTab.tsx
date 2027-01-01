import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
  Scale,
  Wand2,
} from 'lucide-react';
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
import { EmptyState, cn } from '../../components/ui/primitives';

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

  const exportDisabled = filteredObjectives.length === 0;

  return (
    <div className="space-y-5">
      {/* Control Strip */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)] xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-xl border border-[#E2EBF6] bg-[#F2F6FC] p-1">
            {(
              [
                { id: 'prota', label: `${labels.prota} (Tahunan)` },
                { id: 'promes', label: `${labels.promes} (Matriks Mingguan)` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubMode(item.id)}
                className={cn(
                  'rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all',
                  subMode === item.id
                    ? 'bg-[#2563EB] text-white shadow-[0_3px_8px_rgba(37,99,235,0.24)]'
                    : 'text-[#3B5980] hover:bg-white hover:text-[#0F2440]',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {subMode === 'promes' ? (
            <div className="inline-flex items-center gap-1 rounded-xl border border-[#D4E3FA] bg-[#EFF6FF] p-1">
              {(
                [
                  { id: 'Ganjil', label: 'Ganjil (Jul–Des)' },
                  { id: 'Genap', label: 'Genap (Jan–Jun)' },
                ] as const
              ).map((sem) => (
                <button
                  key={sem.id}
                  type="button"
                  onClick={() => setPromesSemester(sem.id)}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all',
                    promesSemester === sem.id
                      ? 'bg-white text-[#1D4ED8] shadow-xs'
                      : 'text-[#3B5980] hover:text-[#0F2440]',
                  )}
                >
                  {sem.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {subMode === 'promes' && promesObjectives.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                onAutoDistribute(promesObjectives, jpPerMinggu, promesSemester);
                notify(`JP Semester ${promesSemester} didistribusikan otomatis ke minggu efektif.`, 'success');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBD4F7] bg-[#EFF6FF] px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
            >
              <Wand2 className="h-3.5 w-3.5" />
              Distribusi Otomatis
            </button>
          ) : null}

          <button
            type="button"
            disabled={exportDisabled}
            onClick={() =>
              exportObjectivesDocx(filteredObjectives, activeClass, db.settings, {
                effectiveYearJP,
                lockedMap,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD8EA] bg-white px-3 py-2 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <FileText className="h-3.5 w-3.5" />
            Word
          </button>

          <button
            type="button"
            disabled={exportDisabled}
            onClick={() =>
              exportProtaPromesXlsx(filteredObjectives, activeClass, db.settings, {
                promesMappings,
                lockedGanjil,
                lockedGenap,
                effectiveYearJP,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#BBE5C9] bg-white px-3 py-2 text-xs font-semibold text-[#14532D] transition-colors hover:bg-[#ECFDF5] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#16A34A]" />
            Excel
          </button>

          <button
            type="button"
            disabled={exportDisabled}
            onClick={() =>
              exportObjectivesPdf(filteredObjectives, activeClass, db.settings, {
                promesMappings,
                promesSemester,
                lockedMap,
                effectiveYearJP,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5C2C0] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Printer className="h-3.5 w-3.5" />
            PDF
          </button>
        </div>
      </div>

      {/* 4 Pastel Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E3FA] bg-gradient-to-br from-[#F0F6FF] to-[#E2EEFF] p-4 shadow-[0_2px_8px_rgba(37,99,235,0.06)]">
          <div>
            <p className="text-xs font-semibold text-[#3B5980]">JP Efektif Setahun</p>
            <p className="mt-1 flex items-baseline gap-1 text-3xl font-extrabold leading-none tracking-tight tabular-nums text-[#0F2440]">
              {effectiveYearJP}
              <span className="text-xs font-semibold text-[#4F6A8C]">JP</span>
            </p>
            <p className="mt-1.5 text-[11px] font-medium tabular-nums text-[#4F6A8C]">
              {jpPerMinggu} JP/minggu × minggu efektif
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D6E7FF] text-[#2563EB]">
            <CalendarCheck2 className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#BFEBD2] bg-gradient-to-br from-[#F0FDF4] to-[#DCFCE7] p-4 shadow-[0_2px_8px_rgba(22,163,74,0.06)]">
          <div>
            <p className="text-xs font-semibold text-[#166534]">Total Alokasi {labels.tujuan}</p>
            <p className="mt-1 flex items-baseline gap-1 text-3xl font-extrabold leading-none tracking-tight tabular-nums text-[#0F2440]">
              {totalPlanYearJP}
              <span className="text-xs font-semibold text-[#166534]/80">JP</span>
            </p>
            <p className="mt-1.5 text-[11px] font-medium tabular-nums text-[#166534]/80">
              Ganjil {ganjilJP} JP · Genap {genapJP} JP
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#C9F5DB] text-[#16A34A]">
            <Clock3 className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F6D7A8] bg-gradient-to-br from-[#FFF9EE] to-[#FFEFD5] p-4 shadow-[0_2px_8px_rgba(217,119,6,0.06)]">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#9A5B0B]">Keseimbangan Waktu</p>
            <div className="mt-2">
              {diffYear === 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-1 text-xs font-bold text-[#166534]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Pas Kalender
                </span>
              ) : diffYear < 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#F2C97D] bg-[#FEF3C7] px-2.5 py-1 text-xs font-bold tabular-nums text-[#9A5B0B]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Kurang {Math.abs(diffYear)} JP
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEE2E2] px-2.5 py-1 text-xs font-bold tabular-nums text-[#B91C1C]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Berlebih {diffYear} JP
                </span>
              )}
            </div>
            <p className="mt-1.5 text-[11px] font-medium text-[#9A5B0B]/85">
              Acuan Kalender Akademik
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDE4B8] text-[#D97706]">
            <Scale className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DDD0FA] bg-gradient-to-br from-[#F7F3FF] to-[#EDE5FF] p-4 shadow-[0_2px_8px_rgba(124,58,237,0.06)]">
          <div>
            <p className="text-xs font-semibold text-[#5B21B6]">Efektif Semester {promesSemester}</p>
            <p className="mt-1 flex items-baseline gap-1 text-3xl font-extrabold leading-none tracking-tight tabular-nums text-[#0F2440]">
              {effectiveSemJP}
              <span className="text-xs font-semibold text-[#5B21B6]/80">JP</span>
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-[#5B21B6]/80">
              Minggu libur/ujian terkunci
            </p>
          </div>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E2D6FC] text-[#7C3AED]">
            <CalendarDays className="h-5 w-5" />
          </div>
        </div>
      </div>

      {filteredObjectives.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
          <EmptyState
            icon={<CalendarDays className="h-5 w-5 text-[#2563EB]" />}
            title={`Belum ada data untuk ${labels.prota} / ${labels.promes}`}
            description={`Isi daftar ${labels.tujuan} di sub-tab pertama terlebih dahulu agar terhubung otomatis ke sini.`}
          />
        </div>
      ) : subMode === 'prota' ? (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D7E6FA] bg-[#EDF4FF] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB] text-white">
                  <CalendarCheck2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F2440]">
                    Program Tahunan ({labels.prota})
                  </h3>
                  <p className="text-[11px] text-[#4F6A8C]">
                    Distribusi alokasi JP per {labels.tujuan} selama tahun ajaran {academicYear}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center rounded-full border border-[#BFDBFE] bg-white px-3 py-1 text-xs font-semibold tabular-nums text-[#1D4ED8]">
                {filteredObjectives.length} {labels.tujuan}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-sm">
                <thead>
                  <tr className="border-b border-[#E2EBF6] bg-[#F2F6FC] text-left text-xs font-semibold text-[#4F6A8C]">
                    <th className="px-4 py-3 w-12 text-center">No</th>
                    <th className="px-4 py-3 w-28">Kode</th>
                    <th className="px-4 py-3 w-28">Semester</th>
                    <th className="px-4 py-3">{labels.tujuan} / Materi Pokok</th>
                    <th className="px-4 py-3 w-28 text-right">Alokasi JP</th>
                    <th className="px-5 py-3 w-28 text-right">Porsi Tahun</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2F8]">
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
                            <tr key={obj.id} className="bg-white transition-colors hover:bg-[#F8FBFF]">
                              <td className="px-4 py-3.5 text-center text-xs font-semibold tabular-nums text-[#647E9E]">
                                {group.offset + idx + 1}
                              </td>
                              <td className="px-4 py-3.5">
                                <span className="inline-flex rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 text-xs font-bold tabular-nums text-[#1D4ED8]">
                                  {obj.kode}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <span
                                  className={cn(
                                    'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                                    obj.semester === 'Ganjil'
                                      ? 'border-[#BFDBFE] bg-[#DBEAFE] text-[#1D4ED8]'
                                      : 'border-[#DDD0FA] bg-[#EDE5FF] text-[#5B21B6]',
                                  )}
                                >
                                  {obj.semester}
                                </span>
                              </td>
                              <td className="px-4 py-3.5">
                                <p className="text-sm font-medium leading-snug text-[#0F2440]">{obj.tujuanText}</p>
                                <p className="mt-0.5 text-xs text-[#647E9E]">{obj.elemen}</p>
                              </td>
                              <td className="px-4 py-3.5 text-right font-bold tabular-nums text-[#0F2440]">
                                {obj.alokasiJP} JP
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <div className="inline-flex items-center gap-2">
                                  <div className="hidden sm:block h-1.5 w-12 overflow-hidden rounded-full bg-[#E6EEF8]">
                                    <div
                                      className="h-full rounded-full bg-[#2563EB]"
                                      style={{ width: `${Math.min(100, pct)}%` }}
                                    />
                                  </div>
                                  <span className="text-xs font-semibold tabular-nums text-[#4F6A8C] w-9 text-right">
                                    {pct}%
                                  </span>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="bg-[#F0F6FF] text-xs font-bold text-[#1E3A5F]">
                          <td colSpan={4} className="px-4 py-2.5 text-right">
                            Subtotal {group.label}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-[#1D4ED8]">
                            {group.subtotal} JP
                          </td>
                          <td className="px-5 py-2.5 text-right tabular-nums text-[#4F6A8C]">
                            {effectiveYearJP > 0 ? Math.round((group.subtotal / effectiveYearJP) * 100) : 0}%
                          </td>
                        </tr>
                      </React.Fragment>
                    ),
                  )}
                  <tr className="border-t-2 border-[#D4E3FA] bg-[#E5EFFF] font-bold text-[#0F2440]">
                    <td colSpan={4} className="px-4 py-3.5 text-right text-xs uppercase tracking-wider text-[#1E3A5F]">
                      Total Alokasi Tahunan / Efektif Kalender
                    </td>
                    <td className="px-4 py-3.5 text-right text-sm font-extrabold tabular-nums text-[#0F2440]">
                      {totalPlanYearJP} / {effectiveYearJP} JP
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {diffYear === 0 ? (
                        <span className="inline-flex rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-bold text-[#166534]">
                          Pas
                        </span>
                      ) : diffYear < 0 ? (
                        <span className="inline-flex rounded-full border border-[#F2C97D] bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#9A5B0B]">
                          {diffYear} JP
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-[#FECACA] bg-[#FEE2E2] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#B91C1C]">
                          +{diffYear} JP
                        </span>
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Mint RME Summary Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BFEBD2] bg-[#ECFDF5] px-5 py-3.5 text-xs text-[#14532D]">
            <div className="flex items-start sm:items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#C9F5DB] text-[#16A34A]">
                <CalendarCheck2 className="h-4 w-4" />
              </div>
              <p className="leading-relaxed">
                <strong className="text-[#0F2440]">Rincian Minggu Efektif Semester {promesSemester}:</strong>{' '}
                <span className="tabular-nums font-semibold">{rmeSem.totalCalWeeks}</span> minggu kalender −{' '}
                <span className="tabular-nums font-semibold">{rmeSem.nonEff}</span> minggu tidak efektif (Libur/Ujian) ={' '}
                <strong className="tabular-nums text-[#166534]">{rmeSem.eff} minggu efektif</strong> ×{' '}
                <span className="tabular-nums font-semibold">{jpPerMinggu}</span> JP/minggu ={' '}
                <strong className="tabular-nums text-[#0F2440]">{effectiveSemJP} JP</strong>
              </p>
            </div>
            {lockedEntries.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFEBD2] bg-white px-3 py-1 text-[11px] font-semibold tabular-nums text-[#166534]">
                <Lock className="h-3 w-3" />
                {lockedEntries.length} slot terkunci
              </span>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#D4E3FA] bg-[#F0F6FF] px-4 py-3 text-xs text-[#1E3A5F]">
            <span>
              Klik sel minggu efektif untuk mengisi/menambah JP (maks <strong className="tabular-nums">{jpPerMinggu}</strong> JP/minggu). Klik kembali untuk mengosongkan.
            </span>
            <div className="flex items-center gap-4 shrink-0">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="inline-block h-3.5 w-3.5 rounded-md bg-[#2563EB]" /> Terjadwal JP
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium text-[#4F6A8C]">
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-md border border-[#CBD5E1] bg-[#E2E8F0]">
                  <Lock className="h-2.5 w-2.5 text-[#64748B]" />
                </span>
                Libur / Ujian
              </span>
            </div>
          </div>

          {promesObjectives.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE6F3] bg-white p-8 text-center text-sm text-[#4F6A8C] shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
              Belum ada {labels.tujuan} untuk Semester {promesSemester}. Ubah filter semester di atas atau tambah di sub-tab pertama.
            </div>
          ) : (
            <>
              <div className="overflow-hidden rounded-2xl border border-[#DCE6F3] bg-white shadow-[0_2px_10px_rgba(15,41,74,0.04)]">
                <div className="overflow-auto max-h-[calc(100vh-300px)]">
                  <table className="w-full min-w-[1120px] border-collapse text-xs tabular-nums">
                    <thead className="sticky top-0 z-20 bg-[#F2F6FC]">
                      <tr className="border-b border-[#DCE6F3] bg-[#F2F6FC] text-[#334E6F]">
                        <th
                          rowSpan={2}
                          className="sticky left-0 z-30 min-w-[230px] border-r border-[#DCE6F3] bg-[#F2F6FC] px-4 py-2.5 text-left text-xs font-bold text-[#0F2440]"
                        >
                          {labels.tujuan}
                        </th>
                        <th
                          rowSpan={2}
                          className="w-24 border-r border-[#DCE6F3] px-2 py-2.5 text-center text-xs font-bold text-[#0F2440]"
                        >
                          JP / Dist.
                        </th>
                        {months.map((m) => (
                          <th
                            key={m}
                            colSpan={5}
                            className="border-r border-[#DCE6F3] px-1 py-2 text-center text-xs font-bold text-[#0F2440]"
                          >
                            {getShortMonthLabel(m)}
                          </th>
                        ))}
                      </tr>
                      <tr className="border-b border-[#DCE6F3] bg-[#F8FBFF] text-[10px] font-semibold text-[#647E9E]">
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
                                  'w-8 border-r border-[#E6EEF8] py-1.5 text-center tabular-nums',
                                  outOfMonth
                                    ? 'bg-[#F1F5F9] text-[#CBD5E1]'
                                    : lockInfo
                                      ? 'bg-[#E2E8F0] text-[#64748B]'
                                      : '',
                                )}
                              >
                                {outOfMonth ? '—' : lockInfo ? <Lock className="mx-auto h-2.5 w-2.5" /> : w}
                              </th>
                            );
                          });
                        })}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EDF2F8]">
                      {promesObjectives.map((tp, rowIdx) => {
                        const distributed = getDistributedForTp(tp.id);
                        const badgeCls =
                          distributed === tp.alokasiJP
                            ? 'border-[#BBF7D0] bg-[#DCFCE7] text-[#166534]'
                            : distributed < tp.alokasiJP
                              ? 'border-[#F2C97D] bg-[#FEF3C7] text-[#9A5B0B]'
                              : 'border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C]';
                        const isEven = rowIdx % 2 === 1;
                        return (
                          <tr
                            key={tp.id}
                            className={cn(
                              'group transition-colors hover:bg-[#F0F6FF]',
                              isEven ? 'bg-[#FAFBFD]' : 'bg-white',
                            )}
                          >
                            <td
                              className={cn(
                                'sticky left-0 z-10 border-r border-[#DCE6F3] px-4 py-2.5 transition-colors group-hover:bg-[#F0F6FF]',
                                isEven ? 'bg-[#FAFBFD]' : 'bg-white',
                              )}
                            >
                              <span className="inline-flex rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-1.5 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                                {tp.kode}
                              </span>
                              <p className="mt-1 line-clamp-1 text-[11px] font-medium text-[#334E6F]">
                                {tp.tujuanText}
                              </p>
                            </td>
                            <td className="border-r border-[#DCE6F3] px-2 py-2.5 text-center">
                              <span
                                className={cn(
                                  'inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums',
                                  badgeCls,
                                )}
                              >
                                {distributed}/{tp.alokasiJP}
                              </span>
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
                                      className="border-r border-[#EDF2F8] bg-[#F1F5F9] p-0 text-center"
                                    >
                                      <div className="flex h-10 w-full cursor-not-allowed items-center justify-center text-[#CBD5E1]">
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
                                      className="border-r border-[#EDF2F8] bg-[#E2E8F0] p-0 text-center"
                                    >
                                      <div className="flex h-10 w-full cursor-not-allowed items-center justify-center text-[#64748B]">
                                        <Lock className="h-3 w-3" />
                                      </div>
                                    </td>
                                  );
                                }
                                return (
                                  <td key={`${m}-${w}`} className="border-r border-[#EDF2F8] p-1 text-center">
                                    <button
                                      type="button"
                                      onClick={() => cycleCellJP(tp, m, w)}
                                      title={`${tp.kode} · ${getShortMonthLabel(m)} M${w}: ${jp > 0 ? `${jp} JP` : 'Kosong'} (klik untuk ubah)`}
                                      className={cn(
                                        'h-8 w-full rounded-lg text-[11px] font-bold tabular-nums transition-all focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30',
                                        jp > 0
                                          ? 'bg-[#2563EB] text-white shadow-[0_2px_6px_rgba(37,99,235,0.28)] hover:bg-[#1D4ED8]'
                                          : 'border border-dashed border-[#CBD8EA] bg-[#F8FBFF] text-[#94A3B8] hover:border-solid hover:border-[#2563EB] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]',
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
                      <tr className="border-t-2 border-[#D4E3FA] bg-[#EDF4FF] text-[11px] font-bold text-[#1E3A5F]">
                        <td className="sticky left-0 z-10 border-r border-[#DCE6F3] bg-[#EDF4FF] px-4 py-2.5 text-right">
                          Total JP / Minggu (maks {jpPerMinggu})
                        </td>
                        <td className="border-r border-[#DCE6F3] px-2 py-2.5 text-center font-extrabold tabular-nums text-[#0F2440]">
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
                                'border-r border-[#DCE6F3]/80 py-2.5 text-center font-bold tabular-nums',
                                outOfMonth && 'bg-[#F1F5F9] text-[#CBD5E1]',
                                !outOfMonth && isLocked && 'bg-[#E2E8F0] text-[#94A3B8]',
                                !outOfMonth && !isLocked && over && 'bg-[#FEE2E2] text-[#B91C1C]',
                                !outOfMonth && !isLocked && !over && sum > 0 && 'text-[#1D4ED8]',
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
              </div>

              {lockedEntries.length > 0 ? (
                <div className="rounded-2xl border border-[#DCE6F3] bg-white px-4 py-3 text-xs text-[#334E6F] shadow-[0_2px_8px_rgba(15,41,74,0.03)]">
                  <strong className="mr-1.5 text-[#0F2440]">Keterangan Minggu Terkunci (Libur / Ujian):</strong>
                  {lockedEntries.map(([key, info], i) => {
                    const [mStr, wPart] = key.split('-');
                    return (
                      <span key={key}>
                        {i > 0 ? ' · ' : ''}
                        <span className="font-bold tabular-nums text-[#1E3A5F]">
                          {getShortMonthLabel(Number(mStr))} {wPart}
                        </span>{' '}
                        ({info.reason})
                      </span>
                    );
                  })}
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
    </div>
  );
};
