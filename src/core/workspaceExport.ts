import type {
  AgencyClient,
  HabitItem,
  OsCalendarEvent,
  ProjectOrGoal,
  StudentCourse,
  TaskItem,
  UserProfileData,
  VaultEntry,
} from '../types/os';

export interface WorkspaceExportBundleInput {
  exportedAtIso: string;
  profile: Pick<UserProfileData, 'displayName' | 'currencyCode'>;
  projects: ProjectOrGoal[];
  tasks: TaskItem[];
  habits: HabitItem[];
  vault: VaultEntry[];
  clients: AgencyClient[];
  events: OsCalendarEvent[];
  courses?: StudentCourse[];
}

function escapeCsvCell(raw: string | number | undefined | null): string {
  const str = raw === undefined || raw === null ? '' : String(raw);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildMarkdownWorkspaceExport(input: WorkspaceExportBundleInput): string {
  const dateLabel = input.exportedAtIso.slice(0, 10);
  const lines: string[] = [
    '---',
    `title: "FORMA Workspace Export"`,
    `owner: "${(input.profile.displayName || 'Builder').replace(/"/g, '\\"')}"`,
    `exported_at: "${input.exportedAtIso}"`,
    `date: "${dateLabel}"`,
    '---',
    '',
    `# FORMA Workspace Archive (${dateLabel})`,
    '',
  ];

  lines.push(`## Projects & Goals (${input.projects.length})`);
  if (input.projects.length === 0) {
    lines.push('_No projects recorded._');
  } else {
    for (const p of input.projects) {
      lines.push(`- **${p.title}** (${p.status} · ${p.quarter}${p.dueDate ? ` · due ${p.dueDate}` : ''})`);
      if (p.purpose) lines.push(`  - Purpose: ${p.purpose}`);
      for (const step of p.actionSteps ?? []) {
        lines.push(`  - [ ] ${step}`);
      }
    }
  }
  lines.push('');

  lines.push(`## Tasks (${input.tasks.length})`);
  if (input.tasks.length === 0) {
    lines.push('_No tasks recorded._');
  } else {
    for (const t of input.tasks) {
      const box = t.status === 'done' ? '[x]' : '[ ]';
      const meta = [t.priority, t.domain, t.dueDate || 'unscheduled'].join(' · ');
      lines.push(`- ${box} ${t.title} _(${meta})_`);
    }
  }
  lines.push('');

  lines.push(`## Habits & Consistency (${input.habits.length})`);
  if (input.habits.length === 0) {
    lines.push('_No habits recorded._');
  } else {
    for (const h of input.habits) {
      lines.push(
        `- **${h.title}** (${h.category} · ${h.completedDates.length} check-ins${h.cue ? ` · cue: ${h.cue}` : ''})`
      );
    }
  }
  lines.push('');

  lines.push(`## Knowledge Vault & Notes (${input.vault.length})`);
  if (input.vault.length === 0) {
    lines.push('_No vault notes recorded._');
  } else {
    for (const v of input.vault) {
      lines.push(`### ${v.title || 'Untitled Note'} (${v.kind} · ${v.topic || 'General'})`);
      if (v.body?.trim()) {
        lines.push(v.body.trim());
      }
      lines.push('');
    }
  }

  lines.push(`## Agency Clients & CRM (${input.clients.length})`);
  if (input.clients.length === 0) {
    lines.push('_No client records._');
  } else {
    for (const c of input.clients) {
      lines.push(
        `- **${c.company || c.name}** — ${c.name} (${c.stage} · ${input.profile.currencyCode} ${c.monthlyValue}/mo)${
          c.nextAction ? ` · Next: ${c.nextAction}${c.nextActionDate ? ` (${c.nextActionDate})` : ''}` : ''
        }`
      );
    }
  }
  lines.push('');

  lines.push(`## Calendar Events (${input.events.length})`);
  if (input.events.length === 0) {
    lines.push('_No calendar events recorded._');
  } else {
    for (const ev of input.events) {
      const timeLabel = ev.allDay ? 'All day' : `${ev.startTime || '--:--'}-${ev.endTime || '--:--'}`;
      lines.push(`- ${ev.date} · ${timeLabel} · **${ev.title}** (${ev.domain})`);
    }
  }
  lines.push('');

  return lines.join('\n');
}

export function buildCsvWorkspaceExport(input: WorkspaceExportBundleInput): string {
  const rows: string[][] = [
    ['Collection', 'ID', 'Title', 'StatusOrStage', 'PriorityOrKind', 'Date', 'ScheduleOrMeta', 'Details'],
  ];

  for (const p of input.projects) {
    rows.push([
      'project',
      p.id,
      p.title,
      p.status,
      p.kind,
      p.dueDate || '',
      p.quarter,
      p.purpose || (p.actionSteps ?? []).join(' | '),
    ]);
  }

  for (const t of input.tasks) {
    rows.push([
      'task',
      t.id,
      t.title,
      t.status,
      t.priority,
      t.dueDate || '',
      t.dueTime || t.domain,
      t.notes || '',
    ]);
  }

  for (const h of input.habits) {
    rows.push([
      'habit',
      h.id,
      h.title,
      h.polarity,
      h.category,
      h.trackingStartDate || '',
      `${h.completedDates.length}/${h.targetDaysPerMonth}`,
      h.cue || '',
    ]);
  }

  for (const v of input.vault) {
    rows.push([
      'vault',
      v.id,
      v.title,
      v.status,
      v.kind,
      v.createdDate || '',
      v.topic || '',
      v.body || '',
    ]);
  }

  for (const c of input.clients) {
    rows.push([
      'client',
      c.id,
      `${c.company} — ${c.name}`,
      c.stage,
      c.serviceType || '',
      c.nextActionDate || '',
      `${input.profile.currencyCode} ${c.monthlyValue}`,
      c.nextAction || '',
    ]);
  }

  for (const ev of input.events) {
    rows.push([
      'event',
      ev.id,
      ev.title,
      ev.kind,
      ev.domain,
      ev.date,
      ev.allDay ? 'All day' : `${ev.startTime}-${ev.endTime}`,
      ev.notes || '',
    ]);
  }

  for (const course of input.courses ?? []) {
    rows.push([
      'course',
      course.id,
      `${course.code} ${course.name}`,
      course.letterGrade || 'Active',
      course.semester,
      '',
      course.schedule || '',
      `${course.credits} credits`,
    ]);
  }

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}
