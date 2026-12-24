import westMalayanLogo from '../assets/west-malayan-logo.jpg';
import { User, WeeklyReport } from '../types';

const DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export function formatIsoDateLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDateLocal(iso: string): Date {
  const datePart = String(iso || '').slice(0, 10);
  const [y, m, d] = datePart.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/** Returns the Sunday (YYYY-MM-DD) starting the Sunday–Saturday week containing `date`. */
export function getWeekStart(date: Date = new Date()): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
  const day = copy.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  copy.setDate(copy.getDate() - day);
  return formatIsoDateLocal(copy);
}

/** Normalizes any YYYY-MM-DD date string to the calendar Sunday starting its Sun–Sat week. */
export function normalizeWeekStart(isoDate: string): string {
  return getWeekStart(parseIsoDateLocal(isoDate));
}

/** Returns the Saturday (YYYY-MM-DD) ending the Sunday–Saturday week containing `isoDate`. */
export function getWeekEnd(isoDate: string): string {
  const sunday = parseIsoDateLocal(normalizeWeekStart(isoDate));
  sunday.setDate(sunday.getDate() + 6);
  return formatIsoDateLocal(sunday);
}

export function shiftWeek(isoDate: string, deltaWeeks: number): string {
  const sunday = parseIsoDateLocal(normalizeWeekStart(isoDate));
  sunday.setDate(sunday.getDate() + deltaWeeks * 7);
  return formatIsoDateLocal(sunday);
}

/** Calendar week number for Sunday–Saturday weeks (Week 1 contains Jan 1). */
export function getWeekNumber(isoDate: string): number {
  const sundayIso = normalizeWeekStart(isoDate);
  const start = parseIsoDateLocal(sundayIso);
  const end = parseIsoDateLocal(getWeekEnd(sundayIso));
  const year = end.getFullYear();
  const jan1 = new Date(year, 0, 1, 12, 0, 0, 0);
  const week1Sunday = new Date(year, 0, 1 - jan1.getDay(), 12, 0, 0, 0);
  const utcStart = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate());
  const utcWeek1 = Date.UTC(
    week1Sunday.getFullYear(),
    week1Sunday.getMonth(),
    week1Sunday.getDate()
  );
  return Math.round((utcStart - utcWeek1) / (7 * 86400000)) + 1;
}

export function formatWeekRange(isoDate: string, includeDays = true): string {
  const sundayIso = normalizeWeekStart(isoDate);
  const start = parseIsoDateLocal(sundayIso);
  const end = parseIsoDateLocal(getWeekEnd(sundayIso));
  const startPrefix = includeDays ? `${DAYS_SHORT[start.getDay()]} ` : '';
  const endPrefix = includeDays ? `${DAYS_SHORT[end.getDay()]} ` : '';
  const startStr = `${startPrefix}${start.getDate()} ${MONTHS_SHORT[start.getMonth()]}`;
  const endStr = `${endPrefix}${end.getDate()} ${MONTHS_SHORT[end.getMonth()]}`;
  if (start.getFullYear() !== end.getFullYear()) {
    return `${startStr} ${start.getFullYear()} – ${endStr} ${end.getFullYear()}`;
  }
  return `${startStr} – ${endStr} ${end.getFullYear()}`;
}

export function getRelativeWeekTag(isoDate: string): string | null {
  const normalized = normalizeWeekStart(isoDate);
  const current = getWeekStart(new Date());
  if (normalized === current) return 'This Week';
  if (normalized === shiftWeek(current, -1)) return 'Last Week';
  if (normalized === shiftWeek(current, 1)) return 'Next Week';
  return null;
}

export function formatShortDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.getDate();
  const month = MONTHS_SHORT[d.getMonth()];
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `${day} ${month}, ${time}`;
}

export function createTaskTableNode() {
  return {
    type: 'table',
    content: [
      {
        type: 'tableRow',
        content: [
          { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Date' }] }] },
          { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Task / Activity' }] }] },
          { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Status' }] }] },
          { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Remarks' }] }] },
        ],
      },
      {
        type: 'tableRow',
        content: [
          { type: 'tableCell', content: [{ type: 'paragraph' }] },
          { type: 'tableCell', content: [{ type: 'paragraph' }] },
          { type: 'tableCell', content: [{ type: 'paragraph' }] },
          { type: 'tableCell', content: [{ type: 'paragraph' }] },
        ],
      },
      {
        type: 'tableRow',
        content: [
          { type: 'tableCell', content: [{ type: 'paragraph' }] },
          { type: 'tableCell', content: [{ type: 'paragraph' }] },
          { type: 'tableCell', content: [{ type: 'paragraph' }] },
          { type: 'tableCell', content: [{ type: 'paragraph' }] },
        ],
      },
    ],
  };
}

export function createDefaultReportTemplate(): {
  json: Record<string, unknown>;
  html: string;
} {
  const json: Record<string, unknown> = {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Completed Work' }],
      },
      createTaskTableNode(),
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'In Progress' }],
      },
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph' }] },
        ],
      },
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Issues / Support Needed' }],
      },
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph' }] },
        ],
      },
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Next Week Plan' }],
      },
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph' }] },
        ],
      },
    ],
  };

  const html = [
    '<h2>Completed Work</h2>',
    '<table><tbody>',
    '<tr><th><p>Date</p></th><th><p>Task / Activity</p></th><th><p>Status</p></th><th><p>Remarks</p></th></tr>',
    '<tr><td><p></p></td><td><p></p></td><td><p></p></td><td><p></p></td></tr>',
    '<tr><td><p></p></td><td><p></p></td><td><p></p></td><td><p></p></td></tr>',
    '</tbody></table>',
    '<h2>In Progress</h2>',
    '<ul><li><p></p></li></ul>',
    '<h2>Issues / Support Needed</h2>',
    '<ul><li><p></p></li></ul>',
    '<h2>Next Week Plan</h2>',
    '<ul><li><p></p></li></ul>',
  ].join('');

  return { json, html };
}

