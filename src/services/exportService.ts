import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import * as XLSX from 'xlsx';
import {
  AppDatabase,
  AppSettings,
  AttendanceRecord,
  CalendarEvent,
  ClassRoom,
  LearningObjective,
  LessonPlan,
  PromesMapping,
  QuestionItem,
  ScheduleSlot,
  Student,
  StudentGradeRow,
  TeachingJournal,
} from '../types/app';
import type { LockedWeekInfo } from '../hooks/useTeachingMaterialsData';
import {
  computeFinalScore,
  formatTanggalID,
  getMasteryStatus,
  getMerdekaWeights,
  getParallelObjectivesForClass,
  getPredicateIntervalLabel,
  getSemesterMonths,
  getShortMonthLabel,
  getWeeksCountForMonth,
} from '../utils/grades';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface PrintOptions {
  paperSize?: 'A4' | 'F4';
  orientation?: 'portrait' | 'landscape';
  includeKop?: boolean;
  includeSignature?: boolean;
  printDate?: string;
}

function getPageSizeCss(opts?: PrintOptions): string {
  const size = opts?.paperSize === 'F4' ? '215mm 330mm' : 'A4';
  const orient = opts?.orientation === 'landscape' ? ' landscape' : '';
  return `${size}${orient}`;
}

function buildKopAndSignatureHtml(
  settings: AppSettings,
  title: string,
  subtitle: string,
  bodyHtml: string,
  printOpts?: PrintOptions,
): string {
  const p = settings.profile;
  const includeKop = printOpts?.includeKop !== false;
  const includeSig = printOpts?.includeSignature !== false;
  const dateStr = printOpts?.printDate || new Date().toISOString().slice(0, 10);
  const logoHtml = p.logoDataUrl
    ? `<img src="${p.logoDataUrl}" alt="Logo sekolah" style="width:68px;height:68px;object-fit:contain;" />`
    : `<div style="width:56px;height:56px;border:1px solid #cbd5e1;display:flex;align-items:center;justify-content:center;font-size:10px;color:#64748b;">LOGO</div>`;
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: ${getPageSizeCss(printOpts)}; margin: 14mm; }
  body { font-family: "Times New Roman", "Liberation Serif", Georgia, serif; color: #18181b; font-size: 11.5px; line-height: 1.5; margin: 0; }
  .kop { display: flex; align-items: center; gap: 16px; border-bottom: 2.5px solid #18181b; padding-bottom: 10px; margin-bottom: 18px; }
  .kop-text { flex: 1; text-align: center; }
  .kop-school { font-size: 16px; font-weight: 700; margin: 0; text-transform: uppercase; letter-spacing: 0.4px; }
  .kop-meta { font-size: 10.5px; color: #3f3f46; margin: 2px 0 0; }
  h1 { font-size: 14px; font-weight: 700; text-align: center; margin: 0 0 4px; }
  .sub { font-size: 11px; color: #52525b; text-align: center; margin: 0 0 14px; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; font-variant-numeric: tabular-nums; }
  th, td { border: 1px solid #a1a1aa; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #f4f4f5; font-weight: 700; }
  .num { text-align: right; font-variant-numeric: tabular-nums; }
  .center { text-align: center; }
  .section-title { font-weight: 700; font-size: 12px; margin: 12px 0 4px; color: #18181b; }
  .page-break { page-break-before: always; break-before: page; }
  .ttd { display: flex; justify-content: space-between; margin-top: 32px; page-break-inside: avoid; }
  .ttd-box { width: 42%; font-size: 11px; }
  .ttd-space { height: 58px; }
  @media print { .no-print { display: none; } }
</style>
</head>
<body>
  ${
    includeKop
      ? `<div class="kop">
    ${logoHtml}
    <div class="kop-text">
      <p class="kop-school">${escapeHtml(p.namaSekolah || 'Sekolah')}</p>
      <p class="kop-meta">${escapeHtml(p.alamatSekolah || '')}${p.kota ? `, ${escapeHtml(p.kota)}` : ''}${p.npsn ? ` · NPSN ${escapeHtml(p.npsn)}` : ''}</p>
      <p class="kop-meta">Tahun Ajaran ${escapeHtml(p.tahunAjaran)} · Semester ${escapeHtml(p.semester)}</p>
    </div>
    <div style="width:56px"></div>
  </div>`
      : ''
  }
  ${title ? `<h1>${escapeHtml(title)}</h1>` : ''}
  ${subtitle ? `<p class="sub">${escapeHtml(subtitle)}</p>` : ''}
  ${bodyHtml}
  ${
    includeSig
      ? `<div class="ttd">
    <div class="ttd-box">
      <p>Mengetahui,<br/>Kepala Sekolah</p>
      <div class="ttd-space"></div>
      <p><strong>${escapeHtml(p.namaKepalaSekolah || '___________________________')}</strong>${p.pangkatKepalaSekolah ? `<br/>${escapeHtml(p.pangkatKepalaSekolah)}` : ''}<br/>NIP. ${escapeHtml(p.nipKepalaSekolah || '-')}</p>
    </div>
    <div class="ttd-box">
      <p>${escapeHtml(p.kota || '…………')}, ${formatTanggalID(dateStr)}<br/>Guru Mata Pelajaran</p>
      <div class="ttd-space"></div>
      <p><strong>${escapeHtml(p.namaGuru || '___________________________')}</strong>${p.pangkatGuru ? `<br/>${escapeHtml(p.pangkatGuru)}` : ''}<br/>NIP/NUPTK. ${escapeHtml(p.nipGuru || '-')}</p>
    </div>
  </div>`
      : ''
  }
</body>
</html>`;
}

function downloadPrintableHtmlAsPdf(html: string, filename: string): void {
  // Uses a hidden iframe print dialog to avoid blocked window.open popups inside sandboxed iframes
  const existing = document.getElementById('ruangajar-print-frame');
  if (existing) existing.remove();
  const iframe = document.createElement('iframe');
  iframe.id = 'ruangajar-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('title', filename);
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
  }, 250);
}

function docHeaderParagraphs(
  settings: AppSettings,
  title: string,
  subtitle: string,
  printOpts?: PrintOptions,
): Paragraph[] {
  const p = settings.profile;
  const includeKop = printOpts?.includeKop !== false;
  const header: Paragraph[] = includeKop
    ? [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [new TextRun({ text: (p.namaSekolah || 'SEKOLAH').toUpperCase(), bold: true, size: 28 })],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          border: { bottom: { color: '18181B', style: BorderStyle.SINGLE, size: 12, space: 6 } },
          spacing: { after: 240 },
          children: [
            new TextRun({
              text: `${p.alamatSekolah || ''}${p.kota ? `, ${p.kota}` : ''} · TA ${p.tahunAjaran} Semester ${p.semester}`,
              size: 18,
              color: '52525B',
            }),
          ],
        }),
      ]
    : [];
  return [
    ...header,
    new Paragraph({
      alignment: AlignmentType.CENTER,
      heading: HeadingLevel.HEADING_2,
      children: [new TextRun({ text: title, bold: true, size: 24, color: '18181B' })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      children: [new TextRun({ text: subtitle, size: 20, color: '52525B' })],
    }),
  ];
}

function docSignatureTable(settings: AppSettings, printOpts?: PrintOptions): Table | Paragraph {
  if (printOpts?.includeSignature === false) return new Paragraph({ children: [] });
  const p = settings.profile;
  const dateStr = printOpts?.printDate || new Date().toISOString().slice(0, 10);
  const noBorder = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const borders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders,
            children: [
              new Paragraph({ spacing: { before: 400 }, children: [new TextRun({ text: 'Mengetahui,', size: 20 })] }),
              new Paragraph({ children: [new TextRun({ text: 'Kepala Sekolah', size: 20 })] }),
              new Paragraph({ spacing: { before: 700 }, children: [new TextRun({ text: p.namaKepalaSekolah || '________________________', bold: true, size: 20 })] }),
              ...(p.pangkatKepalaSekolah
                ? [new Paragraph({ children: [new TextRun({ text: p.pangkatKepalaSekolah, size: 18 })] })]
                : []),
              new Paragraph({ children: [new TextRun({ text: `NIP. ${p.nipKepalaSekolah || '-'}`, size: 18 })] }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders,
            children: [
              new Paragraph({
                spacing: { before: 400 },
                children: [new TextRun({ text: `${p.kota || '…………'}, ${formatTanggalID(dateStr)}`, size: 20 })],
              }),
              new Paragraph({ children: [new TextRun({ text: 'Guru Mata Pelajaran', size: 20 })] }),
              new Paragraph({ spacing: { before: 700 }, children: [new TextRun({ text: p.namaGuru || '________________________', bold: true, size: 20 })] }),
              ...(p.pangkatGuru
                ? [new Paragraph({ children: [new TextRun({ text: p.pangkatGuru, size: 18 })] })]
                : []),
              new Paragraph({ children: [new TextRun({ text: `NIP/NUPTK. ${p.nipGuru || '-'}`, size: 18 })] }),
            ],
          }),
        ],
      }),
    ],
  });
}

function cell(text: string, bold = false): TableCell {
  return new TableCell({
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    children: [new Paragraph({ children: [new TextRun({ text, bold, size: 19 })] })],
  });
}

export async function exportLessonPlanDocx(
  plan: LessonPlan,
  cls: ClassRoom | undefined,
  obj: LearningObjective | undefined,
  settings: AppSettings,
  includeCover = false,
  printOpts?: PrintOptions,
): Promise<void> {
  const coverChildren: Paragraph[] = includeCover
    ? [
        new Paragraph({ spacing: { before: 1400 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: settings.labels.modulAjar.toUpperCase(), bold: true, size: 42, color: '0F766E' })] }),
        new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: (plan.type === 'kokurikuler' ? 'KOKURIKULER / PROJEK PENGUATAN' : 'PEMBELAJARAN INTRAKURIKULER'), size: 22, color: '52525B' })] }),
        new Paragraph({ spacing: { before: 600, after: 400 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: plan.judul, bold: true, size: 32, color: '18181B' })] }),
        new Paragraph({ spacing: { before: 400 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: `${cls?.mapel || '-'} · Kelas ${cls?.nama || '-'} (${cls?.tingkat || '-'})`, size: 24 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Model: ${plan.learningModel || '-'} · Pertemuan ${plan.pertemuanKe} · ${plan.durasiJP} JP`, size: 20, color: '52525B' })] }),
        new Paragraph({ spacing: { before: 1600 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: settings.profile.namaGuru || '-', bold: true, size: 22 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `NIP/NUPTK. ${settings.profile.nipGuru || '-'}`, size: 19, color: '71717A' })] }),
        new Paragraph({ spacing: { before: 300 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: settings.profile.namaSekolah || '-', bold: true, size: 22 })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, pageBreakBefore: false, spacing: { after: 200 }, children: [new TextRun({ text: `Tahun Ajaran ${settings.profile.tahunAjaran} · Semester ${settings.profile.semester}`, size: 20, color: '71717A' })] }),
        new Paragraph({ pageBreakBefore: true, children: [] }),
      ]
    : [];

  const identityRows: Array<[string, string]> = [
    ['Kategori / Status', `${plan.type === 'kokurikuler' ? 'Kokurikuler / Projek' : 'Intrakurikuler'} · ${plan.status || 'Draf'}`],
    ['Kelas / Mapel', `Kelas ${cls?.nama || '-'} (${cls?.tingkat || '-'}) / ${cls?.mapel || '-'}`],
    ['Model Pembelajaran', plan.learningModel || '-'],
    ['Pertemuan / Durasi', `Pertemuan ${plan.pertemuanKe} · ${plan.durasiJP} JP`],
    [`Rujukan ${settings.labels.tujuan}`, obj ? `${obj.kode} — ${obj.tujuanText}` : '-'],
    ['Sarana & Prasarana', plan.saranaPrasarana || '-'],
    ['8 Dimensi Profil Lulusan (Kokurikuler)', plan.profilDimensi || '-'],
  ];

  const scenarioRows: Array<[string, string]> = [
    ['Tujuan Pembelajaran', plan.tujuan],
    ['Pemahaman Bermakna', plan.pemahamanBermakna || '-'],
    ['Pertanyaan Pemantik', plan.pemantik],
    ['Kegiatan Pendahuluan', plan.pendahuluan],
    ['Kegiatan Inti', plan.kegiatanInti],
    ['Kegiatan Penutup', plan.penutup],
    ['Diferensiasi Konten', plan.diferensiasi?.konten || '-'],
    ['Diferensiasi Proses', plan.diferensiasi?.proses || '-'],
    ['Diferensiasi Produk', plan.diferensiasi?.produk || '-'],
    ['Pengayaan', plan.diferensiasi?.pengayaan || '-'],
    ['Remedial', plan.diferensiasi?.remedial || '-'],
    ['Refleksi Guru', plan.refleksi || '-'],
  ];

  const extras: Array<Paragraph | Table> = [];
  if (plan.lkpd && (plan.lkpd.judul || plan.lkpd.langkah)) {
    extras.push(
      new Paragraph({ spacing: { before: 280, after: 100 }, children: [new TextRun({ text: 'LAMPIRAN: LEMBAR KERJA PESERTA DIDIK (LKPD)', bold: true, size: 22 })] }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ children: [cell('Judul LKPD', true), cell(plan.lkpd.judul || '-')] }),
          new TableRow({ children: [cell('Petunjuk Kerja', true), cell(plan.lkpd.petunjuk || '-')] }),
          new TableRow({ children: [cell('Langkah Tugas / Soal', true), cell(plan.lkpd.langkah || '-')] }),
        ],
      }),
    );
  }
  if (plan.rubrikItems && plan.rubrikItems.length > 0) {
    extras.push(
      new Paragraph({ spacing: { before: 280, after: 100 }, children: [new TextRun({ text: 'RUBRIK ASESMEN & OBSERVASI', bold: true, size: 22 })] }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ children: [cell('Tahap', true), cell('Aspek Penilaian', true), cell('Kriteria', true)] }),
          ...plan.rubrikItems.map((r) => new TableRow({ children: [cell(r.tahap), cell(r.aspek), cell(r.kriteria)] })),
        ],
      }),
    );
  }
  if (plan.glosarium && plan.glosarium.length > 0) {
    extras.push(
      new Paragraph({ spacing: { before: 240, after: 80 }, children: [new TextRun({ text: 'GLOSARIUM & DAFTAR PUSTAKA', bold: true, size: 22 })] }),
      ...plan.glosarium.map((g) => new Paragraph({ children: [new TextRun({ text: `${g.istilah}: `, bold: true, size: 19 }), new TextRun({ text: g.definisi, size: 19 })] })),
    );
  }
  if (plan.daftarPustaka) {
    extras.push(new Paragraph({ spacing: { before: 100 }, children: [new TextRun({ text: `Daftar Pustaka: ${plan.daftarPustaka}`, italics: true, size: 19 })] }));
  }

  const doc = new Document({
    sections: [
      {
        children: [
          ...coverChildren,
          ...docHeaderParagraphs(settings, `${settings.labels.modulAjar.toUpperCase()} — ${plan.judul}`, `${cls?.mapel || '-'} · Kelas ${cls?.nama || '-'}`, printOpts),
          new Paragraph({ spacing: { after: 80 }, children: [new TextRun({ text: 'I. INFORMASI UMUM', bold: true, size: 21 })] }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: identityRows.map(([k, v]) => new TableRow({ children: [cell(k, true), cell(v || '-')] })),
          }),
          new Paragraph({ spacing: { before: 240, after: 80 }, children: [new TextRun({ text: 'II. KOMPONEN INTI & SKENARIO PEMBELAJARAN', bold: true, size: 21 })] }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: scenarioRows.map(([k, v]) => new TableRow({ children: [cell(k, true), cell(v || '-')] })),
          }),
          ...extras,
          docSignatureTable(settings, printOpts),
        ],
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${settings.labels.modulAjar.replace(/\s+/g, '-')}-${cls?.nama || 'kelas'}-${plan.pertemuanKe}.docx`);
}

export function exportLessonPlanPdf(
  plan: LessonPlan,
  cls: ClassRoom | undefined,
  obj: LearningObjective | undefined,
  settings: AppSettings,
  includeCover = false,
  printOpts?: PrintOptions,
): void {
  const coverHtml = includeCover
    ? `<div style="page-break-after:always; text-align:center; padding:80px 24px; border:1px solid #cbd5e1;">
        <p style="font-size:18px;font-weight:700;color:#0F766E;letter-spacing:1.2px;margin:0;">${escapeHtml(settings.labels.modulAjar.toUpperCase())}</p>
        <p style="font-size:11px;color:#52525b;margin-top:6px;">${plan.type === 'kokurikuler' ? 'KOKURIKULER / PROJEK PENGUATAN' : 'PEMBELAJARAN INTRAKURIKULER'}</p>
        <h2 style="font-size:24px;margin:48px 0 18px;color:#18181b;">${escapeHtml(plan.judul)}</h2>
        <p style="font-size:14px;color:#3f3f46;">${escapeHtml(cls?.mapel || '-')} · Kelas ${escapeHtml(cls?.nama || '-')} (${escapeHtml(cls?.tingkat || '-')})</p>
        <p style="font-size:12px;color:#71717a;">Model: ${escapeHtml(plan.learningModel || '-')} · Pertemuan ${escapeHtml(plan.pertemuanKe)} · ${plan.durasiJP} JP</p>
        <div style="margin-top:110px;">
          <p style="font-weight:700;font-size:13px;margin:0;">${escapeHtml(settings.profile.namaGuru || '-')}</p>
          <p style="font-size:11px;color:#71717a;margin:4px 0 24px;">NIP/NUPTK. ${escapeHtml(settings.profile.nipGuru || '-')}</p>
          <p style="font-weight:700;font-size:14px;margin:0;">${escapeHtml(settings.profile.namaSekolah || '-')}</p>
          <p style="font-size:11px;color:#71717a;margin-top:4px;">Tahun Ajaran ${escapeHtml(settings.profile.tahunAjaran)} · Semester ${escapeHtml(settings.profile.semester)}</p>
        </div>
      </div>`
    : '';

  const mkRows = (pairs: Array<[string, string]>) =>
    pairs
      .map(([k, v]) => `<tr><th style="width:28%">${escapeHtml(k)}</th><td>${escapeHtml(v || '-').replace(/\n/g, '<br/>')}</td></tr>`)
      .join('');

  const identityTable = `<p class="section-title">I. Informasi Umum</p><table>${mkRows([
    ['Kategori / Status', `${plan.type === 'kokurikuler' ? 'Kokurikuler / Projek' : 'Intrakurikuler'} · ${plan.status || 'Draf'}`],
    ['Kelas / Mapel', `Kelas ${cls?.nama || '-'} / ${cls?.mapel || '-'}`],
    ['Model Pembelajaran', plan.learningModel || '-'],
    ['Pertemuan / Durasi', `Pertemuan ${plan.pertemuanKe} (${plan.durasiJP} JP)`],
    [settings.labels.tujuan, obj ? `${obj.kode} — ${obj.tujuanText}` : '-'],
    ['Sarana & Prasarana', plan.saranaPrasarana || '-'],
    ['8 Dimensi Profil Lulusan (Kokurikuler)', plan.profilDimensi || '-'],
  ])}</table>`;

  const scenarioTable = `<p class="section-title">II. Komponen Inti &amp; Skenario Pembelajaran</p><table>${mkRows([
    ['Tujuan Pembelajaran', plan.tujuan],
    ['Pemahaman Bermakna', plan.pemahamanBermakna || '-'],
    ['Pertanyaan Pemantik', plan.pemantik],
    ['Pendahuluan', plan.pendahuluan],
    ['Kegiatan Inti', plan.kegiatanInti],
    ['Penutup', plan.penutup],
    ['Diferensiasi (Konten / Proses / Produk)', `Konten: ${plan.diferensiasi?.konten || '-'}\nProses: ${plan.diferensiasi?.proses || '-'}\nProduk: ${plan.diferensiasi?.produk || '-'}`],
    ['Pengayaan & Remedial', `Pengayaan: ${plan.diferensiasi?.pengayaan || '-'}\nRemedial: ${plan.diferensiasi?.remedial || '-'}`],
    ['Refleksi Guru', plan.refleksi || '-'],
  ])}</table>`;

  const lkpdHtml =
    plan.lkpd && (plan.lkpd.judul || plan.lkpd.langkah)
      ? `<p class="section-title">III. Lampiran — LKPD</p><table>${mkRows([
          ['Judul', plan.lkpd.judul],
          ['Petunjuk Kerja', plan.lkpd.petunjuk],
          ['Langkah Tugas / Soal', plan.lkpd.langkah],
        ])}</table>`
      : '';

  const rubricHtml =
    plan.rubrikItems && plan.rubrikItems.length > 0
      ? `<p class="section-title">Rubrik Asesmen &amp; Ceklis Observasi</p><table><thead><tr><th>Tahap</th><th>Aspek</th><th>Kriteria</th></tr></thead><tbody>${plan.rubrikItems
          .map((r) => `<tr><td>${escapeHtml(r.tahap)}</td><td>${escapeHtml(r.aspek)}</td><td>${escapeHtml(r.kriteria)}</td></tr>`)
          .join('')}</tbody></table>`
      : '';

  const glossaryHtml =
    (plan.glosarium && plan.glosarium.length > 0) || plan.daftarPustaka
      ? `<p class="section-title">Glosarium &amp; Daftar Pustaka</p>${
          plan.glosarium?.map((g) => `<p style="margin:2px 0;"><strong>${escapeHtml(g.istilah)}:</strong> ${escapeHtml(g.definisi)}</p>`).join('') || ''
        }${plan.daftarPustaka ? `<p style="margin-top:8px;font-style:italic;">${escapeHtml(plan.daftarPustaka)}</p>` : ''}`
      : '';

  const html = buildKopAndSignatureHtml(
    settings,
    `${settings.labels.modulAjar}: ${plan.judul}`,
    `Mata Pelajaran ${cls?.mapel || '-'} · Kelas ${cls?.nama || '-'}`,
    coverHtml + identityTable + scenarioTable + lkpdHtml + rubricHtml + glossaryHtml,
    printOpts,
  );
  downloadPrintableHtmlAsPdf(html, plan.judul);
}

function buildPromesMatrixSheet(
  objectives: LearningObjective[],
  sem: 'Ganjil' | 'Genap',
  promesMappings: PromesMapping[],
  lockedMap: Map<string, LockedWeekInfo> | undefined,
  settings: AppSettings,
): XLSX.WorkSheet {
  const months = getSemesterMonths(sem);
  const semObjs = objectives.filter((o) => o.semester === sem);
  const cellMap = new Map<string, number>();
  promesMappings.forEach((m) => {
    if (m.semester === sem) {
      cellMap.set(`${m.tpId}-${m.month}-${m.weekNumber}`, m.jpCount);
    }
  });

  const header1 = ['No', 'Kode', settings.labels.tujuan, 'JP', 'Dist.'];
  const header2 = ['', '', '', '', ''];
  months.forEach((m) => {
    const mName = getShortMonthLabel(m);
    header1.push(mName, '', '', '', '');
    for (let w = 1; w <= 5; w++) header2.push(`M${w}`);
  });

  const aoa: Array<Array<string | number>> = [
    [`PROGRAM SEMESTER (PROMES) ${sem.toUpperCase()} — ${settings.profile.namaSekolah || 'SEKOLAH'}`],
    [`Tahun Ajaran: ${settings.profile.tahunAjaran} · Semester: ${sem}`],
    [],
    header1,
    header2,
  ];

  const weeklyTotals = months.flatMap(() => [0, 0, 0, 0, 0]);

  semObjs.forEach((o, idx) => {
    let dist = 0;
    const row: Array<string | number> = [idx + 1, o.kode, o.tujuanText, o.alokasiJP, 0];
    let colIdx = 0;
    months.forEach((m) => {
      const wc = getWeeksCountForMonth(m, settings.profile.tahunAjaran);
      for (let w = 1; w <= 5; w++) {
        if (w > wc) {
          row.push('—');
        } else {
          const lock = lockedMap?.get(`${m}-M${w}`);
          if (lock) {
            row.push(lock.jenis === 'Libur' ? 'L' : 'U');
          } else {
            const jp = cellMap.get(`${o.id}-${m}-${w}`) || 0;
            dist += jp;
            weeklyTotals[colIdx] += jp;
            row.push(jp > 0 ? jp : '');
          }
        }
        colIdx += 1;
      }
    });
    row[4] = dist;
    aoa.push(row);
  });

  const totalRow: Array<string | number> = [
    '',
    '',
    'TOTAL JP PER MINGGU',
    semObjs.reduce((s, o) => s + o.alokasiJP, 0),
    weeklyTotals.reduce((a, b) => a + b, 0),
    ...weeklyTotals.map((v) => (v > 0 ? v : '')),
  ];
  aoa.push(totalRow);

  // Legend of non-effective weeks
  if (lockedMap && lockedMap.size > 0) {
    aoa.push([]);
    aoa.push(['Keterangan Minggu Tidak Efektif (L = Libur, U = Ujian):']);
    lockedMap.forEach((info, key) => {
      const [mStr, wPart] = key.split('-');
      aoa.push([`${getShortMonthLabel(Number(mStr))} ${wPart}`, info.jenis || '-', info.reason]);
    });
  }

  return XLSX.utils.aoa_to_sheet(aoa);
}

export function exportProtaPromesXlsx(
  objectives: LearningObjective[],
  cls: ClassRoom | undefined,
  settings: AppSettings,
  options?: {
    promesMappings?: PromesMapping[];
    lockedGanjil?: Map<string, LockedWeekInfo>;
    lockedGenap?: Map<string, LockedWeekInfo>;
    effectiveYearJP?: number;
  },
): void {
  const wb = XLSX.utils.book_new();
  const ganjil = objectives.filter((o) => o.semester === 'Ganjil');
  const genap = objectives.filter((o) => o.semester === 'Genap');
  const sumGanjil = ganjil.reduce((s, o) => s + o.alokasiJP, 0);
  const sumGenap = genap.reduce((s, o) => s + o.alokasiJP, 0);
  const totalYear = sumGanjil + sumGenap;

  const protaAoa: Array<Array<string | number>> = [
    [`PROGRAM TAHUNAN (PROTA) — ${(settings.profile.namaSekolah || 'SEKOLAH').toUpperCase()}`],
    [`Mata Pelajaran: ${cls?.mapel || '-'} · Kelas: ${cls?.nama || 'Semua'} · TA ${settings.profile.tahunAjaran}`],
    [],
    ['No', 'Semester', 'Kode', 'Elemen', settings.labels.capaian, settings.labels.tujuan, 'Alokasi JP', settings.labels.ketuntasan, 'Teknik Asesmen'],
  ];

  let no = 1;
  const pushGroup = (list: LearningObjective[], label: string, subtotal: number) => {
    list.forEach((o) => {
      protaAoa.push([
        no++,
        o.semester,
        o.kode,
        o.elemen,
        o.capaianText,
        o.tujuanText,
        o.alokasiJP,
        o.kktp ?? settings.kktp,
        o.asesmen || '-',
      ]);
    });
    if (list.length > 0) {
      protaAoa.push(['', '', '', '', '', `Subtotal ${label}`, subtotal, '', '']);
    }
  };
  pushGroup(ganjil, 'Semester Ganjil', sumGanjil);
  pushGroup(genap, 'Semester Genap', sumGenap);
  protaAoa.push(['', '', '', '', '', 'TOTAL ALOKASI TAHUNAN', totalYear, '', '']);
  if (typeof options?.effectiveYearJP === 'number') {
    protaAoa.push(['', '', '', '', '', 'TOTAL JP EFEKTIF KALENDER', options.effectiveYearJP, '', '']);
  }

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(protaAoa), 'Prota');
  XLSX.utils.book_append_sheet(
    wb,
    buildPromesMatrixSheet(objectives, 'Ganjil', options?.promesMappings || [], options?.lockedGanjil, settings),
    'Promes_Ganjil',
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildPromesMatrixSheet(objectives, 'Genap', options?.promesMappings || [], options?.lockedGenap, settings),
    'Promes_Genap',
  );
  XLSX.writeFile(wb, `Prota-Promes-${cls?.nama || 'semua'}-${settings.profile.tahunAjaran.replace(/\//g, '-')}.xlsx`);
}

export async function exportObjectivesDocx(
  objectives: LearningObjective[],
  cls: ClassRoom | undefined,
  settings: AppSettings,
  options?: { effectiveYearJP?: number; lockedMap?: Map<string, LockedWeekInfo>; printOpts?: PrintOptions },
): Promise<void> {
  const ganjil = objectives.filter((o) => o.semester === 'Ganjil');
  const genap = objectives.filter((o) => o.semester === 'Genap');
  const sumGanjil = ganjil.reduce((s, o) => s + o.alokasiJP, 0);
  const sumGenap = genap.reduce((s, o) => s + o.alokasiJP, 0);

  const header = new TableRow({
    children: [
      cell('Sem.', true),
      cell('Kode', true),
      cell('Elemen', true),
      cell(`${settings.labels.tujuan}`, true),
      cell('JP', true),
      cell(settings.labels.ketuntasan, true),
      cell('Asesmen', true),
    ],
  });
  const mkRow = (o: LearningObjective) =>
    new TableRow({
      children: [
        cell(o.semester),
        cell(o.kode),
        cell(o.elemen),
        cell(o.tujuanText),
        cell(String(o.alokasiJP)),
        cell(String(o.kktp ?? settings.kktp)),
        cell(o.asesmen || '-'),
      ],
    });
  const rows: TableRow[] = [
    ...ganjil.map(mkRow),
    ...(ganjil.length > 0
      ? [new TableRow({ children: [cell('', true), cell('', true), cell('', true), cell('Subtotal Semester Ganjil', true), cell(`${sumGanjil} JP`, true), cell(''), cell('')] })]
      : []),
    ...genap.map(mkRow),
    ...(genap.length > 0
      ? [new TableRow({ children: [cell('', true), cell('', true), cell('', true), cell('Subtotal Semester Genap', true), cell(`${sumGenap} JP`, true), cell(''), cell('')] })]
      : []),
    new TableRow({
      children: [
        cell('', true),
        cell('', true),
        cell('', true),
        cell('TOTAL ALOKASI TAHUNAN', true),
        cell(`${sumGanjil + sumGenap} JP`, true),
        cell(''),
        cell(typeof options?.effectiveYearJP === 'number' ? `Efektif: ${options.effectiveYearJP} JP` : ''),
      ],
    }),
  ];

  const legendParas: Paragraph[] = [];
  if (options?.lockedMap && options.lockedMap.size > 0) {
    legendParas.push(
      new Paragraph({ spacing: { before: 240, after: 60 }, children: [new TextRun({ text: 'RINCIAN MINGGU TIDAK EFEKTIF (LIBUR / UJIAN)', bold: true, size: 19 })] }),
    );
    options.lockedMap.forEach((info, key) => {
      const [mStr, wPart] = key.split('-');
      legendParas.push(
        new Paragraph({
          children: [new TextRun({ text: `• ${getShortMonthLabel(Number(mStr))} ${wPart} (${info.jenis}): ${info.reason}`, size: 18 })],
        }),
      );
    });
  }

  const doc = new Document({
    sections: [
      {
        children: [
          ...docHeaderParagraphs(
            settings,
            `${settings.labels.prota.toUpperCase()} & ${settings.labels.promes.toUpperCase()} (${settings.labels.alur})`,
            `Kelas ${cls?.nama || 'Semua'} · ${cls?.mapel || '-'} · TA ${settings.profile.tahunAjaran}`,
            options?.printOpts,
          ),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [header, ...rows] }),
          ...legendParas,
          docSignatureTable(settings, options?.printOpts),
        ],
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Prota-Promes-${cls?.nama || 'semua'}.docx`);
}

export function exportObjectivesPdf(
  objectives: LearningObjective[],
  cls: ClassRoom | undefined,
  settings: AppSettings,
  options?: {
    promesMappings?: PromesMapping[];
    promesSemester?: 'Ganjil' | 'Genap';
    lockedMap?: Map<string, LockedWeekInfo>;
    effectiveYearJP?: number;
    printOpts?: PrintOptions;
  },
): void {
  const ganjil = objectives.filter((o) => o.semester === 'Ganjil');
  const genap = objectives.filter((o) => o.semester === 'Genap');
  const sumGanjil = ganjil.reduce((s, o) => s + o.alokasiJP, 0);
  const sumGenap = genap.reduce((s, o) => s + o.alokasiJP, 0);

  const renderRows = (list: LearningObjective[], label: string, sub: number) =>
    list.length === 0
      ? ''
      : list
          .map(
            (o) =>
              `<tr><td>${escapeHtml(o.semester)}</td><td>${escapeHtml(o.kode)}</td><td>${escapeHtml(o.elemen)}</td><td>${escapeHtml(o.tujuanText)}</td><td class="num">${
                o.alokasiJP
              }</td><td class="num">${o.kktp ?? settings.kktp}</td><td>${escapeHtml(o.asesmen || '-')}</td></tr>`,
          )
          .join('') +
        `<tr style="background:#f8fafc;font-weight:600;"><td colspan="4" style="text-align:right;">Subtotal ${escapeHtml(label)}</td><td class="num">${sub} JP</td><td colspan="2"></td></tr>`;

  const protaHtml = `<p class="section-title">I. Program Tahunan (${escapeHtml(settings.labels.prota)})</p>
  <table>
    <thead><tr><th>Sem.</th><th>Kode</th><th>Elemen</th><th>${escapeHtml(settings.labels.tujuan)}</th><th class="num">JP</th><th class="num">${escapeHtml(settings.labels.ketuntasan)}</th><th>Asesmen</th></tr></thead>
    <tbody>
      ${renderRows(ganjil, 'Semester Ganjil', sumGanjil)}
      ${renderRows(genap, 'Semester Genap', sumGenap)}
      <tr style="background:#f1f5f9;font-weight:700;"><td colspan="4" style="text-align:right;">TOTAL ALOKASI TAHUNAN</td><td class="num">${sumGanjil + sumGenap} JP</td><td colspan="2">${
        typeof options?.effectiveYearJP === 'number' ? `JP Efektif: ${options.effectiveYearJP} JP` : ''
      }</td></tr>
    </tbody>
  </table>`;

  const sem = options?.promesSemester || settings.profile.semester;
  const months = getSemesterMonths(sem);
  const semObjs = objectives.filter((o) => o.semester === sem);
  const cellMap = new Map<string, number>();
  (options?.promesMappings || []).forEach((m) => {
    if (m.semester === sem) cellMap.set(`${m.tpId}-${m.month}-${m.weekNumber}`, m.jpCount);
  });
  const lockedMap = options?.lockedMap;
  const weekSums = months.flatMap(() => [0, 0, 0, 0, 0]);

  const promesBodyRows = semObjs
    .map((o) => {
      let dist = 0;
      let col = 0;
      const cells = months
        .flatMap((m) => {
          const wc = getWeeksCountForMonth(m, settings.profile.tahunAjaran);
          return [1, 2, 3, 4, 5].map((w) => {
            const currentCol = col++;
            if (w > wc) return `<td style="background:#f4f4f5;color:#d4d4d8;text-align:center;font-size:8px;padding:2px;">—</td>`;
            const lock = lockedMap?.get(`${m}-M${w}`);
            if (lock) return `<td style="background:#e4e4e7;text-align:center;font-size:8px;padding:2px;">${lock.jenis === 'Libur' ? 'L' : 'U'}</td>`;
            const jp = cellMap.get(`${o.id}-${m}-${w}`) || 0;
            dist += jp;
            weekSums[currentCol] += jp;
            return `<td style="text-align:center;font-size:8px;padding:2px;${jp > 0 ? 'background:#ccfbf1;font-weight:700;color:#115e59;' : ''}">${jp > 0 ? jp : ''}</td>`;
          });
        })
        .join('');
      return `<tr><td style="font-size:9px;white-space:nowrap;"><strong>${escapeHtml(o.kode)}</strong></td><td class="num" style="font-size:9px;">${dist}/${o.alokasiJP}</td>${cells}</tr>`;
    })
    .join('');

  const legendHtml =
    lockedMap && lockedMap.size > 0
      ? `<p style="font-size:9px;color:#475569;margin-top:6px;"><strong>Keterangan (L=Libur, U=Ujian):</strong> ${Array.from(lockedMap.entries())
          .map(([k, v]) => {
            const [ms, wp] = k.split('-');
            return `${getShortMonthLabel(Number(ms))} ${wp}: ${escapeHtml(v.reason)}`;
          })
          .join(' · ')}</p>`
      : '';

  const promesHtml =
    semObjs.length > 0
      ? `<p class="section-title" style="margin-top:20px;">II. Matriks Program Semester (${escapeHtml(settings.labels.promes)} ${sem})</p>
      <table style="font-size:8px;">
        <thead>
          <tr><th rowspan="2">Kode</th><th rowspan="2" style="width:40px;">Dist/JP</th>${months
            .map((m) => `<th colspan="5" style="text-align:center;padding:2px;">${getShortMonthLabel(m)}</th>`)
            .join('')}</tr>
          <tr>${months.map(() => [1, 2, 3, 4, 5].map((w) => `<th style="text-align:center;padding:1px;">${w}</th>`).join('')).join('')}</tr>
        </thead>
        <tbody>
          ${promesBodyRows}
          <tr style="background:#f8fafc;font-weight:700;"><td colspan="2" style="text-align:right;font-size:8px;">Total</td>${weekSums
            .map((v) => `<td style="text-align:center;padding:2px;font-size:8px;">${v > 0 ? v : ''}</td>`)
            .join('')}</tr>
        </tbody>
      </table>${legendHtml}`
      : '';

  const html = buildKopAndSignatureHtml(
    settings,
    `${settings.labels.prota} & ${settings.labels.promes}`,
    `Kelas ${cls?.nama || 'Semua'} · ${cls?.mapel || '-'} · TA ${settings.profile.tahunAjaran}`,
    protaHtml + promesHtml,
    options?.printOpts,
  );
  downloadPrintableHtmlAsPdf(html, 'Prota-Promes');
}

export async function exportQuestionsDocx(
  questions: QuestionItem[],
  cls: ClassRoom | undefined,
  objectives: LearningObjective[],
  settings: AppSettings,
  includeAnswerKey = true,
  printOpts?: PrintOptions,
): Promise<void> {
  const objMap = new Map(objectives.map((o) => [o.id, o]));
  const kisiRows = [
    new TableRow({
      children: [cell('No', true), cell(settings.labels.tujuan, true), cell('Indikator Kisi-Kisi', true), cell('Bentuk', true), cell('Level', true), cell('Skor', true)],
    }),
    ...questions.map(
      (q, i) =>
        new TableRow({
          children: [
            cell(String(i + 1)),
            cell(objMap.get(q.objectiveId)?.kode || '-'),
            cell(q.indikatorKisi || '-'),
            cell(q.type),
            cell(q.difficulty),
            cell(String(q.skor)),
          ],
        }),
    ),
  ];

  const totalSkor = questions.reduce((sum, q) => sum + (Number(q.skor) || 0), 0);
  kisiRows.push(
    new TableRow({
      children: [
        cell('', true),
        cell('TOTAL SKOR', true),
        cell(`${questions.length} butir soal`, true),
        cell('', true),
        cell('', true),
        cell(String(totalSkor), true),
      ],
    }),
  );

  const soalParagraphs: Paragraph[] = [
    new Paragraph({
      pageBreakBefore: true,
      spacing: { before: 120, after: 120 },
      children: [new TextRun({ text: 'NASKAH SOAL (LEMBAR PESERTA DIDIK)', bold: true, size: 22 })],
    }),
  ];

  questions.forEach((q, idx) => {
    soalParagraphs.push(
      new Paragraph({
        spacing: { before: 120, after: 40 },
        children: [new TextRun({ text: `${idx + 1}. ${q.pertanyaan} `, size: 20 }), new TextRun({ text: `(${q.skor} poin)`, italics: true, size: 18, color: '52525B' })],
      }),
    );
    if (q.type === 'Pilihan Ganda' && q.opsi.length > 0) {
      q.opsi.forEach((opt, oi) => {
        soalParagraphs.push(
          new Paragraph({
            indent: { left: 360 },
            children: [new TextRun({ text: `${String.fromCharCode(65 + oi)}. ${opt}`, size: 19 })],
          }),
        );
      });
    }
  });

  if (includeAnswerKey) {
    soalParagraphs.push(
      new Paragraph({
        pageBreakBefore: true,
        spacing: { before: 120, after: 100 },
        children: [new TextRun({ text: 'KUNCI JAWABAN & PEDOMAN PENSKORAN', bold: true, size: 22 })],
      }),
    );
    questions.forEach((q, idx) => {
      soalParagraphs.push(
        new Paragraph({
          children: [new TextRun({ text: `${idx + 1}. ${q.kunciJawaban || '-'} (${q.skor} poin)`, size: 19 })],
        }),
      );
    });
    soalParagraphs.push(
      new Paragraph({
        spacing: { before: 160 },
        children: [
          new TextRun({
            text: `Rumus Nilai Akhir = (Total Skor Perolehan / ${totalSkor || 100}) × 100`,
            italics: true,
            size: 18,
          }),
        ],
      }),
    );
  }

  const doc = new Document({
    sections: [
      {
        children: [
          ...docHeaderParagraphs(settings, 'KISI-KISI & BANK SOAL', `Kelas ${cls?.nama || 'Semua'} · ${cls?.mapel || '-'}`, printOpts),
          new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: 'KISI-KISI SOAL', bold: true, size: 22 })] }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: kisiRows }),
          ...soalParagraphs,
          docSignatureTable(settings, printOpts),
        ],
      },
    ],
  });
  const blob = await Packer.toBlob(doc);
  saveAs(blob, `Paket-Soal-${cls?.nama || 'semua'}.docx`);
}

export function exportQuestionsPdf(
  questions: QuestionItem[],
  cls: ClassRoom | undefined,
  objectives: LearningObjective[],
  settings: AppSettings,
  includeAnswerKey = true,
  printOpts?: PrintOptions,
): void {
  const objMap = new Map(objectives.map((o) => [o.id, o]));
  const totalSkor = questions.reduce((sum, q) => sum + (Number(q.skor) || 0), 0);

  const kisiHtml = `<p class="section-title">I. Kisi-Kisi Penulisan Soal</p>
  <table>
    <thead>
      <tr>
        <th class="center" style="width:32px">No</th>
        <th style="width:76px">${escapeHtml(settings.labels.tujuan)}</th>
        <th>Indikator Soal</th>
        <th style="width:92px">Bentuk</th>
        <th class="center" style="width:62px">Level</th>
        <th class="num" style="width:48px">Skor</th>
      </tr>
    </thead>
    <tbody>
      ${questions
        .map(
          (q, i) => `<tr>
            <td class="center">${i + 1}</td>
            <td>${escapeHtml(objMap.get(q.objectiveId)?.kode || '-')}</td>
            <td>${escapeHtml(q.indikatorKisi || '-')}</td>
            <td>${escapeHtml(q.type)}</td>
            <td class="center">${escapeHtml(q.difficulty)}</td>
            <td class="num">${q.skor}</td>
          </tr>`,
        )
        .join('') || '<tr><td colspan="6" class="center">Belum ada butir soal.</td></tr>'}
      <tr style="background:#f4f4f5;font-weight:700;">
        <td colspan="5" style="text-align:right;">Total Skor (${questions.length} butir)</td>
        <td class="num">${totalSkor}</td>
      </tr>
    </tbody>
  </table>`;

  const naskahHtml = `<div class="page-break"></div>
  <p class="section-title">II. Naskah Soal (Lembar Peserta Didik)</p>
  <table style="margin-bottom:14px;">
    <tbody>
      <tr>
        <td style="width:50%"><strong>Nama:</strong> ____________________________</td>
        <td style="width:25%"><strong>Kelas:</strong> ${escapeHtml(cls?.nama || '-')}</td>
        <td style="width:25%"><strong>Tanggal:</strong> ____________</td>
      </tr>
    </tbody>
  </table>
  <div style="font-size:11.5px;line-height:1.55;">
    ${questions
      .map((q, i) => {
        const opts =
          q.type === 'Pilihan Ganda' && q.opsi.length > 0
            ? `<div style="margin:3px 0 0 20px;">${q.opsi
                .map((opt, oi) => `<div>${String.fromCharCode(65 + oi)}. ${escapeHtml(opt)}</div>`)
                .join('')}</div>`
            : q.type === 'Isian Singkat' || q.type === 'Esai'
              ? `<div style="margin:6px 0 2px 20px;border-bottom:1px dotted #a1a1aa;height:22px;"></div>`
              : '';
        return `<div style="margin-bottom:10px;page-break-inside:avoid;">
          <div><strong>${i + 1}.</strong> ${escapeHtml(q.pertanyaan)} <span style="color:#71717a;font-size:10px;">(${q.skor} poin)</span></div>
          ${opts}
        </div>`;
      })
      .join('')}
  </div>`;

  const kunciHtml = includeAnswerKey
    ? `<div class="page-break"></div>
    <p class="section-title">III. Kunci Jawaban &amp; Pedoman Penskoran</p>
    <table>
      <thead>
        <tr>
          <th class="center" style="width:36px">No</th>
          <th>Kunci Jawaban / Rubrik</th>
          <th class="num" style="width:70px">Skor Maks</th>
        </tr>
      </thead>
      <tbody>
        ${questions
          .map(
            (q, i) => `<tr>
              <td class="center">${i + 1}</td>
              <td>${escapeHtml(q.kunciJawaban || '-')}</td>
              <td class="num">${q.skor}</td>
            </tr>`,
          )
          .join('')}
      </tbody>
    </table>
    <p style="font-size:10.5px;font-style:italic;color:#3f3f46;">
      Rumus Konversi Nilai Akhir = (Total Skor Perolehan / ${totalSkor || 100}) × 100
    </p>`
    : '';

  const html = buildKopAndSignatureHtml(
    settings,
    `KISI-KISI, NASKAH SOAL & KUNCI JAWABAN`,
    `Kelas ${cls?.nama || 'Semua'} · ${cls?.mapel || '-'} · TA ${settings.profile.tahunAjaran} Semester ${settings.profile.semester}`,
    kisiHtml + naskahHtml + kunciHtml,
    printOpts,
  );
  downloadPrintableHtmlAsPdf(html, `Paket-Soal-${cls?.nama || 'semua'}`);
}

export function downloadStudentTemplateCsv(): void {
  const rows = [
    ['NIS', 'NISN', 'Nama', 'Jenis Kelamin', 'Catatan'],
    ['26020', '0134510020', 'Contoh Siswa Pertama', 'L', ''],
    ['26021', '0134510021', 'Contoh Siswa Kedua', 'P', ''],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');
  XLSX.writeFile(wb, 'template-import-siswa.xlsx');
}

export async function parseStudentsFile(file: File, classId: string): Promise<Array<Omit<Student, 'id'>>> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const results: Array<Omit<Student, 'id'>> = [];
  for (const row of json) {
    const nama = String(row.Nama ?? row.nama ?? row['Nama Lengkap'] ?? '').trim();
    if (!nama) continue;
    const jkRaw = String(row['Jenis Kelamin'] ?? row.JK ?? row.jenisKelamin ?? 'L').trim().toUpperCase();
    results.push({
      classId,
      nis: String(row.NIS ?? row.nis ?? '').trim(),
      nisn: String(row.NISN ?? row.nisn ?? '').trim(),
      nama,
      jenisKelamin: jkRaw.startsWith('P') ? 'P' : 'L',
      catatan: String(row.Catatan ?? row.catatan ?? '').trim(),
    });
  }
  return results;
}

export function exportGradesXlsx(
  cls: ClassRoom,
  students: Student[],
  grades: StudentGradeRow[],
  settings: AppSettings,
  objectives: LearningObjective[] = [],
): void {
  const kktp = cls.kktpOverride ?? settings.kktp;
  const isMerdeka = settings.curriculumPreset === 'merdeka' || settings.curriculumPreset === 'kemenag';
  const gMap = new Map(grades.map((g) => [g.studentId, g]));
  const tpIds = objectives.map((o) => o.id);
  const scoreOpts = { mode: (isMerdeka ? 'merdeka' : 'legacy') as 'merdeka' | 'legacy', tpIds };
  const rows = students.map((s, i) => {
    const g = gMap.get(s.id);
    const finalScore = g ? computeFinalScore(g, settings.weights, scoreOpts) : null;
    if (isMerdeka) {
      const mw = getMerdekaWeights(settings.weights);
      const rowObj: Record<string, string | number> = {
        No: i + 1,
        NIS: s.nis,
        NISN: s.nisn,
        Nama: s.nama,
        JK: s.jenisKelamin,
      };
      objectives.forEach((obj, idx) => {
        rowObj[obj.kode || `${settings.labels.tujuan}-${idx + 1}`] = g?.tpScores?.[obj.id] ?? '';
      });
      rowObj[`${settings.labels.ulanganHarian} (Umpan Balik)`] = g?.formatif ?? '';
      rowObj[`${settings.labels.ujianTengah} (${mw.sts}%)`] = g?.sts ?? '';
      rowObj[`${settings.labels.ujianAkhir} (${mw.sas}%)`] = g?.sas ?? '';
      rowObj['Nilai Rapor'] = finalScore ?? '';
      rowObj['Status'] = getMasteryStatus(finalScore, kktp, isMerdeka);
      rowObj['Deskripsi Rapor'] = g?.deskripsiRapor ?? '';
      return rowObj;
    }
    return {
      No: i + 1,
      NIS: s.nis,
      NISN: s.nisn,
      Nama: s.nama,
      JK: s.jenisKelamin,
      [`Tugas (${settings.weights.tugas}%)`]: g?.tugas ?? '',
      [`Praktik (${settings.weights.praktik}%)`]: g?.praktik ?? '',
      [`${settings.labels.ulanganHarian} (${settings.weights.formatif}%)`]: g?.formatif ?? '',
      [`Sumatif (${settings.weights.sumatif}%)`]: g?.sumatif ?? '',
      'Nilai Rapor': finalScore ?? '',
      Predikat: getPredicateIntervalLabel(finalScore, kktp, true),
      Status: getMasteryStatus(finalScore, kktp, isMerdeka),
      'Deskripsi Rapor': g?.deskripsiRapor ?? '',
    };
  });
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Nilai_${cls.nama}`);
  XLSX.writeFile(wb, `Leger-Nilai-${cls.nama}-${settings.profile.semester}.xlsx`);
}

export function exportGradesPdf(
  cls: ClassRoom,
  students: Student[],
  grades: StudentGradeRow[],
  settings: AppSettings,
  printOpts?: PrintOptions,
  objectives: LearningObjective[] = [],
): void {
  const kktp = cls.kktpOverride ?? settings.kktp;
  const isMerdeka = settings.curriculumPreset === 'merdeka' || settings.curriculumPreset === 'kemenag';
  const gMap = new Map(grades.map((g) => [g.studentId, g]));
  const tpIds = objectives.map((o) => o.id);
  const scoreOpts = { mode: (isMerdeka ? 'merdeka' : 'legacy') as 'merdeka' | 'legacy', tpIds };
  const mw = getMerdekaWeights(settings.weights);
  const body = isMerdeka
    ? `<table>
    <thead><tr><th>No</th><th>NIS</th><th>Nama Siswa</th>${objectives.map((obj, idx) => `<th class="num">${escapeHtml(obj.kode || `${settings.labels.tujuan}-${idx + 1}`)}</th>`).join('')}<th class="num">${escapeHtml(settings.labels.ulanganHarian)}</th><th class="num">${escapeHtml(settings.labels.ujianTengah)}</th><th class="num">${escapeHtml(settings.labels.ujianAkhir)}</th><th class="num">Nilai Rapor</th><th>Status</th><th>Deskripsi Capaian</th></tr></thead>
    <tbody>
      ${students
        .map((s, i) => {
          const g = gMap.get(s.id);
          const na = g ? computeFinalScore(g, settings.weights, scoreOpts) : null;
          return `<tr>
            <td>${i + 1}</td>
            <td>${escapeHtml(s.nis || '-')}</td>
            <td>${escapeHtml(s.nama)}</td>
            ${objectives.map((obj) => `<td class="num">${g?.tpScores?.[obj.id] ?? '-'}</td>`).join('')}
            <td class="num">${g?.formatif ?? '-'}</td>
            <td class="num">${g?.sts ?? '-'}</td>
            <td class="num">${g?.sas ?? '-'}</td>
            <td class="num"><strong>${na ?? '-'}</strong></td>
            <td>${getMasteryStatus(na, kktp, true)}</td>
            <td style="font-size:9.5px">${escapeHtml(g?.deskripsiRapor || '-')}</td>
          </tr>`;
        })
        .join('')}
    </tbody>
  </table>`
    : `<table>
    <thead><tr><th>No</th><th>NIS</th><th>Nama Siswa</th><th class="num">Tugas</th><th class="num">Praktik</th><th class="num">${escapeHtml(settings.labels.ulanganHarian)}</th><th class="num">Sumatif</th><th class="num">Rapor</th><th>Pred.</th><th>Status</th><th>Deskripsi Capaian</th></tr></thead>
    <tbody>
      ${students
        .map((s, i) => {
          const g = gMap.get(s.id);
          const na = g ? computeFinalScore(g, settings.weights, scoreOpts) : null;
          return `<tr>
            <td>${i + 1}</td>
            <td>${escapeHtml(s.nis || '-')}</td>
            <td>${escapeHtml(s.nama)}</td>
            <td class="num">${g?.tugas ?? '-'}</td>
            <td class="num">${g?.praktik ?? '-'}</td>
            <td class="num">${g?.formatif ?? '-'}</td>
            <td class="num">${g?.sumatif ?? '-'}</td>
            <td class="num"><strong>${na ?? '-'}</strong></td>
            <td>${getPredicateIntervalLabel(na, kktp, true)}</td>
            <td>${getMasteryStatus(na, kktp, false)}</td>
            <td style="font-size:9.5px">${escapeHtml(g?.deskripsiRapor || '-')}</td>
          </tr>`;
        })
        .join('')}
    </tbody>
  </table>`;
  const subtitle = isMerdeka
    ? `${cls.mapel} · ${settings.labels.ketuntasan}: ${kktp} · Bobot: ${settings.labels.tujuan} ${mw.sumatifTp}% / ${settings.labels.ujianTengah} ${mw.sts}% / ${settings.labels.ujianAkhir} ${mw.sas}% · ${settings.labels.ulanganHarian} khusus umpan balik`
    : `${cls.mapel} · ${settings.labels.ketuntasan}: ${kktp} · Bobot: Tugas ${settings.weights.tugas}% / Praktik ${settings.weights.praktik}% / ${settings.labels.ulanganHarian} ${settings.weights.formatif}% / Sumatif ${settings.weights.sumatif}%`;
  const html = buildKopAndSignatureHtml(
    settings,
    `LEGER NILAI — KELAS ${cls.nama}`,
    subtitle,
    body,
    printOpts,
  );
  downloadPrintableHtmlAsPdf(html, `Leger-${cls.nama}`);
}

export function exportAttendanceAndJournalXlsx(
  cls: ClassRoom,
  students: Student[],
  attendance: AttendanceRecord[],
  journals: TeachingJournal[],
  objectives: LearningObjective[],
): void {
  const wb = XLSX.utils.book_new();
  const objMap = new Map(objectives.map((o) => [o.id, o]));

  const attRows = students.map((s, i) => {
    const counts = { H: 0, S: 0, I: 0, A: 0 };
    attendance.forEach((a) => {
      const st = a.entries[s.id];
      if (st) counts[st] += 1;
    });
    const total = counts.H + counts.S + counts.I + counts.A;
    return {
      No: i + 1,
      NIS: s.nis,
      Nama: s.nama,
      Hadir: counts.H,
      Sakit: counts.S,
      Izin: counts.I,
      Alpa: counts.A,
      'Persentase (%)': total > 0 ? Math.round((counts.H / total) * 100) : '',
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attRows), 'Rekap_Presensi');

  const resolveMeetingSummary = (j: TeachingJournal) => {
    if (j.attendanceSummary) return j.attendanceSummary;
    const match = attendance.find((a) => a.classId === j.classId && a.tanggal === j.tanggal);
    if (!match) return null;
    const c = { H: 0, S: 0, I: 0, A: 0 };
    Object.values(match.entries).forEach((st) => {
      if (st) c[st] += 1;
    });
    return c;
  };

  const jrnRows = journals.map((j, i) => {
    const sum = resolveMeetingSummary(j);
    return {
      No: i + 1,
      Tanggal: j.tanggal,
      'Jam Ke': j.jamKe,
      Kode: objMap.get(j.objectiveId)?.kode || '-',
      Materi: j.materiRingkas,
      Kegiatan: j.kegiatan,
      Keterlaksanaan: j.keterlaksanaan || 'Tuntas',
      'H/S/I/A': sum ? `H:${sum.H} S:${sum.S} I:${sum.I} A:${sum.A}` : '-',
      'Foto Bukti': j.fotoDataUrl ? 'Ada foto' : '-',
      'Kendala & Refleksi': j.kendalaRefleksi,
      'Tindak Lanjut': j.tindakLanjut,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(jrnRows), 'Jurnal_Mengajar');
  XLSX.writeFile(wb, `Rekap-KBM-${cls.nama}.xlsx`);
}

export function exportAttendanceAndJournalPdf(
  cls: ClassRoom,
  students: Student[],
  attendance: AttendanceRecord[],
  journals: TeachingJournal[],
  settings: AppSettings,
  printOpts?: PrintOptions,
): void {
  const resolveMeetingSummary = (j: TeachingJournal) => {
    if (j.attendanceSummary) return j.attendanceSummary;
    const match = attendance.find((a) => a.classId === j.classId && a.tanggal === j.tanggal);
    if (!match) return null;
    const c = { H: 0, S: 0, I: 0, A: 0 };
    Object.values(match.entries).forEach((st) => {
      if (st) c[st] += 1;
    });
    return c;
  };

  const attBody = `<table>
    <thead><tr><th>No</th><th>Nama</th><th class="num">H</th><th class="num">S</th><th class="num">I</th><th class="num">A</th><th class="num">% Hadir</th></tr></thead>
    <tbody>
      ${students
        .map((s, i) => {
          const c = { H: 0, S: 0, I: 0, A: 0 };
          attendance.forEach((a) => {
            const st = a.entries[s.id];
            if (st) c[st] += 1;
          });
          const t = c.H + c.S + c.I + c.A;
          return `<tr><td>${i + 1}</td><td>${escapeHtml(s.nama)}</td><td class="num">${c.H}</td><td class="num">${c.S}</td><td class="num">${c.I}</td><td class="num">${c.A}</td><td class="num">${t ? `${Math.round((c.H / t) * 100)}%` : '-'}</td></tr>`;
        })
        .join('')}
    </tbody>
  </table>`;
  const jrnBody = `<p class="section-title">Jurnal Mengajar</p>
  <table>
    <thead><tr><th>Tanggal</th><th>Jam</th><th>Materi</th><th>Kegiatan</th><th>H/S/I/A</th><th>Status</th><th>Foto</th><th>Kendala/Refleksi</th></tr></thead>
    <tbody>
      ${journals
        .map((j) => {
          const sum = resolveMeetingSummary(j);
          const fotoLabel = j.fotoDataUrl ? 'Ada foto' : '-';
          return `<tr>
            <td style="white-space:nowrap">${escapeHtml(j.tanggal)}</td>
            <td class="center">${escapeHtml(j.jamKe)}</td>
            <td>${escapeHtml(j.materiRingkas)}</td>
            <td>${escapeHtml(j.kegiatan)}</td>
            <td style="white-space:nowrap;font-size:10px">${sum ? `H:${sum.H} S:${sum.S} I:${sum.I} A:${sum.A}` : '-'}</td>
            <td class="center">${escapeHtml(j.keterlaksanaan || 'Tuntas')}</td>
            <td class="center">${fotoLabel}</td>
            <td>${escapeHtml(j.kendalaRefleksi)}</td>
          </tr>`;
        })
        .join('')}
    </tbody>
  </table>`;
  const html = buildKopAndSignatureHtml(
    settings,
    `REKAP PRESENSI & JURNAL — KELAS ${cls.nama}`,
    `${cls.mapel} · ${attendance.length} pertemuan tercatat`,
    attBody + jrnBody,
    printOpts,
  );
  downloadPrintableHtmlAsPdf(html, `Rekap-KBM-${cls.nama}`);
}

export function exportScheduleXlsx(
  schedules: ScheduleSlot[],
  classes: ClassRoom[],
  calendar: CalendarEvent[],
  settings: AppSettings,
): void {
  const wb = XLSX.utils.book_new();
  const cMap = new Map(classes.map((c) => [c.id, c]));
  const schRows = schedules.map((s, i) => {
    const cls = cMap.get(s.classId);
    return {
      No: i + 1,
      Hari: s.day,
      'Jam Ke': s.jamKe,
      Mulai: s.mulai,
      Selesai: s.selesai,
      Kelas: cls?.nama || '-',
      'Mata Pelajaran': cls?.mapel || '-',
      Ruang: s.ruang || cls?.ruang || '-',
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(schRows), 'Jadwal_Mengajar');

  const calRows = calendar
    .slice()
    .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai))
    .map((ev, i) => ({
      No: i + 1,
      'Tanggal Mulai': ev.tanggalMulai,
      'Tanggal Selesai': ev.tanggalSelesai,
      Agenda: ev.judul,
      Kategori: ev.jenis,
      Semester: ev.semester,
    }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(calRows), 'Kalender_Akademik');
  XLSX.writeFile(wb, `Jadwal-Kalender_${settings.profile.semester}_${settings.profile.tahunAjaran.replace(/\//g, '-')}.xlsx`);
}

export function exportSchedulePdf(
  schedules: ScheduleSlot[],
  classes: ClassRoom[],
  calendar: CalendarEvent[],
  settings: AppSettings,
  printOpts?: PrintOptions,
): void {
  const cMap = new Map(classes.map((c) => [c.id, c]));
  const schBody = `<p class="section-title">I. Jadwal Mengajar Mingguan</p>
  <table>
    <thead><tr><th>No</th><th>Hari</th><th>Jam Ke</th><th>Waktu</th><th>Kelas</th><th>Mata Pelajaran</th><th>Ruang</th></tr></thead>
    <tbody>
      ${schedules
        .map((s, i) => {
          const cls = cMap.get(s.classId);
          return `<tr>
            <td class="center">${i + 1}</td>
            <td>${escapeHtml(s.day)}</td>
            <td class="center">${escapeHtml(s.jamKe)}</td>
            <td class="center">${escapeHtml(s.mulai)}–${escapeHtml(s.selesai)}</td>
            <td>${escapeHtml(cls?.nama || '-')}</td>
            <td>${escapeHtml(cls?.mapel || '-')}</td>
            <td>${escapeHtml(s.ruang || cls?.ruang || '-')}</td>
          </tr>`;
        })
        .join('') || '<tr><td colspan="7" class="center">Belum ada jadwal mengajar.</td></tr>'}
    </tbody>
  </table>`;
  const calBody = `<p class="section-title">II. Kalender Akademik</p>
  <table>
    <thead><tr><th>No</th><th>Tanggal</th><th>Agenda</th><th>Kategori</th><th>Semester</th></tr></thead>
    <tbody>
      ${calendar
        .slice()
        .sort((a, b) => a.tanggalMulai.localeCompare(b.tanggalMulai))
        .map(
          (ev, i) => `<tr>
            <td class="center">${i + 1}</td>
            <td>${formatTanggalID(ev.tanggalMulai)}${ev.tanggalSelesai !== ev.tanggalMulai ? ` – ${formatTanggalID(ev.tanggalSelesai)}` : ''}</td>
            <td>${escapeHtml(ev.judul)}</td>
            <td class="center">${escapeHtml(ev.jenis)}</td>
            <td class="center">${escapeHtml(ev.semester)}</td>
          </tr>`,
        )
        .join('') || '<tr><td colspan="5" class="center">Belum ada agenda kalender akademik.</td></tr>'}
    </tbody>
  </table>`;
  const html = buildKopAndSignatureHtml(
    settings,
    'JADWAL MENGAJAR & KALENDER AKADEMIK',
    `TA ${settings.profile.tahunAjaran} · Semester ${settings.profile.semester}`,
    schBody + calBody,
    printOpts,
  );
  downloadPrintableHtmlAsPdf(html, `Jadwal-Kalender_${settings.profile.semester}`);
}

export function exportBlankFormsPdf(
  kind: 'absensi' | 'nilai',
  cls: ClassRoom,
  students: Student[],
  settings: AppSettings,
  printOpts?: PrintOptions,
): void {
  const isAbsensi = kind === 'absensi';
  const colHeaders = isAbsensi
    ? Array.from({ length: 12 }, (_, i) => `<th class="center" style="width:24px">${i + 1}</th>`).join('')
    : ['Tugas', 'Praktik', settings.labels.ulanganHarian, 'Sumatif', 'Nilai Rapor', 'Ket.']
        .map((h) => `<th class="center">${escapeHtml(h)}</th>`)
        .join('');
  const emptyCells = isAbsensi
    ? Array.from({ length: 12 }, () => '<td style="height:22px"></td>').join('')
    : Array.from({ length: 6 }, () => '<td style="height:22px"></td>').join('');

  const body = `<table>
    <thead>
      <tr>
        <th class="center" style="width:28px">No</th>
        <th style="width:74px">NIS</th>
        <th>Nama Siswa</th>
        <th class="center" style="width:28px">L/P</th>
        ${colHeaders}
      </tr>
    </thead>
    <tbody>
      ${students
        .map(
          (s, i) => `<tr>
            <td class="center">${i + 1}</td>
            <td>${escapeHtml(s.nis || '-')}</td>
            <td>${escapeHtml(s.nama)}</td>
            <td class="center">${escapeHtml(s.jenisKelamin)}</td>
            ${emptyCells}
          </tr>`,
        )
        .join('') || `<tr><td colspan="${isAbsensi ? 16 : 10}" class="center">Belum ada daftar siswa.</td></tr>`}
    </tbody>
  </table>`;
  const html = buildKopAndSignatureHtml(
    settings,
    isAbsensi ? `BLANKO DAFTAR HADIR — KELAS ${cls.nama}` : `BLANKO DAFTAR NILAI — KELAS ${cls.nama}`,
    `${cls.mapel} · TA ${settings.profile.tahunAjaran} · Semester ${settings.profile.semester}`,
    body,
    { ...printOpts, orientation: isAbsensi ? 'landscape' : printOpts?.orientation || 'portrait' },
  );
  downloadPrintableHtmlAsPdf(html, `Blanko-${isAbsensi ? 'Hadir' : 'Nilai'}-${cls.nama}`);
}

export function exportMasteryAnalysisXlsx(
  cls: ClassRoom,
  students: Student[],
  grades: StudentGradeRow[],
  attendance: AttendanceRecord[],
  settings: AppSettings,
): void {
  const kktp = cls.kktpOverride ?? settings.kktp;
  const isMerdeka = settings.curriculumPreset === 'merdeka' || settings.curriculumPreset === 'kemenag';
  const gMap = new Map(grades.map((g) => [g.studentId, g]));
  const wb = XLSX.utils.book_new();

  const masteryRows = students.map((s, i) => {
    const g = gMap.get(s.id);
    const na = g ? computeFinalScore(g, settings.weights, { mode: isMerdeka ? 'merdeka' : 'legacy' }) : null;
    const status = getMasteryStatus(na, kktp, isMerdeka);
    return {
      No: i + 1,
      NIS: s.nis,
      Nama: s.nama,
      'Nilai Rapor': na ?? '',
      [isMerdeka ? 'Kategori Capaian' : 'Predikat']: getPredicateIntervalLabel(na, kktp, !isMerdeka),
      Status: status,
      'Tindak Lanjut':
        status === 'Remedial' || status === 'Perlu Bimbingan'
          ? 'Remedial / Bimbingan'
          : status === 'Pengayaan'
            ? 'Pengayaan'
            : status === 'Tuntas'
              ? 'Lanjut materi'
              : 'Lengkapi nilai',
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(masteryRows), 'Analisis_Ketuntasan');

  const attRows = students.map((s, i) => {
    const c = { H: 0, S: 0, I: 0, A: 0 };
    attendance.forEach((r) => {
      const st = r.entries[s.id];
      if (st) c[st] += 1;
    });
    const total = c.H + c.S + c.I + c.A;
    const pct = total > 0 ? Math.round((c.H / total) * 100) : null;
    return {
      No: i + 1,
      NIS: s.nis,
      Nama: s.nama,
      Hadir: c.H,
      Sakit: c.S,
      Izin: c.I,
      Alpa: c.A,
      'Persentase Hadir (%)': pct ?? '',
      Catatan: pct !== null && (pct < 85 || c.A >= 3) ? 'Perlu perhatian' : 'Baik',
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(attRows), 'Rekap_Kehadiran');

  XLSX.writeFile(wb, `Analisis-Supervisi_${cls.nama}_${settings.profile.semester}.xlsx`);
}

export function exportMasteryAnalysisPdf(
  cls: ClassRoom,
  students: Student[],
  grades: StudentGradeRow[],
  attendance: AttendanceRecord[],
  settings: AppSettings,
  printOpts?: PrintOptions,
): void {
  const kktp = cls.kktpOverride ?? settings.kktp;
  const isMerdeka = settings.curriculumPreset === 'merdeka' || settings.curriculumPreset === 'kemenag';
  const gMap = new Map(grades.map((g) => [g.studentId, g]));

  const rowsData = students.map((s) => {
    const g = gMap.get(s.id);
    const na = g ? computeFinalScore(g, settings.weights, { mode: isMerdeka ? 'merdeka' : 'legacy' }) : null;
    const status = getMasteryStatus(na, kktp, isMerdeka);
    return { s, na, status };
  });
  const scored = rowsData.filter((r) => r.na !== null);
  const avg = scored.length > 0 ? Math.round(scored.reduce((a, b) => a + (b.na as number), 0) / scored.length) : '-';
  const high = scored.length > 0 ? Math.max(...scored.map((r) => r.na as number)) : '-';
  const low = scored.length > 0 ? Math.min(...scored.map((r) => r.na as number)) : '-';
  const tuntasCount = scored.filter((r) => r.status === 'Tuntas' || r.status === 'Pengayaan').length;
  const remedialList = rowsData.filter((r) => r.status === 'Remedial' || r.status === 'Perlu Bimbingan');

  const summaryHtml = `<table>
    <thead><tr><th>Total Siswa</th><th class="center">Sudah Dinilai</th><th class="center">Rata-rata</th><th class="center">Tertinggi</th><th class="center">Terendah</th><th class="center">Tuntas (%)</th></tr></thead>
    <tbody><tr>
      <td class="center">${students.length}</td>
      <td class="center">${scored.length}</td>
      <td class="center"><strong>${avg}</strong></td>
      <td class="center">${high}</td>
      <td class="center">${low}</td>
      <td class="center">${scored.length > 0 ? `${Math.round((tuntasCount / scored.length) * 100)}%` : '-'}</td>
    </tr></tbody>
  </table>`;

  const remedialHtml = `<p class="section-title">I. Daftar Tindak Lanjut (${isMerdeka ? 'Perlu Bimbingan' : 'Remedial'})</p>
  <table>
    <thead><tr><th class="center">No</th><th>NIS</th><th>Nama Siswa</th><th class="num">Nilai</th><th>Status</th><th>Rencana Tindak Lanjut</th></tr></thead>
    <tbody>
      ${remedialList
        .map(
          (r, i) => `<tr>
            <td class="center">${i + 1}</td>
            <td>${escapeHtml(r.s.nis || '-')}</td>
            <td>${escapeHtml(r.s.nama)}</td>
            <td class="num">${r.na ?? '-'}</td>
            <td>${escapeHtml(r.status)}</td>
            <td>Pendampingan &amp; latihan ulang TP belum tuntas</td>
          </tr>`,
        )
        .join('') || '<tr><td colspan="6" class="center">Seluruh siswa yang telah dinilai mencapai batas ketuntasan.</td></tr>'}
    </tbody>
  </table>`;

  const attAlerts = students
    .map((s) => {
      const c = { H: 0, S: 0, I: 0, A: 0 };
      attendance.forEach((r) => {
        const st = r.entries[s.id];
        if (st) c[st] += 1;
      });
      const total = c.H + c.S + c.I + c.A;
      const pct = total > 0 ? Math.round((c.H / total) * 100) : null;
      return { s, c, pct };
    })
    .filter((x) => x.pct !== null && (x.pct < 85 || x.c.A >= 3));

  const attHtml = `<p class="section-title">II. Siswa Perlu Perhatian Kehadiran (&lt; 85% atau Alpa ≥ 3)</p>
  <table>
    <thead><tr><th class="center">No</th><th>Nama Siswa</th><th class="num">H</th><th class="num">S</th><th class="num">I</th><th class="num">A</th><th class="num">% Hadir</th></tr></thead>
    <tbody>
      ${attAlerts
        .map(
          (x, i) => `<tr>
            <td class="center">${i + 1}</td>
            <td>${escapeHtml(x.s.nama)}</td>
            <td class="num">${x.c.H}</td>
            <td class="num">${x.c.S}</td>
            <td class="num">${x.c.I}</td>
            <td class="num">${x.c.A}</td>
            <td class="num">${x.pct}%</td>
          </tr>`,
        )
        .join('') || '<tr><td colspan="7" class="center">Seluruh siswa memiliki kehadiran di atas ambang perhatian.</td></tr>'}
    </tbody>
  </table>`;

  const html = buildKopAndSignatureHtml(
    settings,
    `LAPORAN ANALISIS HASIL BELAJAR — KELAS ${cls.nama}`,
    `${cls.mapel} · ${settings.labels.ketuntasan}: ${kktp} · TA ${settings.profile.tahunAjaran} Semester ${settings.profile.semester}`,
    summaryHtml + remedialHtml + attHtml,
    printOpts,
  );
  downloadPrintableHtmlAsPdf(html, `Analisis-${cls.nama}`);
}

export interface BundleSelection {
  jadwal: boolean;
  protaPromes: boolean;
  presensiJurnal: boolean;
  nilaiRapor: boolean;
  analisis: boolean;
  soal: boolean;
}

export function exportSupervisionBundleXlsx(
  db: AppDatabase,
  targetClass: ClassRoom | undefined,
  selection: BundleSelection,
): void {
  const wb = XLSX.utils.book_new();
  const s = db.settings;
  const clsList = targetClass ? [targetClass] : db.classes;
  const clsIds = new Set(clsList.map((c) => c.id));
  const students = db.students.filter((st) => clsIds.has(st.classId)).sort((a, b) => a.nama.localeCompare(b.nama));
  const isMerdeka = s.curriculumPreset === 'merdeka' || s.curriculumPreset === 'kemenag';

  const tocRows = [
    ['DOKUMEN SUPERVISI ADMINISTRASI GURU'],
    ['Satuan Pendidikan', s.profile.namaSekolah],
    ['Nama Guru', s.profile.namaGuru],
    ['NIP / NUPTK', s.profile.nipGuru],
    ['Tahun Ajaran / Semester', `${s.profile.tahunAjaran} / ${s.profile.semester}`],
    ['Cakupan Kelas', targetClass ? `${targetClass.nama} — ${targetClass.mapel}` : 'Semua Kelas'],
    [],
    ['Bagian', 'Status Termasuk'],
    ['Jadwal & Kalender Akademik', selection.jadwal ? 'Ya' : 'Tidak'],
    [`${s.labels.prota} & ${s.labels.promes}`, selection.protaPromes ? 'Ya' : 'Tidak'],
    ['Rekap Presensi & Jurnal KBM', selection.presensiJurnal ? 'Ya' : 'Tidak'],
    ['Leger Nilai & Deskripsi Rapor', selection.nilaiRapor ? 'Ya' : 'Tidak'],
    ['Analisis Ketuntasan Belajar', selection.analisis ? 'Ya' : 'Tidak'],
    ['Bank Soal & Kisi-Kisi', selection.soal ? 'Ya' : 'Tidak'],
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tocRows), 'Sampul_Daftar_Isi');

  if (selection.jadwal) {
    const cMap = new Map(db.classes.map((c) => [c.id, c]));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        db.schedules.map((sch, i) => ({
          No: i + 1,
          Hari: sch.day,
          'Jam Ke': sch.jamKe,
          Waktu: `${sch.mulai}-${sch.selesai}`,
          Kelas: cMap.get(sch.classId)?.nama || '-',
          Mapel: cMap.get(sch.classId)?.mapel || '-',
        })),
      ),
      'Jadwal',
    );
  }

  if (selection.protaPromes) {
    const objs = db.objectives.filter((o) => clsIds.has(o.classId));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        objs.map((o, i) => ({
          No: i + 1,
          Kode: o.kode,
          Elemen: o.elemen,
          Semester: o.semester,
          Tujuan: o.tujuanText,
          'Alokasi JP': o.alokasiJP,
          Asesmen: o.asesmen,
        })),
      ),
      'Prota',
    );
    XLSX.utils.book_append_sheet(
      wb,
      buildPromesMatrixSheet(objs, s.profile.semester, db.promesMappings || [], undefined, s),
      `Promes_${s.profile.semester}`,
    );
    const plans = db.lessonPlans.filter(
      (lp) => clsIds.has(lp.classId) || (lp.classIds || []).some((cid) => clsIds.has(cid)),
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        plans.map((lp, i) => ({
          No: i + 1,
          Judul: lp.judul,
          Pertemuan: lp.pertemuanKe,
          'Durasi (JP)': lp.durasiJP,
          Model: lp.learningModel || '-',
          Kategori: lp.type === 'kokurikuler' ? 'Kokurikuler' : 'Intrakurikuler',
          Status: lp.status || 'Draf',
        })),
      ),
      'Ringkasan_Modul_Ajar',
    );
  }

  if (selection.presensiJurnal) {
    const attFiltered = db.attendance.filter((a) => clsIds.has(a.classId));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        students.map((st, i) => {
          const c = { H: 0, S: 0, I: 0, A: 0 };
          attFiltered.forEach((a) => {
            const v = a.entries[st.id];
            if (v) c[v] += 1;
          });
          const t = c.H + c.S + c.I + c.A;
          return {
            No: i + 1,
            NIS: st.nis,
            Nama: st.nama,
            H: c.H,
            S: c.S,
            I: c.I,
            A: c.A,
            'Hadir (%)': t > 0 ? Math.round((c.H / t) * 100) : '',
          };
        }),
      ),
      'Rekap_Presensi',
    );
    const jrnFiltered = db.journals.filter((j) => clsIds.has(j.classId));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        jrnFiltered.map((j, i) => ({
          No: i + 1,
          Tanggal: j.tanggal,
          'Jam Ke': j.jamKe,
          Materi: j.materiRingkas,
          Kegiatan: j.kegiatan,
          Refleksi: j.kendalaRefleksi,
        })),
      ),
      'Jurnal_KBM',
    );
  }

  if (selection.nilaiRapor || selection.analisis) {
    const gMap = new Map(db.grades.filter((g) => clsIds.has(g.classId)).map((g) => [`${g.classId}-${g.studentId}`, g]));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        students.map((st, i) => {
          const g = gMap.get(`${st.classId}-${st.id}`);
          const cls = db.classes.find((c) => c.id === st.classId);
          const kktp = cls?.kktpOverride ?? s.kktp;
          const tpIds = getParallelObjectivesForClass(db.objectives, db.classes, cls, s.profile.semester).map((o) => o.id);
          const na = g ? computeFinalScore(g, s.weights, { mode: isMerdeka ? 'merdeka' : 'legacy', tpIds }) : null;
          if (isMerdeka) {
            return {
              No: i + 1,
              NIS: st.nis,
              Nama: st.nama,
              Kelas: cls?.nama || '-',
              [s.labels.ulanganHarian]: g?.formatif ?? '',
              [s.labels.ujianTengah]: g?.sts ?? '',
              [s.labels.ujianAkhir]: g?.sas ?? '',
              'Nilai Rapor': na ?? '',
              Status: getMasteryStatus(na, kktp, true),
              'Deskripsi Rapor': g?.deskripsiRapor ?? '',
            };
          }
          return {
            No: i + 1,
            NIS: st.nis,
            Nama: st.nama,
            Kelas: cls?.nama || '-',
            Tugas: g?.tugas ?? '',
            Praktik: g?.praktik ?? '',
            [s.labels.ulanganHarian]: g?.formatif ?? '',
            Sumatif: g?.sumatif ?? '',
            'Nilai Rapor': na ?? '',
            Predikat: getPredicateIntervalLabel(na, kktp, true),
            Status: getMasteryStatus(na, kktp, false),
            'Deskripsi Rapor': g?.deskripsiRapor ?? '',
          };
        }),
      ),
      'Leger_Nilai',
    );
  }

  if (selection.soal) {
    const qs = db.questions.filter((q) => clsIds.has(q.classId));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        qs.map((q, i) => ({
          No: i + 1,
          Jenis: q.examKind,
          Bentuk: q.type,
          Level: q.difficulty,
          Indikator: q.indikatorKisi,
          Pertanyaan: q.pertanyaan,
          Kunci: q.kunciJawaban,
          Skor: q.skor,
        })),
      ),
      'Bank_Soal',
    );
  }

  const label = targetClass ? targetClass.nama : 'Semua-Kelas';
  XLSX.writeFile(wb, `Bundel-Supervisi_${label}_${s.profile.semester}_${s.profile.tahunAjaran.replace(/\//g, '-')}.xlsx`);
}

