import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Flame,
  GraduationCap,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { GpaScale, StudentCourse, TaskItem } from '../types/os';
import { calculateGPA, makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { DEFAULT_PREFERENCES, WorkspacePreferences } from '../utils/preferences';
import { HeroMetricsRow, SlideOverDrawer, ViewHeader } from './DesignSystem';
import { FocusPomodoroWidget } from './FocusPomodoroWidget';
import { AnimatedSvgPath } from './MotionPrimitives';

interface StudentOsViewProps {
  courses: StudentCourse[];
  tasks: TaskItem[];
  gpaScale: GpaScale;
  studyStreak: number;
  preferences?: WorkspacePreferences;
  onChangeGpaScale: (scale: GpaScale) => void;
  onAddCourse: (course: StudentCourse) => void;
  onUpdateCourseGrade: (courseId: string, gradePoints: number, letterGrade: string) => void;
  onUpdateCourse: (courseId: string, patch: Partial<StudentCourse>) => void;
  onDeleteCourse: (courseId: string) => void;
  onAddTask: (task: TaskItem) => void;
  onUpdateTask: (taskId: string, patch: Partial<TaskItem>) => void;
  onToggleTask: (taskId: string) => void;
  onIncrementStudyStreak: () => void;
}

const GRADE_OPTIONS_4: { letter: string; points: number }[] = [
  { letter: 'A / 4.0', points: 4.0 },
  { letter: 'A- / 3.7', points: 3.7 },
  { letter: 'B+ / 3.3', points: 3.3 },
  { letter: 'B / 3.0', points: 3.0 },
  { letter: 'B- / 2.7', points: 2.7 },
  { letter: 'C+ / 2.3', points: 2.3 },
  { letter: 'C / 2.0', points: 2.0 },
];

export const StudentOsView: React.FC<StudentOsViewProps> = ({
  courses,
  tasks,
  gpaScale,
  studyStreak,
  preferences = DEFAULT_PREFERENCES,
  onChangeGpaScale,
  onAddCourse,
  onUpdateCourseGrade,
  onUpdateCourse,
  onDeleteCourse,
  onAddTask,
  onUpdateTask,
  onToggleTask,
  onIncrementStudyStreak,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(), []);
  const gpa = useMemo(() => calculateGPA(courses, gpaScale), [courses, gpaScale]);

  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [focusDrawerOpen, setFocusDrawerOpen] = useState(false);
  const [createCourseOpen, setCreateCourseOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [taskFilter, setTaskFilter] = useState<'open' | 'exams' | 'overdue' | 'all'>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetGradeByCourse, setTargetGradeByCourse] = useState<Record<string, number>>({});
  const [hoveredCourseIdx, setHoveredCourseIdx] = useState<number | null>(null);

  // New Course form
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [instructor, setInstructor] = useState('');
  const [schedule, setSchedule] = useState('Mon / Wed · 11:00 AM');
  const [credits, setCredits] = useState('3');
  const [gradePoints, setGradePoints] = useState('4.0');
  const [courseErr, setCourseErr] = useState('');

  // New Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCourseId, setTaskCourseId] = useState(courses[0]?.id ?? '');
  const [taskDue, setTaskDue] = useState(todayIso);
  const [isExam, setIsExam] = useState(false);

  // Edit Task state inside drawer
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskDue, setEditTaskDue] = useState(todayIso);
  const [editTaskCourseId, setEditTaskCourseId] = useState('');

  const studentTasks = useMemo(() => tasks.filter((t) => t.domain === 'student'), [tasks]);
  const openStudentTasks = useMemo(
    () => studentTasks.filter((t) => t.status !== 'done'),
    [studentTasks],
  );
  const overdueStudentTasks = useMemo(
    () => openStudentTasks.filter((t) => t.dueDate < todayIso),
    [openStudentTasks, todayIso],
  );

  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentTasks.filter((t) => {
      if (taskFilter === 'open' && t.status === 'done') return false;
      if (taskFilter === 'exams' && (!t.isExam || t.status === 'done')) return false;
      if (taskFilter === 'overdue' && (t.status === 'done' || t.dueDate >= todayIso)) return false;
      if (q) {
        const course = courses.find((c) => c.id === t.courseId);
        const hay = `${t.title} ${course?.code ?? ''} ${course?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [courses, searchQuery, studentTasks, taskFilter, todayIso]);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId],
  );
  const selectedTask = useMemo(
    () => studentTasks.find((t) => t.id === selectedTaskId) ?? null,
    [selectedTaskId, studentTasks],
  );

  const openTaskInspector = (task: TaskItem) => {
    setSelectedCourseId(null);
    setSelectedTaskId(task.id);
    setEditTaskTitle(task.title);
    setEditTaskDue(task.dueDate);
    setEditTaskCourseId(task.courseId ?? '');
  };

  const handleCreateCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      setCourseErr('Enter both course code and course name.');
      return;
    }
    setCourseErr('');
    const pts = Number(gradePoints) || 4.0;
    onAddCourse({
      id: makeSafeId('course'),
      code: code.trim().toUpperCase(),
      name: name.trim(),
      instructor: instructor.trim() || 'Faculty',
      schedule: schedule.trim() || 'TBD',
      credits: Math.max(0.5, Number(credits) || 3),
      gradePoints: pts,
      letterGrade: pts >= 3.9 ? 'A' : pts >= 3.6 ? 'A-' : pts >= 3.2 ? 'B+' : 'B',
      semester: `Spring ${new Date().getFullYear()}`,
    });
    setCode('');
    setName('');
    setInstructor('');
    setCreateCourseOpen(false);
  };

  const handleCreateStudentTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    onAddTask({
      id: makeSafeId('task'),
      title: taskTitle.trim(),
      domain: 'student',
      status: 'todo',
      priority: isExam ? 'high' : 'normal',
      dueDate: taskDue || todayIso,
      areaId: 'studies',
      courseId: taskCourseId || undefined,
      isExam,
    });
    setTaskTitle('');
    setIsExam(false);
    setCreateTaskOpen(false);
  };

  const totalCredits = courses.reduce((s, c) => s + c.credits, 0);
  const projectedGpa =
    courses.length > 0
      ? courses.reduce(
          (sum, c) => sum + (targetGradeByCourse[c.id] ?? c.gradePoints) * c.credits,
          0,
        ) / Math.max(1, totalCredits)
      : gpa.gpa;

  // Solid-line Cumulative GPA Spline across courses
  const splineW = 520;
  const splineH = 132;
  const padX = 24;
  const padY = 16;
  const maxScale = gpaScale === '4.0' ? 4.0 : 5.0;
  const splinePoints = useMemo(() => {
    if (courses.length === 0) return [];
    let cumPts = 0;
    let cumCr = 0;
    let projCumPts = 0;
    return courses.map((course, idx) => {
      cumPts += course.gradePoints * course.credits;
      projCumPts += (targetGradeByCourse[course.id] ?? course.gradePoints) * course.credits;
      cumCr += course.credits;
      const actual = cumPts / Math.max(1, cumCr);
      const projected = projCumPts / Math.max(1, cumCr);
      const x =
        padX + (idx / Math.max(1, courses.length - 1)) * (splineW - padX * 2);
      const yActual = padY + (1 - actual / maxScale) * (splineH - padY * 2);
      const yProj = padY + (1 - projected / maxScale) * (splineH - padY * 2);
      return {
        code: course.code,
        actual,
        projected,
        x,
        yActual,
        yProj,
      };
    });
  }, [courses, maxScale, targetGradeByCourse]);

  const toSplinePath = (pts: Array<{ x: number; y: number }>) =>
    pts.length > 1
      ? pts.reduce((acc, p, idx, arr) => {
          if (idx === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          const prev = arr[idx - 1];
          const cx = ((prev.x + p.x) / 2).toFixed(1);
          return `${acc} C ${cx} ${prev.y.toFixed(1)}, ${cx} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        }, '')
      : '';

  const actualPath = toSplinePath(splinePoints.map((p) => ({ x: p.x, y: p.yActual })));
  const projPath = toSplinePath(splinePoints.map((p) => ({ x: p.x, y: p.yProj })));

  return (
    <div className="oryn-module oryn-module--academics space-y-6">
      <ViewHeader
        entity="student"
        icon={<GraduationCap className="h-5 w-5" strokeWidth={1.6} />}
        title="Academics"
        subtitle="Course ledger, credit-weighted grade projection, and exam/assignment deadlines."
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="GPA Scale"
              value={gpaScale}
              onChange={(e) => onChangeGpaScale(e.target.value as GpaScale)}
              className="ui-input h-7 px-2 font-mono text-[10.5px] uppercase bg-[var(--bg-surface)] cursor-pointer"
            >
              <option value="4.0">4.0 Scale</option>
              <option value="5.0_ph">1.0–5.0 Scale</option>
            </select>

            <button
              type="button"
              onClick={() => setFocusDrawerOpen(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Clock className="h-3.5 w-3.5" /> Study Timer
            </button>

            <button
              type="button"
              onClick={() => setCreateTaskOpen(true)}
              className="inline-flex h-7 items-center gap-1 rounded-[4px] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[11.5px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> Deliverable
            </button>

            <button
              type="button"
              onClick={() => setCreateCourseOpen(true)}
              className="inline-flex h-7 items-center gap-1 rounded-[4px] bg-[var(--accent-primary)] px-3 text-[12px] font-medium text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} /> Course
            </button>
          </div>
        }
      />

      <HeroMetricsRow
        items={[
          {
            label: gpaScale === '4.0' ? 'Cumulative GPA' : 'Cumulative GWA',
            value: (
              <span data-testid="student-gpa-value">{gpa.gpa.toFixed(2)}</span>
            ),
            subtext: gpa.standingLabel,
          },
          {
            label: 'Total Credits',
            value: `${gpa.totalCredits}`,
            subtext: `${courses.length} courses`,
          },
          {
            label: 'Open / Overdue',
            value: `${openStudentTasks.length} / ${overdueStudentTasks.length}`,
          },
          {
            label: 'Study Streak',
            value: (
              <button
                type="button"
                onClick={onIncrementStudyStreak}
                title="Increment study streak +1d"
                className="inline-flex items-center gap-1.5 hover:opacity-80 cursor-pointer"
              >
                <Flame className="h-4 w-4 text-[var(--text-secondary)]" />
                <span>{studyStreak}d</span>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">+1</span>
              </button>
            ),
          },
        ]}
      />

      {/* Primary Split: Enrolled Courses Ledger + Interactive GPA Projection & Spline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Enrolled Courses */}
        <section
          aria-label="Enrolled courses"
          className="lg:col-span-6 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3">
            <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              Courses ({courses.length})
            </h2>
            <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
              {gpa.totalCredits} credits enrolled
            </span>
          </div>

          {courses.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[var(--text-muted)]">
              No courses enrolled yet. Click <strong>+ Course</strong> to add one.
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {courses.map((course) => {
                const openCount = studentTasks.filter(
                  (t) => t.courseId === course.id && t.status !== 'done',
                ).length;
                return (
                  <div
                    key={course.id}
                    onClick={() => setSelectedCourseId(course.id)}
                    className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="rounded-[3px] border border-[var(--border-default)] bg-[var(--bg-sunken)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                          {course.code}
                        </span>
                        <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {course.name}
                        </span>
                      </div>
                      <p className="mt-1 font-mono text-[10.5px] text-[var(--text-faint)]">
                        {course.instructor} · {course.schedule} · {openCount} open
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 font-mono text-[12px] tabular-nums">
                      <span className="text-[var(--text-muted)]">{course.credits} cr</span>
                      <span className="w-14 text-right font-semibold text-[var(--text-primary)]">
                        {course.letterGrade} ({course.gradePoints.toFixed(1)})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Solid-Line GPA Trajectory & Grade What-If Simulator */}
        <section
          aria-label="GPA trajectory and grade simulator"
          className="lg:col-span-6 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                GPA Trajectory &amp; Grade Simulator
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Projected cumulative:{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {projectedGpa.toFixed(2)}
                </strong>
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-[var(--accent-primary)]" /> Current
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-3 bg-[var(--text-muted)]" /> Projected
              </span>
            </div>
          </div>

          {splinePoints.length > 0 && (
            <svg
              viewBox={`0 0 ${splineW} ${splineH}`}
              className="h-32 w-full"
              onMouseLeave={() => setHoveredCourseIdx(null)}
            >
              {[0, 0.5, 1].map((frac) => {
                const y = padY + (1 - frac) * (splineH - padY * 2);
                const labelVal = (frac * maxScale).toFixed(1);
                return (
                  <g key={frac}>
                    <line
                      x1={padX}
                      y1={y}
                      x2={splineW - padX}
                      y2={y}
                      stroke="var(--border-subtle)"
                      strokeWidth={1}
                    />
                    <text
                      x={2}
                      y={y + 3}
                      fill="var(--text-faint)"
                      fontSize="9"
                      fontFamily="var(--font-mono)"
                    >
                      {labelVal}
                    </text>
                  </g>
                );
              })}

              {projPath && (
                <AnimatedSvgPath
                  revealKey={`proj-${gpaScale}-${projectedGpa.toFixed(2)}`}
                  d={projPath}
                  fill="none"
                  stroke="var(--text-muted)"
                  strokeWidth={1.25}
                />
              )}
              {actualPath && (
                <AnimatedSvgPath
                  revealKey={`actual-${gpaScale}-${courses.length}-${projectedGpa.toFixed(2)}`}
                  delay={0.08}
                  d={actualPath}
                  fill="none"
                  stroke="var(--accent-primary)"
                  strokeWidth={1.75}
                />
              )}

              {splinePoints.map((pt, idx) => (
                <g
                  key={pt.code}
                  onMouseEnter={() => setHoveredCourseIdx(idx)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.yActual}
                    r={hoveredCourseIdx === idx ? 4 : 3}
                    fill="var(--accent-primary)"
                  />
                  <text
                    x={pt.x}
                    y={splineH - 2}
                    textAnchor="middle"
                    fill="var(--text-faint)"
                    fontSize="9"
                    fontFamily="var(--font-mono)"
                  >
                    {pt.code}
                  </text>
                </g>
              ))}
            </svg>
          )}

          {/* What-if Simulator Controls */}
          {courses.length > 0 && (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2">
              {courses.map((course) => {
                const target = targetGradeByCourse[course.id] ?? course.gradePoints;
                return (
                  <div
                    key={course.id}
                    className="flex flex-wrap items-center justify-between gap-2.5 py-2"
                  >
                    <span className="font-mono text-[11px] font-medium text-[var(--text-primary)] w-20 truncate">
                      {course.code}
                    </span>
                    <input
                      type="range"
                      min="0"
                      max={maxScale}
                      step="0.1"
                      value={target}
                      onChange={(e) =>
                        setTargetGradeByCourse((prev) => ({
                          ...prev,
                          [course.id]: Number(e.target.value),
                        }))
                      }
                      className="flex-1 min-w-[100px] accent-[var(--accent-primary)]"
                    />
                    <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)] w-9 text-right">
                      {target.toFixed(1)}
                    </span>
                    <button
                      type="button"
                      disabled={Math.abs(target - course.gradePoints) < 0.001}
                      onClick={() => {
                        const letter =
                          GRADE_OPTIONS_4.find((g) => g.points === target)?.letter.split(' ')[0] ??
                          target.toFixed(1);
                        onUpdateCourseGrade(course.id, target, letter);
                      }}
                      className="h-6 rounded-[3px] border border-[var(--border-default)] px-2 font-mono text-[10px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-35 cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Coursework & Exams Ledger */}
      <section
        aria-label="Coursework and exams ledger"
        className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-[13.5px] font-semibold text-[var(--text-primary)]">
              Coursework &amp; Exams
            </h2>
            <div className="inline-flex rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] p-0.5">
              {(['open', 'exams', 'overdue', 'all'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTaskFilter(mode)}
                  className={`h-6 rounded-[3px] px-2 font-mono text-[10px] uppercase tracking-[0.06em] cursor-pointer ${
                    taskFilter === mode
                      ? 'bg-[var(--bg-active)] text-[var(--text-primary)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter deliverables..."
              className="ui-input h-7 w-48 pl-8 pr-2.5 text-[12px]"
            />
          </div>
        </div>

        {visibleTasks.length === 0 ? (
          <div className="p-8 text-center text-[13px] text-[var(--text-muted)]">
            No deliverables match this filter.
          </div>
        ) : (
          <div className="oryn-stagger-rows divide-y divide-[var(--border-subtle)]">
            {visibleTasks.map((task, idx) => {
              const done = task.status === 'done';
              const overdue = !done && task.dueDate < todayIso;
              const course = courses.find((c) => c.id === task.courseId);
              return (
                <div
                  key={task.id}
                  style={{ '--index': idx } as React.CSSProperties}
                  className="flex items-center justify-between gap-3 px-5 py-2.5 hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={done}
                      onClick={() => onToggleTask(task.id)}
                      aria-label={`Toggle ${task.title}`}
                      className={`oryn-check-pop grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border cursor-pointer ${
                        done
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--text-on-accent)]'
                          : 'border-[var(--border-strong)] text-transparent hover:border-[var(--text-primary)]'
                      }`}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openTaskInspector(task)}
                      className="min-w-0 flex-1 text-left text-[13px] font-medium cursor-pointer"
                    >
                      <span
                        data-struck={done ? 'true' : 'false'}
                        className={`oryn-strike-line inline-block max-w-full truncate ${
                          done ? 'text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {task.title}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 font-mono text-[10.5px]">
                    {course && (
                      <span className="rounded-[3px] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                        {course.code}
                      </span>
                    )}
                    {task.isExam && (
                      <span className="rounded-[3px] bg-[var(--bg-active)] px-1.5 py-0.5 uppercase text-[var(--text-primary)]">
                        Exam
                      </span>
                    )}
                    <span
                      className={`tabular-nums ${
                        overdue ? 'text-[var(--semantic-danger)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {task.dueDate}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Course Inspector Drawer */}
      <SlideOverDrawer
        open={Boolean(selectedCourse)}
        onClose={() => setSelectedCourseId(null)}
        title={selectedCourse ? `${selectedCourse.code} · ${selectedCourse.name}` : 'Course'}
        subtitle={
          selectedCourse ? `${selectedCourse.instructor} · ${selectedCourse.schedule}` : undefined
        }
        footer={
          selectedCourse ? (
            <button
              type="button"
              onClick={() => {
                onDeleteCourse(selectedCourse.id);
                setSelectedCourseId(null);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--border-default)] px-3 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Course
            </button>
          ) : null
        }
      >
        {selectedCourse && (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Course Title
              </span>
              <input
                value={selectedCourse.name}
                onChange={(e) => onUpdateCourse(selectedCourse.id, { name: e.target.value })}
                className="ui-input w-full px-3 py-2 text-[13px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Recorded Grade
                </span>
                <select
                  value={String(selectedCourse.gradePoints)}
                  onChange={(e) => {
                    const pts = Number(e.target.value);
                    const match = GRADE_OPTIONS_4.find((g) => g.points === pts);
                    onUpdateCourseGrade(
                      selectedCourse.id,
                      pts,
                      match ? match.letter.split(' ')[0] : String(pts),
                    );
                  }}
                  className="ui-input w-full px-2.5 py-2 font-mono text-[12px] bg-[var(--bg-floating)]"
                >
                  {GRADE_OPTIONS_4.map((g) => (
                    <option key={g.points} value={String(g.points)}>
                      {g.letter}
                    </option>
                  ))}
                  {!GRADE_OPTIONS_4.some((g) => g.points === selectedCourse.gradePoints) && (
                    <option value={String(selectedCourse.gradePoints)}>
                      {selectedCourse.gradePoints.toFixed(2)}
                    </option>
                  )}
                </select>
              </label>

              <label className="space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Credits
                </span>
                <input
                  type="number"
                  step="0.5"
                  value={selectedCourse.credits}
                  onChange={(e) =>
                    onUpdateCourse(selectedCourse.id, {
                      credits: Math.max(0.5, Number(e.target.value) || 3),
                    })
                  }
                  className="ui-input w-full px-3 py-2 font-mono text-[12.5px]"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <input
                value={selectedCourse.instructor}
                onChange={(e) =>
                  onUpdateCourse(selectedCourse.id, { instructor: e.target.value })
                }
                placeholder="Instructor"
                className="ui-input px-3 py-2 text-[12.5px]"
              />
              <input
                value={selectedCourse.schedule}
                onChange={(e) => onUpdateCourse(selectedCourse.id, { schedule: e.target.value })}
                placeholder="Schedule"
                className="ui-input px-3 py-2 text-[12.5px]"
              />
            </div>

            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                  Attached Deliverables
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTaskCourseId(selectedCourse.id);
                    setSelectedCourseId(null);
                    setCreateTaskOpen(true);
                  }}
                  className="font-mono text-[10.5px] text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  + Add
                </button>
              </div>
              {studentTasks
                .filter((t) => t.courseId === selectedCourse.id)
                .map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onToggleTask(t.id)}
                    className="flex w-full items-center justify-between gap-2 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-sunken)] px-3 py-2 text-left text-[12.5px] cursor-pointer"
                  >
                    <span className={t.status === 'done' ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}>
                      {t.title}
                    </span>
                    <span className="font-mono text-[10.5px] text-[var(--text-muted)]">{t.dueDate}</span>
                  </button>
                ))}
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Deliverable Inspector Drawer */}
      <SlideOverDrawer
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTaskId(null)}
        title={selectedTask?.title ?? 'Deliverable'}
        subtitle={selectedTask ? `Due ${selectedTask.dueDate}` : undefined}
      >
        {selectedTask && (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                Title
              </span>
              <input
                value={editTaskTitle}
                onChange={(e) => setEditTaskTitle(e.target.value)}
                className="ui-input w-full px-3 py-2 text-[13px]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="date"
                value={editTaskDue}
                onChange={(e) => setEditTaskDue(e.target.value)}
                className="ui-input px-3 py-2 font-mono text-[12px]"
              />
              <select
                value={editTaskCourseId}
                onChange={(e) => setEditTaskCourseId(e.target.value)}
                className="ui-input px-3 py-2 font-mono text-[12px] bg-[var(--bg-floating)]"
              >
                <option value="">Unassigned</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => onToggleTask(selectedTask.id)}
                className="h-8 rounded-[4px] border border-[var(--border-default)] px-3 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                {selectedTask.status === 'done' ? 'Reopen' : 'Mark Complete'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateTask(selectedTask.id, {
                    title: editTaskTitle.trim() || selectedTask.title,
                    dueDate: editTaskDue || todayIso,
                    courseId: editTaskCourseId || undefined,
                  });
                  setSelectedTaskId(null);
                }}
                className="h-8 rounded-[4px] bg-[var(--accent-primary)] px-4 text-[12px] font-medium text-[var(--text-on-accent)] cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        )}
      </SlideOverDrawer>

      {/* Study Focus Timer Drawer */}
      <SlideOverDrawer
        open={focusDrawerOpen}
        onClose={() => setFocusDrawerOpen(false)}
        title="Study Focus Timer"
        subtitle="Lock in a timed academic sprint."
      >
        <FocusPomodoroWidget
          instanceId="student"
          showSolarArc={false}
          tasks={openStudentTasks}
          focusMinutes={preferences.focusMinutes}
          shortBreakMinutes={preferences.shortBreakMinutes}
          longBreakMinutes={preferences.longBreakMinutes}
          autoAdvanceBreaks={preferences.autoAdvanceBreaks}
          defaultAmbient={preferences.defaultAmbient}
          focusChimeEnabled={preferences.focusChimeEnabled}
          browserAlertsEnabled={preferences.browserAlertsEnabled}
          timeFormat={preferences.timeFormat}
        />
      </SlideOverDrawer>

      {/* Add Course Drawer */}
      <SlideOverDrawer
        open={createCourseOpen}
        onClose={() => setCreateCourseOpen(false)}
        title="Add Course"
      >
        <form onSubmit={handleCreateCourse} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code (e.g. CS 402)"
              className="ui-input px-3 py-2 font-mono text-[12.5px]"
            />
            <input
              type="number"
              step="0.5"
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
              placeholder="Credits"
              className="ui-input px-3 py-2 font-mono text-[12.5px]"
            />
          </div>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Course title"
            className="ui-input w-full px-3 py-2 text-[13px]"
          />
          <input
            type="text"
            value={instructor}
            onChange={(e) => setInstructor(e.target.value)}
            placeholder="Instructor (optional)"
            className="ui-input w-full px-3 py-2 text-[12.5px]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              placeholder="Schedule"
              className="ui-input px-3 py-2 text-[12.5px]"
            />
            <input
              type="number"
              step="0.1"
              value={gradePoints}
              onChange={(e) => setGradePoints(e.target.value)}
              placeholder="Grade (4.0)"
              className="ui-input px-3 py-2 font-mono text-[12.5px]"
            />
          </div>
          {courseErr && <p className="text-xs text-[var(--semantic-danger)]">{courseErr}</p>}
          <button
            type="submit"
            className="w-full h-9 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
          >
            Enroll Course
          </button>
        </form>
      </SlideOverDrawer>

      {/* Add Deliverable Drawer */}
      <SlideOverDrawer
        open={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        title="Add Deliverable or Exam"
      >
        <form onSubmit={handleCreateStudentTask} className="space-y-3.5">
          <input
            type="text"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Assignment, lab, or exam title..."
            className="ui-input w-full px-3 py-2 text-[13px]"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={taskCourseId}
              onChange={(e) => setTaskCourseId(e.target.value)}
              className="ui-input px-3 py-2 font-mono text-[12px] bg-[var(--bg-floating)]"
            >
              <option value="">General Academics</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              className="ui-input px-3 py-2 font-mono text-[12px]"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={isExam}
              onChange={(e) => setIsExam(e.target.checked)}
              className="accent-[var(--accent-primary)]"
            />
            <span>Flag as Exam</span>
          </label>
          <button
            type="submit"
            disabled={!taskTitle.trim()}
            className="w-full h-9 rounded-[4px] bg-[var(--accent-primary)] font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] disabled:opacity-40 cursor-pointer"
          >
            Add Deliverable
          </button>
        </form>
      </SlideOverDrawer>
    </div>
  );
};