function escapeHtml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface PrintableReportEntry {
  user: Pick<User, 'name' | 'department' | 'role' | 'role_label'>;
  report: Pick<WeeklyReport, 'week_start' | 'status' | 'content_html' | 'updated_at' | 'submitted_at'>;
}

export function printWeeklyReports(
  entries: PrintableReportEntry[],
  documentTitle: string
): void {
  if (!entries.length) return;

  const logoUrl = new URL(westMalayanLogo, window.location.href).href;

  const pagesHtml = entries
    .map(({ user, report }, idx) => {
      const sundayIso = normalizeWeekStart(report.week_start);
      const weekNum = getWeekNumber(sundayIso);
      const weekRange = formatWeekRange(sundayIso, true);
      const statusLabel = report.status === 'submitted' ? 'Submitted' : 'Draft';
      const updatedLabel = formatShortDateTime(report.submitted_at || report.updated_at);
      const isLast = idx === entries.length - 1;

      return `
        <article class="print-sheet ${isLast ? 'is-last' : ''}">
          <header class="sheet-header">
            <div class="sheet-brand">
              <img src="${escapeHtml(logoUrl)}" alt="West Malayan" class="sheet-logo" />
              <div>
                <div class="sheet-company">WEST MALAYAN</div>
                <h1 class="sheet-title">Weekly Work Report</h1>
              </div>
            </div>
            <div class="sheet-week-box">
              <div class="sheet-week-num">Week ${weekNum}</div>
              <div class="sheet-week-range">${escapeHtml(weekRange)}</div>
            </div>
          </header>

          <section class="sheet-meta">
            <div class="meta-item">
              <span class="meta-label">Name</span>
              <span class="meta-value">${escapeHtml(user.name)}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">Department</span>
              <span class="meta-value">${escapeHtml(user.department || '-')}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">Role</span>
              <span class="meta-value">${escapeHtml(user.role_label || user.role)}</span>
            </div>
            <div class="meta-item">
              <span class="meta-label">Status</span>
              <span class="meta-value">
                <span class="status-pill status-${report.status}">${statusLabel}</span>
                ${updatedLabel ? `<span class="meta-date">${escapeHtml(updatedLabel)}</span>` : ''}
              </span>
            </div>
          </section>

          <main class="sheet-body">
            ${report.content_html || '<p></p>'}
          </main>
        </article>
      `;
    })
    .join('\n');

  const htmlDoc = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(documentTitle)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 15mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    body {
      margin: 0;
      padding: 0;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #14260f;
      font-size: 10.5pt;
      line-height: 1.5;
      background: #ffffff;
    }

    .print-sheet {
      page-break-after: always;
      break-after: page;
    }

    .print-sheet.is-last {
      page-break-after: auto;
      break-after: auto;
    }

    .sheet-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 12px;
      border-bottom: 2.5px solid #193116;
      margin-bottom: 12px;
    }

    .sheet-brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .sheet-logo {
      width: 42px;
      height: 42px;
      object-fit: contain;
      border-radius: 6px;
      border: 1px solid rgba(25, 49, 22, 0.16);
      padding: 2px;
      background: #ffffff;
    }

    .sheet-company {
      font-size: 8pt;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: #bf944b;
      line-height: 1.2;
    }

    .sheet-title {
      margin: 2px 0 0;
      font-size: 16pt;
      font-weight: 800;
      color: #193116;
      letter-spacing: -0.02em;
      line-height: 1.15;
    }

    .sheet-week-box {
      text-align: right;
    }

    .sheet-week-num {
      display: inline-block;
      font-size: 8.5pt;
      font-weight: 800;
      color: #193116;
      background: #f3efe3;
      border: 1px solid #bf944b;
      border-radius: 999px;
      padding: 2px 10px;
      margin-bottom: 3px;
    }

    .sheet-week-range {
      font-size: 9.5pt;
      font-weight: 700;
      color: #2c3a24;
    }

    .sheet-meta {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      padding: 9px 12px;
      background: #f7f4ea;
      border: 1px solid rgba(25, 49, 22, 0.14);
      border-radius: 8px;
      margin-bottom: 16px;
    }

    .meta-item {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .meta-label {
      font-size: 7.5pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #5f6b55;
    }

    .meta-value {
      font-size: 9.5pt;
      font-weight: 700;
      color: #14260f;
      word-break: break-word;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
    }

    .meta-date {
      font-size: 7.5pt;
      font-weight: 600;
      color: #5f6b55;
    }

    .status-pill {
      display: inline-block;
      padding: 1px 7px;
      border-radius: 999px;
      font-size: 8pt;
      font-weight: 700;
    }

    .status-submitted {
      background: rgba(25, 49, 22, 0.12);
      color: #193116;
    }

    .status-draft {
      background: rgba(191, 148, 75, 0.22);
      color: #7c5b1e;
    }

    .sheet-body h1,
    .sheet-body h2,
    .sheet-body h3 {
      color: #193116;
      margin: 14px 0 6px;
      break-after: avoid;
      page-break-after: avoid;
    }

    .sheet-body h2 {
      font-size: 11.5pt;
      font-weight: 800;
      padding-bottom: 4px;
      border-bottom: 1.5px solid rgba(191, 148, 75, 0.55);
    }

    .sheet-body h3 {
      font-size: 10.5pt;
      font-weight: 700;
    }

    .sheet-body p {
      margin: 0 0 6px;
    }

    .sheet-body ul,
    .sheet-body ol {
      margin: 4px 0 10px;
      padding-left: 20px;
    }

    .sheet-body li {
      margin-bottom: 3px;
    }

    .sheet-body ul[data-type="taskList"] {
      list-style: none;
      padding-left: 2px;
    }

    .sheet-body ul[data-type="taskList"] li {
      display: flex;
      align-items: flex-start;
      gap: 7px;
    }

    .sheet-body ul[data-type="taskList"] li > label {
      margin-top: 2px;
      flex-shrink: 0;
    }

    .sheet-body ul[data-type="taskList"] li > div {
      flex: 1;
    }

    .sheet-body table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 14px;
      font-size: 9.5pt;
      table-layout: auto;
    }

    .sheet-body thead {
      display: table-header-group;
    }

    .sheet-body tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .sheet-body th,
    .sheet-body td {
      border: 1px solid rgba(25, 49, 22, 0.24);
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
      word-break: break-word;
    }

    .sheet-body th {
      background: #193116;
      color: #f7f4ea;
      font-weight: 700;
      font-size: 9pt;
    }

    .sheet-body th p,
    .sheet-body td p {
      margin: 0;
    }

    .sheet-body mark {
      background: #fde6a8;
      color: inherit;
      padding: 0 2px;
      border-radius: 2px;
    }

    .sheet-body blockquote {
      margin: 8px 0;
      padding: 4px 12px;
      border-left: 3px solid #bf944b;
      color: #2c3a24;
      background: #f9f7f0;
    }

    .sheet-body hr {
      border: none;
      border-top: 1px solid rgba(25, 49, 22, 0.2);
      margin: 12px 0;
    }
  </style>