export function exportSupervisionBundlePdf(
  db: AppDatabase,
  targetClass: ClassRoom | undefined,
  selection: BundleSelection,
  printOpts?: PrintOptions,
): void {
  const s = db.settings;
  const p = s.profile;
  const clsList = targetClass ? [targetClass] : db.classes;
  const clsIds = new Set(clsList.map((c) => c.id));
  const students = db.students.filter((st) => clsIds.has(st.classId)).sort((a, b) => a.nama.localeCompare(b.nama));
  const isMerdeka = s.curriculumPreset === 'merdeka' || s.curriculumPreset === 'kemenag';

  const sections: string[] = [];

  // Cover & Table of Contents
  const items = [
    { label: 'Jadwal Mengajar & Kalender Akademik', included: selection.jadwal, count: db.schedules.length },
    { label: `${s.labels.prota} & ${s.labels.promes}`, included: selection.protaPromes, count: db.objectives.filter((o) => clsIds.has(o.classId)).length },
    { label: 'Rekap Presensi & Jurnal KBM', included: selection.presensiJurnal, count: db.journals.filter((j) => clsIds.has(j.classId)).length },
    { label: 'Leger Nilai & Deskripsi Rapor', included: selection.nilaiRapor, count: students.length },
    { label: 'Analisis Ketuntasan Belajar', included: selection.analisis, count: students.length },
    { label: 'Kisi-Kisi & Bank Soal', included: selection.soal, count: db.questions.filter((q) => clsIds.has(q.classId)).length },
  ].filter((x) => x.included);

  sections.push(`<div style="text-align:center; padding: 36px 0 24px;">
    <p style="font-size:13px; letter-spacing:1.2px; text-transform:uppercase; margin:0 0 8px;">BUKU ADMINISTRASI &amp; SUPERVISI GURU MATA PELAJARAN</p>
    <p style="font-size:20px; font-weight:700; margin:0 0 8px;">${escapeHtml(targetClass ? `Kelas ${targetClass.nama} — ${targetClass.mapel}` : 'Seluruh Kelas Diampu')}</p>
    <p style="font-size:12px; color:#52525b; margin:0;">Tahun Ajaran ${escapeHtml(p.tahunAjaran)} · Semester ${escapeHtml(p.semester)}</p>
  </div>
  <table style="max-width:480px; margin: 18px auto;">
    <tbody>
      <tr><td style="width:180px;font-weight:700;background:#f4f4f5">Satuan Pendidikan</td><td>${escapeHtml(p.namaSekolah || '-')}</td></tr>
      <tr><td style="font-weight:700;background:#f4f4f5">Nama Guru</td><td>${escapeHtml(p.namaGuru || '-')}</td></tr>
      <tr><td style="font-weight:700;background:#f4f4f5">NIP / NUPTK</td><td>${escapeHtml(p.nipGuru || '-')}</td></tr>
      <tr><td style="font-weight:700;background:#f4f4f5">Kurikulum</td><td>${isMerdeka ? 'Kurikulum Merdeka / Kemenag' : 'Kurikulum 2013 (K-13)'}</td></tr>
    </tbody>
  </table>
  <p class="section-title" style="margin-top:26px;">Daftar Isi Bundel Supervisi</p>
  <table>
    <thead><tr><th class="center" style="width:36px">No</th><th>Dokumen</th><th class="center" style="width:90px">Jumlah Data</th><th class="center" style="width:80px">Ceklis</th></tr></thead>
    <tbody>
      ${items.map((it, i) => `<tr><td class="center">${i + 1}</td><td>${escapeHtml(it.label)}</td><td class="center">${it.count}</td><td class="center">✓</td></tr>`).join('')}
    </tbody>
  </table>`);

  if (selection.jadwal) {
    const cMap = new Map(db.classes.map((c) => [c.id, c]));
    sections.push(`<div class="page-break"></div><p class="section-title">A. Jadwal Mengajar</p>
    <table><thead><tr><th>Hari</th><th>Jam</th><th>Waktu</th><th>Kelas</th><th>Mapel</th></tr></thead><tbody>
    ${db.schedules.map((sch) => `<tr><td>${escapeHtml(sch.day)}</td><td class="center">${escapeHtml(sch.jamKe)}</td><td class="center">${escapeHtml(sch.mulai)}–${escapeHtml(sch.selesai)}</td><td>${escapeHtml(cMap.get(sch.classId)?.nama || '-')}</td><td>${escapeHtml(cMap.get(sch.classId)?.mapel || '-')}</td></tr>`).join('') || '<tr><td colspan="5" class="center">Kosong</td></tr>'}
    </tbody></table>`);
  }

  if (selection.protaPromes) {
    const objs = db.objectives.filter((o) => clsIds.has(o.classId));
    const sem = p.semester;
    const months = getSemesterMonths(sem);
    const semObjs = objs.filter((o) => o.semester === sem);
    const cellMap = new Map<string, number>();
    (db.promesMappings || []).forEach((m) => {
      if (m.semester === sem) cellMap.set(`${m.tpId}-${m.month}-${m.weekNumber}`, m.jpCount);
    });
    const promesRowsHtml = semObjs
      .map((o) => {
        let dist = 0;
        const cells = months
          .flatMap((m) => {
            const wc = getWeeksCountForMonth(m, p.tahunAjaran);
            return [1, 2, 3, 4, 5].map((w) => {
              if (w > wc) return `<td style="background:#f4f4f5;color:#d4d4d8;text-align:center;font-size:7px;padding:1px;">—</td>`;
              const jp = cellMap.get(`${o.id}-${m}-${w}`) || 0;
              dist += jp;
              return `<td style="text-align:center;font-size:7px;padding:1px;${jp > 0 ? 'background:#ccfbf1;font-weight:700;' : ''}">${jp > 0 ? jp : ''}</td>`;
            });
          })
          .join('');
        return `<tr><td style="font-size:8px;white-space:nowrap"><strong>${escapeHtml(o.kode)}</strong></td><td class="num" style="font-size:8px">${dist}/${o.alokasiJP}</td>${cells}</tr>`;
      })
      .join('');
    const plans = db.lessonPlans.filter(
      (lp) => clsIds.has(lp.classId) || (lp.classIds || []).some((cid) => clsIds.has(cid)),
    );
    sections.push(`<div class="page-break"></div><p class="section-title">B. Program Tahunan (${escapeHtml(s.labels.prota)})</p>
    <table><thead><tr><th>Kode</th><th>Semester</th><th>Elemen</th><th>${escapeHtml(s.labels.tujuan)}</th><th class="num">JP</th></tr></thead><tbody>
    ${objs.map((o) => `<tr><td>${escapeHtml(o.kode)}</td><td class="center">${escapeHtml(o.semester)}</td><td>${escapeHtml(o.elemen)}</td><td>${escapeHtml(o.tujuanText)}</td><td class="num">${o.alokasiJP}</td></tr>`).join('') || '<tr><td colspan="5" class="center">Kosong</td></tr>'}
    </tbody></table>
    ${
      semObjs.length > 0
        ? `<p class="section-title" style="margin-top:16px">Matriks ${escapeHtml(s.labels.promes)} (${sem})</p>
        <table style="font-size:7.5px"><thead>
          <tr><th rowspan="2">Kode</th><th rowspan="2">Dist/JP</th>${months.map((m) => `<th colspan="5" class="center" style="padding:2px">${getShortMonthLabel(m)}</th>`).join('')}</tr>
          <tr>${months.map(() => [1, 2, 3, 4, 5].map((w) => `<th class="center" style="padding:1px">${w}</th>`).join('')).join('')}</tr>
        </thead><tbody>${promesRowsHtml}</tbody></table>`
        : ''
    }
    <p class="section-title" style="margin-top:16px">Ringkasan ${escapeHtml(s.labels.modulAjar)} (${plans.length} dokumen)</p>
    <table><thead><tr><th class="center" style="width:32px">No</th><th>Judul</th><th class="center">Pert.</th><th class="num">JP</th><th>Model</th><th class="center">Status</th></tr></thead><tbody>
    ${plans.map((lp, i) => `<tr><td class="center">${i + 1}</td><td>${escapeHtml(lp.judul)}</td><td class="center">${escapeHtml(lp.pertemuanKe)}</td><td class="num">${lp.durasiJP}</td><td>${escapeHtml(lp.learningModel || '-')}</td><td class="center">${escapeHtml(lp.status || 'Draf')}</td></tr>`).join('') || '<tr><td colspan="6" class="center">Belum ada Modul Ajar.</td></tr>'}
    </tbody></table>`);
  }

  if (selection.presensiJurnal) {
    const jrns = db.journals.filter((j) => clsIds.has(j.classId));
    sections.push(`<div class="page-break"></div><p class="section-title">C. Jurnal Mengajar</p>
    <table><thead><tr><th>Tanggal</th><th>Jam</th><th>Materi</th><th>Kegiatan</th><th>Status</th></tr></thead><tbody>
    ${jrns.map((j) => `<tr><td>${formatTanggalID(j.tanggal)}</td><td class="center">${escapeHtml(j.jamKe)}</td><td>${escapeHtml(j.materiRingkas)}</td><td>${escapeHtml(j.kegiatan || '-')}</td><td class="center">${escapeHtml(j.keterlaksanaan || 'Tuntas')}</td></tr>`).join('') || '<tr><td colspan="5" class="center">Kosong</td></tr>'}
    </tbody></table>`);
  }

  if (selection.nilaiRapor || selection.analisis) {
    const gMap = new Map(db.grades.filter((g) => clsIds.has(g.classId)).map((g) => [`${g.classId}-${g.studentId}`, g]));
    sections.push(`<div class="page-break"></div><p class="section-title">D. Leger Nilai &amp; Status Ketuntasan</p>
    ${
      isMerdeka
        ? `<table><thead><tr><th class="center">No</th><th>Nama Siswa</th><th class="num">${escapeHtml(s.labels.ulanganHarian)}</th><th class="num">${escapeHtml(s.labels.ujianTengah)}</th><th class="num">${escapeHtml(s.labels.ujianAkhir)}</th><th class="num">Nilai Rapor</th><th>Status</th></tr></thead><tbody>
    ${students.map((st, i) => {
      const g = gMap.get(`${st.classId}-${st.id}`);
      const cls = db.classes.find((c) => c.id === st.classId);
      const kktp = cls?.kktpOverride ?? s.kktp;
      const tpIds = getParallelObjectivesForClass(db.objectives, db.classes, cls, s.profile.semester).map((o) => o.id);
      const na = g ? computeFinalScore(g, s.weights, { mode: 'merdeka', tpIds }) : null;
      return `<tr><td class="center">${i + 1}</td><td>${escapeHtml(st.nama)}</td><td class="num">${g?.formatif ?? '-'}</td><td class="num">${g?.sts ?? '-'}</td><td class="num">${g?.sas ?? '-'}</td><td class="num"><strong>${na ?? '-'}</strong></td><td>${escapeHtml(getMasteryStatus(na, kktp, true))}</td></tr>`;
    }).join('') || '<tr><td colspan="7" class="center">Kosong</td></tr>'}
    </tbody></table>`
        : `<table><thead><tr><th class="center">No</th><th>Nama Siswa</th><th class="num">Tugas</th><th class="num">Praktik</th><th class="num">${escapeHtml(s.labels.ulanganHarian)}</th><th class="num">Sumatif</th><th class="num">Rapor</th><th>Status</th></tr></thead><tbody>
    ${students.map((st, i) => {
      const g = gMap.get(`${st.classId}-${st.id}`);
      const cls = db.classes.find((c) => c.id === st.classId);
      const kktp = cls?.kktpOverride ?? s.kktp;
      const na = g ? computeFinalScore(g, s.weights, { mode: 'legacy' }) : null;
      return `<tr><td class="center">${i + 1}</td><td>${escapeHtml(st.nama)}</td><td class="num">${g?.tugas ?? '-'}</td><td class="num">${g?.praktik ?? '-'}</td><td class="num">${g?.formatif ?? '-'}</td><td class="num">${g?.sumatif ?? '-'}</td><td class="num"><strong>${na ?? '-'}</strong></td><td>${escapeHtml(getMasteryStatus(na, kktp, false))}</td></tr>`;
    }).join('') || '<tr><td colspan="8" class="center">Kosong</td></tr>'}
    </tbody></table>`
    }`);
  }

  if (selection.soal) {
    const qs = db.questions.filter((q) => clsIds.has(q.classId));
    sections.push(`<div class="page-break"></div><p class="section-title">E. Ringkasan Kisi-Kisi &amp; Bank Soal</p>
    <table><thead><tr><th class="center">No</th><th>Jenis</th><th>Bentuk</th><th>Level</th><th>Indikator</th><th class="num">Skor</th></tr></thead><tbody>
    ${qs.map((q, i) => `<tr><td class="center">${i + 1}</td><td>${escapeHtml(q.examKind)}</td><td>${escapeHtml(q.type)}</td><td class="center">${escapeHtml(q.difficulty)}</td><td>${escapeHtml(q.indikatorKisi || q.pertanyaan.slice(0, 60))}</td><td class="num">${q.skor}</td></tr>`).join('') || '<tr><td colspan="6" class="center">Kosong</td></tr>'}
    </tbody></table>`);
  }

  const html = buildKopAndSignatureHtml(s, '', '', sections.join('\n'), printOpts);
  downloadPrintableHtmlAsPdf(html, 'Bundel-Supervisi');
}
