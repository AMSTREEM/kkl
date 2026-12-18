import React, { useCallback, useMemo, useState } from 'react';
import { CalendarPlus, Check, Mail, Phone, Plus, Search, Trash2, Users } from 'lucide-react';
import { TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { HeroMetricsRow, SlideOverDrawer, ViewHeader } from './DesignSystem';
import { PersonalCrmOrbitalRadar } from './PrecisionInstruments';

interface PersonalCRMViewProps {
  contacts: VaultEntry[];
  onAddContact: (entry: VaultEntry) => void;
  onUpdateContact: (id: string, patch: Partial<VaultEntry>) => void;
  onDeleteContact: (id: string) => void;
  onAddTask: (task: TaskItem) => void;
}

type CadenceFilter = 'all' | 'overdue' | 'upcoming' | 'inner';

export const PersonalCRMView: React.FC<PersonalCRMViewProps> = ({
  contacts,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onAddTask,
}) => {
  const today = useMemo(() => toLocalIsoDate(), []);
  const [search, setSearch] = useState('');
  const [cadenceFilter, setCadenceFilter] = useState<CadenceFilter>('all');
  const [viewMode, setViewMode] = useState<'directory' | 'radar'>('directory');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // New person form
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [context, setContext] = useState('');
  const [tags, setTags] = useState('');
  const [lastContacted, setLastContacted] = useState('');
  const [followUp, setFollowUp] = useState('');

  const statusOf = useCallback(
    (c: VaultEntry): 'overdue' | 'upcoming' | 'inner' => {
      if (c.contactFollowUpDate && c.contactFollowUpDate <= today) return 'overdue';
      if (c.contactFollowUpDate && c.contactFollowUpDate > today) return 'upcoming';
      return 'inner';
    },
    [today],
  );

  const visible = useMemo(
    () =>
      contacts
        .filter((contact) => {
          if (cadenceFilter !== 'all' && statusOf(contact) !== cadenceFilter) return false;
          if (
            search.trim() &&
            ![
              contact.title,
              contact.contactOrganization,
              contact.contactRole,
              contact.body,
              ...(contact.contactTags ?? []),
            ]
              .join(' ')
              .toLowerCase()
              .includes(search.toLowerCase())
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) =>
          (a.contactFollowUpDate || '9999').localeCompare(b.contactFollowUpDate || '9999'),
        ),
    [cadenceFilter, contacts, search, statusOf],
  );

  const dueCount = contacts.filter(
    (c) => c.contactFollowUpDate && c.contactFollowUpDate <= today,
  ).length;
  const upcomingCount = contacts.filter(
    (c) => c.contactFollowUpDate && c.contactFollowUpDate > today,
  ).length;
  const innerCount = contacts.length - dueCount - upcomingCount;

  const selected = useMemo(
    () => contacts.find((c) => c.id === selectedId) ?? null,
    [contacts, selectedId],
  );

  const resetForm = () => {
    setName('');
    setOrganization('');
    setRole('');
    setEmail('');
    setPhone('');
    setContext('');
    setTags('');
    setLastContacted('');
    setFollowUp('');
    setCreateOpen(false);
  };

  const saveContact = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    onAddContact({
      id: makeSafeId('contact'),
      kind: 'contact',
      title: cleanName,
      body: context.trim(),
      topic: 'Personal CRM',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: today,
      contactOrganization: organization.trim(),
      contactRole: role.trim(),
      contactEmail: email.trim(),
      contactPhone: phone.trim(),
      contactLastContacted: lastContacted,
      contactFollowUpDate: followUp,
      contactTags: tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    });
    resetForm();
  };

  const createFollowUp = useCallback(
    (contact: VaultEntry) => {
      const dueDate = contact.contactFollowUpDate || today;
      onAddTask({
        id: makeSafeId('task'),
        title: `Follow up with ${contact.title}`,
        domain: 'life',
        status: 'todo',
        priority: 'normal',
        dueDate,
        areaId: 'relationships',
        isExam: false,
      });
      onUpdateContact(contact.id, { contactFollowUpDate: '' });
    },
    [onAddTask, onUpdateContact, today],
  );

  const markContactedToday = useCallback(
    (contact: VaultEntry) => {
      onUpdateContact(contact.id, { contactLastContacted: today, contactFollowUpDate: '' });
    },
    [onUpdateContact, today],
  );

  const initialsOf = (full: string) => {
    const parts = full.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
  };

  return (
    <div className="oryn-module oryn-module--contacts space-y-6">
      <ViewHeader
        entity="life"
        icon={<Users className="h-5 w-5" strokeWidth={1.6} />}
        title="Contacts"
        subtitle="Personal CRM cadence table, interaction history, and scheduled follow-ups."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                aria-label="Search personal contacts"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search contacts..."
                className="ui-input h-7 w-44 pl-8 pr-2.5 text-[12px]"
              />
            </div>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} /> Add Person
            </button>
          </div>
        }
      />

      <HeroMetricsRow
        items={[
          { label: 'Total People', value: contacts.length },
          { label: 'Due / Overdue', value: dueCount },
          { label: 'Scheduled', value: upcomingCount },
          { label: 'Active / Steady', value: innerCount },
        ]}
      />

      {/* Cadence Filter Strip & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3">
        <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'overdue', label: 'Due / Overdue' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'inner', label: 'Steady' },
            ] as Array<{ id: CadenceFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCadenceFilter(tab.id)}
              className={`h-6 rounded-[3px] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] cursor-pointer ${
                cadenceFilter === tab.id
                  ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
            {visible.length} shown
          </span>
          <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5">
            {(
              [
                { id: 'directory', label: 'Directory' },
                { id: 'radar', label: 'Orbital' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setViewMode(mode.id)}
                className={`h-6 rounded-[3px] px-2.5 font-mono text-[10px] uppercase tracking-[0.06em] cursor-pointer ${
                  viewMode === mode.id
                    ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div key={viewMode} className="oryn-view-enter">
        {viewMode === 'radar' ? (
          <PersonalCrmOrbitalRadar
            contacts={visible}
            todayIso={today}
            onMarkContactedToday={markContactedToday}
            onScheduleFollowUp={(c) => setSelectedId(c.id)}
            onSelectContact={setSelectedId}
          />
        ) : (
          <section
            aria-label="Relationship cadence directory"
            className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
          >
            {visible.length === 0 ? (
              <div className="p-10 text-center text-[13px] text-[var(--text-muted)]">
                No contacts match this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-sunken)]">
                  <th className="py-2 pl-5 pr-3 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Person
                  </th>
                  <th className="px-3 py-2 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Status
                  </th>
                  <th className="px-3 py-2 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Last Touchpoint
                  </th>
                  <th className="px-3 py-2 text-left font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Follow-Up
                  </th>
                  <th className="py-2 pr-5 text-right font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="oryn-stagger-rows divide-y divide-[var(--border-subtle)]">
                {visible.map((contact, idx) => {
                  const st = statusOf(contact);
                  return (
                    <tr
                      key={contact.id}
                      onClick={() => setSelectedId(contact.id)}
                      style={{ '--index': idx } as React.CSSProperties}
                      className="group hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <td className="py-2.5 pl-5 pr-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] font-mono text-[10.5px] font-semibold text-[var(--text-primary)]">
                            {initialsOf(contact.title)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                              {contact.title}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-muted)]">
                              {[contact.contactRole, contact.contactOrganization]
                                .filter(Boolean)
                                .join(' · ') || 'Personal'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[10.5px] uppercase">
                        <span
                          className={
                            st === 'overdue'
                              ? 'text-[var(--semantic-danger)]'
                              : st === 'upcoming'
                                ? 'text-[var(--text-primary)]'
                                : 'text-[var(--text-muted)]'
                          }
                        >
                          {st === 'overdue' ? 'Due' : st === 'upcoming' ? 'Scheduled' : 'Steady'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                        {contact.contactLastContacted || '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                        {contact.contactFollowUpDate || '—'}
                      </td>
                      <td
                        className="py-2.5 pr-5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => markContactedToday(contact)}
                            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-2 text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-active)] cursor-pointer whitespace-nowrap"
                          >
                            <Check className="h-3 w-3" /> Touchpoint
                          </button>
                          <button
                            type="button"
                            onClick={() => createFollowUp(contact)}
                            className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-subtle)] px-2 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer whitespace-nowrap"
                          >
                            <CalendarPlus className="h-3 w-3" /> Task
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
        )}
      </div>

      {/* Contact Context & Editor Drawer */}
      <SlideOverDrawer
        open={Boolean(selected)}
        onClose={() => setSelectedId(null)}
        title={selected?.title ?? 'Contact'}
        subtitle={
          selected
            ? [selected.contactRole, selected.contactOrganization].filter(Boolean).join(' · ') ||
              'PERSONAL CRM'
            : undefined
        }
        footer={
          selected ? (
            <button
              type="button"
              onClick={() => {
                onDeleteContact(selected.id);
                setSelectedId(null);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--border-default)] px-3 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Contact
            </button>
          ) : null
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Organization
                </span>
                <input
                  value={selected.contactOrganization ?? ''}
                  onChange={(e) =>
                    onUpdateContact(selected.id, { contactOrganization: e.target.value })
                  }
                  className="ui-input w-full px-3 py-1.5 text-[12.5px]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Role
                </span>
                <input
                  value={selected.contactRole ?? ''}
                  onChange={(e) => onUpdateContact(selected.id, { contactRole: e.target.value })}
                  className="ui-input w-full px-3 py-1.5 text-[12.5px]"
                />
              </label>
            </div>

            <div className="space-y-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-3.5 text-[12px]">
              {selected.contactEmail && (
                <p className="flex items-center gap-2 text-[var(--text-primary)]">
                  <Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span className="break-all">{selected.contactEmail}</span>
                </p>
              )}
              {selected.contactPhone && (
                <p className="flex items-center gap-2 font-mono tabular-nums text-[var(--text-primary)]">
                  <Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>{selected.contactPhone}</span>
                </p>
              )}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Last Contacted
                  </span>
                  <input
                    type="date"
                    value={selected.contactLastContacted ?? ''}
                    onChange={(e) =>
                      onUpdateContact(selected.id, { contactLastContacted: e.target.value })
                    }
                    className="ui-input w-full px-2.5 py-1.5 font-mono text-[11.5px]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Follow-Up Date
                  </span>
                  <input
                    type="date"
                    value={selected.contactFollowUpDate ?? ''}
                    onChange={(e) =>
                      onUpdateContact(selected.id, { contactFollowUpDate: e.target.value })
                    }
                    className="ui-input w-full px-2.5 py-1.5 font-mono text-[11.5px]"
                  />
                </label>
              </div>
            </div>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Context Notes
              </span>
              <textarea
                rows={4}
                value={selected.body}
                onChange={(e) => onUpdateContact(selected.id, { body: e.target.value })}
                className="ui-input w-full p-3 text-[12.5px]"
              />
            </label>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => markContactedToday(selected)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[4px] border border-[var(--border-default)] text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" /> Log Today
              </button>
              <button
                type="button"
                onClick={() => createFollowUp(selected)}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[4px] bg-[var(--accent-primary)] text-[12px] font-medium text-[var(--text-on-accent)] cursor-pointer"
              >
                <CalendarPlus className="h-3.5 w-3.5" /> + Follow-Up Task
              </button>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Add Person Drawer */}
      <SlideOverDrawer
        open={createOpen}
        onClose={resetForm}
        title="Add Contact"
      >
        <form onSubmit={saveContact} className="space-y-3">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name *"
            className="ui-input w-full px-3 py-2 text-[13px]"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="Organization"
              className="ui-input px-3 py-2 text-[12.5px]"
            />
            <input
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="Role / relationship"
              className="ui-input px-3 py-2 text-[12.5px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="ui-input px-3 py-2 text-[12.5px]"
            />
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone"
              className="ui-input px-3 py-2 text-[12.5px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Last interaction
              <input
                type="date"
                value={lastContacted}
                onChange={(e) => setLastContacted(e.target.value)}
                className="ui-input w-full px-2.5 py-1.5 font-mono text-[12px]"
              />
            </label>
            <label className="space-y-1 font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Follow-up date
              <input
                type="date"
                value={followUp}
                onChange={(e) => setFollowUp(e.target.value)}
                className="ui-input w-full px-2.5 py-1.5 font-mono text-[12px]"
              />
            </label>
          </div>
          <input
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="Tags (comma separated)"
            className="ui-input w-full px-3 py-2 text-[12.5px]"
          />
          <textarea
            rows={3}
            value={context}
            onChange={(e) => setContext(e.target.value)}
            placeholder="Shared context, how you met, what matters to remember..."
            className="ui-input w-full px-3 py-2 text-[12.5px]"
          />
          <button
            type="submit"
            className="w-full h-9 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
          >
            Save Contact
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
};
