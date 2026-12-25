import type { UserLifeProfile } from '../types/os';
import { buildSeededTemplates } from '../core/lifeProfile';
import { toLocalIsoDate } from '../core/osEngine';
import type { WorkspaceApi } from './aiActionRunner';

export async function seedStarterTemplatesForProfile(
  os: WorkspaceApi,
  profile: UserLifeProfile
): Promise<string[]> {
  const existing = new Set(profile.seededTemplates || []);
  const candidates = buildSeededTemplates(profile)
    .filter((item) => !existing.has(item.key))
    .slice(0, 8);
  if (candidates.length === 0) return Array.from(existing);

  const todayIso = toLocalIsoDate();
  const addedKeys: string[] = [];

  for (const item of candidates) {
    let ok = false;
    switch (item.kind) {
      case 'habit':
        ok = await os.createHabit({
          title: item.title,
          category: item.category || 'Daily',
          polarity: 'good',
          targetDaysPerMonth: 20,
          completedDates: [],
          trackingStartDate: todayIso,
          missedDates: [],
          cue: item.cue || '',
        });
        break;
      case 'task':
        ok = await os.createTask({
          title: item.title,
          domain: 'life',
          status: 'todo',
          priority: item.priority || 'normal',
          dueDate: todayIso,
          areaId: item.areaId || 'personal_dev',
          projectId: '',
          isExam: false,
          notes: item.detail || '',
        });
        break;
      case 'project':
        ok = await os.createProject({
          kind: 'project',
          title: item.title,
          purpose: item.detail || '',
          successCriteria: '',
          domain: 'life',
          areaId: item.areaId || 'personal_dev',
          quarter: 'Q1',
          status: 'in_progress',
          actionSteps: [],
          dueDate: '',
        });
        break;
      case 'note': {
        const res = await os.createVaultEntry({
          kind: 'note',
          title: item.title,
          body: `# ${item.title}\n\n${item.detail || ''}`.trim(),
          topic: 'Starter',
          areaId: item.areaId || 'creative',
          favorite: false,
          status: 'active',
          createdDate: todayIso,
        });
        ok = res.ok;
        break;
      }
      case 'inbox': {
        const res = await os.createVaultEntry({
          kind: 'inbox',
          title: item.title,
          body: item.detail || '',
          topic: 'Inbox',
          areaId: item.areaId || 'knowledge',
          favorite: false,
          status: 'to_review',
          createdDate: todayIso,
        });
        ok = res.ok;
        break;
      }
      case 'contact': {
        const res = await os.createVaultEntry({
          kind: 'contact',
          title: item.title,
          body: item.detail || '',
          topic: 'People',
          areaId: item.areaId || 'relationships',
          favorite: false,
          status: 'active',
          createdDate: todayIso,
        });
        ok = res.ok;
        break;
      }
      case 'event':
        ok = await os.createEvent({
          title: item.title,
          notes: item.detail || '',
          kind: 'review',
          domain: 'life',
          date: todayIso,
          allDay: false,
          startTime: '09:00',
          endTime: '09:30',
        });
        break;
    }
    if (ok) addedKeys.push(item.key);
  }

  return Array.from(new Set([...Array.from(existing), ...addedKeys])).slice(0, 20);
}