</head>
<body>
  ${pagesHtml}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = iframe.contentDocument || win?.document;
  if (!win || !doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(htmlDoc);
  doc.close();

  // Promote leading header rows into <thead> so multi-page tables repeat headers cleanly
  doc.querySelectorAll('.sheet-body table').forEach((table) => {
    if (table.querySelector('thead')) return;
    const firstRow = table.querySelector('tr');
    if (!firstRow) return;
    const cells = Array.from(firstRow.children);
    if (cells.length > 0 && cells.every((cell) => cell.tagName === 'TH')) {
      const thead = doc.createElement('thead');
      thead.appendChild(firstRow);
      table.insertBefore(thead, table.firstChild);
    }
  });

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 500);
  };

  const triggerPrint = () => {
    try {
      win.focus();
      win.onafterprint = cleanup;
      win.print();
    } catch (err) {
      console.error('Print failed:', err);
      cleanup();
    }
  };

  // Wait briefly for logo image inside iframe to load before printing
  const imgs = Array.from(doc.images);
  if (imgs.length === 0) {
    window.setTimeout(triggerPrint, 80);
  } else {
    let loaded = 0;
    let triggered = false;
    const done = () => {
      if (triggered) return;
      loaded += 1;
      if (loaded >= imgs.length) {
        triggered = true;
        window.setTimeout(triggerPrint, 80);
      }
    };
    imgs.forEach((img) => {
      if (img.complete) {
        done();
      } else {
        img.onload = done;
        img.onerror = done;
      }
    });
    window.setTimeout(() => {
      if (!triggered) {
        triggered = true;
        triggerPrint();
      }
    }, 700);
  }
}
