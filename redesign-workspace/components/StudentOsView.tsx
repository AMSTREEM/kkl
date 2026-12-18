import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Flame,
  GraduationCap,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import { GpaScale, StudentCourse, TaskItem } from '../types/os';
import {
  calculateGPA,
  computeCourseRingSegments,
  makeSafeId,
  toLocalIsoDate,
} from '../utils/osLogic';
import { DEFAULT_PREFERENCES, WorkspacePreferences } from '../utils/preferences';
import { FocusPomodoroWidget } from './FocusPomodoroWidget';
import { AcademicTrajectoryChart } from './VisualCharts';
import {
  dispatchShockwave,
  dispatchShockwaveFromElement,
  GlassHudDrawer,
  PhysicsBodySeed,
  RadialActionRing,
  RadialRingAction,
  SpatialViewportStage,
  useSpatialPhysics,
} from './SpatialPhysicsEngine';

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

const SEGMENT_COLORS = [
  'var(--entity-student)',
  'var(--accent-primary)',
  'var(--entity-agency)',
  'var(--entity-life)',
  'var(--semantic-success)',
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const safeEnd = endAngle - startAngle >= 359.9 ? startAngle + 359.5 : endAngle;
  const start = polarToCartesian(cx, cy, r, safeEnd);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArcFlag = safeEnd - startAngle <= 180 ? '0' : '1';
  return [
    'M',
    start.x.toFixed(2),
    start.y.toFixed(2),
    'A',
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x.toFixed(2),
    end.y.toFixed(2),
  ].join(' ');
}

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
  const ringSegments = useMemo(
    () => computeCourseRingSegments(courses, gpaScale),
    [courses, gpaScale],
  );

  const [hoveredCourseId, setHoveredCourseId] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [radialTarget, setRadialTarget] = useState<{
    kind: 'task' | 'course';
    id: string;
    x: number;
    y: number;
  } | null>(null);
  const [focusDrawerOpen, setFocusDrawerOpen] = useState(false);
  const [trajectoryDrawerOpen, setTrajectoryDrawerOpen] = useState(false);
  const [createCourseOpen, setCreateCourseOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [taskFilter, setTaskFilter] = useState<'open' | 'exams' | 'overdue' | 'all'>('open');
  const [searchQuery, setSearchQuery] = useState('');
  const [targetGradeByCourse, setTargetGradeByCourse] = useState<Record<string, number>>({});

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

  // Edit Course state inside drawer
  const [editingCourse, setEditingCourse] = useState(false);
  const [editCourseName, setEditCourseName] = useState('');
  const [editCourseInstructor, setEditCourseInstructor] = useState('');
  const [editCourseSchedule, setEditCourseSchedule] = useState('');
  const [editCourseCredits, setEditCourseCredits] = useState('3');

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

  const visibleOrbitTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentTasks
      .filter((t) => {
        if (taskFilter === 'open' && t.status === 'done') return false;
        if (taskFilter === 'exams' && (!t.isExam || t.status === 'done')) return false;
        if (taskFilter === 'overdue' && (t.status === 'done' || t.dueDate >= todayIso)) return false;
        if (q) {
          const course = courses.find((c) => c.id === t.courseId);
          const hay = `${t.title} ${course?.code ?? ''} ${course?.name ?? ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .slice(0, 18);
  }, [courses, searchQuery, studentTasks, taskFilter, todayIso]);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const [dims, setDims] = useState({ width: 1080, height: 660 });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 120) {
        setDims({ width: Math.round(r.width), height: Math.max(650, Math.round(r.height)) });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = Math.min(1, Math.max(0.65, dims.width / 880));
  const cx = dims.width / 2;
  const cy = dims.height / 2 + 12;

  const bodySeeds: PhysicsBodySeed[] = useMemo(() => {
    const seeds: PhysicsBodySeed[] = [];
    const courseOrbitR = 178 * scale;
    const taskOrbitR = 266 * scale;

    const coursePositions = new Map<string, { x: number; y: number; angle: number }>();

    courses.forEach((course, idx) => {
      const angle = -Math.PI / 2 + (idx / Math.max(1, courses.length)) * Math.PI * 2;
      const x = cx + Math.cos(angle) * courseOrbitR;
      const y = cy + Math.sin(angle) * (courseOrbitR * 0.84);
      coursePositions.set(course.id, { x, y, angle });
      seeds.push({
        id: `course:${course.id}`,
        anchorX: x,
        anchorY: y,
        radius: 26 + Math.min(10, course.credits * 2.5),
        orbitRadius: 7,
        orbitSpeed: 0.42 + (idx % 4) * 0.08,
        phase: idx * 1.4,
        mass: 1.5,
      });
    });

    visibleOrbitTasks.forEach((task, idx) => {
      const parent = task.courseId ? coursePositions.get(task.courseId) : undefined;
      if (parent) {
        const siblings = visibleOrbitTasks.filter((t) => t.courseId === task.courseId);
        const sIdx = Math.max(0, siblings.findIndex((t) => t.id === task.id));
        const spread = siblings.length > 1 ? ((sIdx / (siblings.length - 1)) - 0.5) * 0.95 : 0;
        const angle = parent.angle + spread;
        const dist = 76 * scale + (sIdx % 2) * 26;
        seeds.push({
          id: `task:${task.id}`,
          anchorX: parent.x + Math.cos(angle) * dist,
          anchorY: parent.y + Math.sin(angle) * dist,
          radius: 17,
          orbitRadius: 9,
          orbitSpeed: 0.65 + (idx % 5) * 0.12,
          phase: idx * 1.15,
          mass: 0.85,
        });
      } else {
        const angle = -Math.PI / 3 + (idx / Math.max(1, visibleOrbitTasks.length)) * Math.PI * 2;
        seeds.push({
          id: `task:${task.id}`,
          anchorX: cx + Math.cos(angle) * taskOrbitR,
          anchorY: cy + Math.sin(angle) * (taskOrbitR * 0.82),
          radius: 17,
          orbitRadius: 10,
          orbitSpeed: 0.58 + (idx % 4) * 0.1,
          phase: idx * 1.3,
          mass: 0.85,
        });
      }
    });

    return seeds;
  }, [courses, cx, cy, scale, visibleOrbitTasks]);

  const { positions, setPointer, impulseAll } = useSpatialPhysics({
    bodies: bodySeeds,
    width: dims.width,
    height: dims.height,
    attractCursor: true,
    magneticRadius: 165,
    magneticForce: 0.036,
  });

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId],
  );
  const selectedTask = useMemo(
    () => studentTasks.find((t) => t.id === selectedTaskId) ?? null,
    [selectedTaskId, studentTasks],
  );

  const openCourseInspector = (course: StudentCourse) => {
    setSelectedTaskId(null);
    setSelectedCourseId(course.id);
    setEditingCourse(false);
    setEditCourseName(course.name);
    setEditCourseInstructor(course.instructor);
    setEditCourseSchedule(course.schedule);
    setEditCourseCredits(String(course.credits));
  };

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
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2.2,
      tone: 'accent',
      count: 14,
    });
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
    dispatchShockwave({
      x: window.innerWidth / 2,
      y: window.innerHeight / 2.2,
      tone: 'accent',
      count: 12,
    });
  };

  const radialActions: RadialRingAction[] = useMemo(() => {
    if (!radialTarget) return [];
    if (radialTarget.kind === 'task') {
      const task = studentTasks.find((t) => t.id === radialTarget.id);
      if (!task) return [];
      const done = task.status === 'done';
      return [
        {
          id: 'complete',
          label: done ? 'Reopen' : 'Complete',
          icon: <Check size={14} />,
          tone: 'success',
          onSelect: () => {
            onToggleTask(task.id);
            dispatchShockwave({ x: radialTarget.x, y: radialTarget.y, tone: 'success', count: 16 });
            impulseAll(cx, cy, 10);
          },
        },
        {
          id: 'progress',
          label: task.status === 'doing' ? 'Pause' : 'Start',
          icon: <Clock size={14} />,
          tone: 'accent',
          onSelect: () =>
            onUpdateTask(task.id, { status: task.status === 'doing' ? 'todo' : 'doing' }),
        },
        {
          id: 'inspect',
          label: 'Inspect',
          icon: <Pencil size={14} />,
          onSelect: () => openTaskInspector(task),
        },
      ];
    }

    const course = courses.find((c) => c.id === radialTarget.id);
    if (!course) return [];
    return [
      {
        id: 'inspect-course',
        label: 'Inspect',
        icon: <GraduationCap size={14} />,
        tone: 'accent',
        onSelect: () => openCourseInspector(course),
      },
      {
        id: 'add-work',
        label: '+ Deliverable',
        icon: <Plus size={14} />,
        onSelect: () => {
          setTaskCourseId(course.id);
          setCreateTaskOpen(true);
        },
      },
      {
        id: 'focus',
        label: 'Focus Block',
        icon: <Sparkles size={14} />,
        tone: 'success',
        onSelect: () => setFocusDrawerOpen(true),
      },
    ];
  }, [courses, cx, cy, impulseAll, onToggleTask, onUpdateTask, radialTarget, studentTasks]);

  const normalizedGpaPercent = useMemo(() => {
    if (gpaScale === '4.0') {
      return Math.max(0, Math.min(100, Math.round((gpa.gpa / 4.0) * 100)));
    }
    return Math.max(0, Math.min(100, Math.round(((5.0 - gpa.gpa) / 4.0) * 100)));
  }, [gpa.gpa, gpaScale]);

  return (
    <div ref={stageRef} className="oryn-module oryn-module--academics">
      <SpatialViewportStage
        minHeight={660}
        enablePanZoom
        ariaLabel="Orbital GPA Constellation"
        topLeftHud={
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl bg-[rgba(10,10,15,0.7)] px-4 py-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,248,238,0.07)]">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--entity-student)]">
                09 / ACADEMIC ORBIT
              </p>
              <h1 className="mt-0.5 text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
                GPA &amp; Course Constellation
              </h1>
            </div>

            <div className="hidden md:flex items-center gap-4 rounded-2xl bg-[rgba(10,10,15,0.62)] px-4 py-2.5 backdrop-blur-xl font-mono text-[11px] tabular-nums">
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Credits
                </span>
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  {gpa.totalCredits} CR
                </span>
              </div>
              <div>
                <span className="block text-[9px] uppercase tracking-[0.12em] text-[var(--text-faint)]">
                  Open / Overdue
                </span>
                <span className="text-[13px] font-semibold">
                  <span className="text-[var(--text-primary)]">{openStudentTasks.length}</span>
                  {' · '}
                  <span
                    className={
                      overdueStudentTasks.length > 0
                        ? 'text-[var(--semantic-danger)]'
                        : 'text-[var(--text-muted)]'
                    }
                  >
                    {overdueStudentTasks.length}
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  onIncrementStudyStreak();
                  dispatchShockwaveFromElement(e.currentTarget, { tone: 'accent', count: 10 });
                }}
                className="flex items-center gap-1.5 rounded-full bg-[rgba(255,248,238,0.05)] px-2.5 py-1 text-[11px] text-[var(--text-primary)] hover:bg-[rgba(255,248,238,0.1)] cursor-pointer"
                title="Log +1 study continuity day"
              >
                <Flame size={12} className="text-[var(--accent-primary)]" />
                <span>{studyStreak}d</span>
                <span className="text-[var(--accent-primary)]">+1</span>
              </button>
            </div>
          </div>
        }
        topRightHud={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="GPA Scale"
              value={gpaScale}
              onChange={(e) => onChangeGpaScale(e.target.value as GpaScale)}
              className="rounded-full bg-[rgba(12,12,18,0.78)] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-secondary)] backdrop-blur-xl outline-none cursor-pointer"
            >
              <option value="4.0">4.0 Scale</option>
              <option value="5.0_ph">1.0–5.0 Scale</option>
            </select>
            <button
              type="button"
              onClick={() => setTrajectoryDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(12,12,18,0.76)] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)] backdrop-blur-xl hover:text-[var(--text-primary)] cursor-pointer"
            >
              <TrendingUp size={12} /> Trajectory
            </button>
            <button
              type="button"
              onClick={() => setFocusDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(12,12,18,0.76)] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)] backdrop-blur-xl hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Clock size={12} /> Focus Timer
            </button>
            <button
              type="button"
              onClick={() => setCreateTaskOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[rgba(12,12,18,0.76)] px-3 py-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-primary)] backdrop-blur-xl hover:bg-[rgba(255,248,238,0.1)] cursor-pointer"
            >
              <Plus size={12} /> Deliverable
            </button>
            <button
              type="button"
              onClick={() => setCreateCourseOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] px-3.5 py-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
            >
              <Plus size={12} /> Course
            </button>
          </div>
        }
        bottomHud={
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-full bg-[rgba(10,10,15,0.76)] px-3 py-1.5 backdrop-blur-xl">
            <div className="relative flex items-center">
              <Search size={12} className="pointer-events-none absolute left-2 text-[var(--text-muted)]" />
              <input
                type="search"
                aria-label="Search coursework"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter orbit…"
                className="w-28 sm:w-36 rounded-full bg-[rgba(255,248,238,0.05)] py-1 pl-7 pr-2.5 text-[11px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-faint)]"
              />
            </div>
            {(['open', 'exams', 'overdue', 'all'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTaskFilter(mode)}
                className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] cursor-pointer transition-colors ${
                  taskFilter === mode
                    ? 'bg-[rgba(255,248,238,0.14)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        }
      >
        {({ width, height }) => {
          const scx = width / 2;
          const scy = height / 2 + 12;

          return (
            <div
              className="relative h-full w-full"
              style={{ minHeight: height }}
              onPointerMove={(event) => {
                const r = event.currentTarget.getBoundingClientRect();
                setPointer(event.clientX - r.left, event.clientY - r.top, true);
              }}
              onPointerLeave={() => setPointer(scx, scy, false)}
            >
              {/* SVG Orbital Rings & Filaments */}
              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox={`0 0 ${width} ${height}`}
                aria-hidden="true"
              >
                <ellipse
                  cx={scx}
                  cy={scy}
                  rx={178 * scale}
                  ry={178 * scale * 0.84}
                  fill="none"
                  stroke="rgba(255,248,238,0.07)"
                  strokeDasharray="3 7"
                />
                <ellipse
                  cx={scx}
                  cy={scy}
                  rx={266 * scale}
                  ry={266 * scale * 0.82}
                  fill="none"
                  stroke="rgba(255,248,238,0.04)"
                  strokeDasharray="2 9"
                />

                {courses.map((course, idx) => {
                  const pos = positions[`course:${course.id}`];
                  if (!pos) return null;
                  const active =
                    hoveredCourseId === course.id || selectedCourseId === course.id;
                  const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
                  return (
                    <line
                      key={`c-line-${course.id}`}
                      x1={scx}
                      y1={scy}
                      x2={pos.x}
                      y2={pos.y}
                      stroke={color}
                      strokeOpacity={active ? 0.55 : 0.16}
                      strokeWidth={active ? 1.8 : 1}
                    />
                  );
                })}

                {visibleOrbitTasks.map((task) => {
                  const tPos = positions[`task:${task.id}`];
                  if (!tPos) return null;
                  const cPos = task.courseId ? positions[`course:${task.courseId}`] : null;
                  const ox = cPos ? cPos.x : scx;
                  const oy = cPos ? cPos.y : scy;
                  const overdue = task.status !== 'done' && task.dueDate < todayIso;
                  return (
                    <line
                      key={`t-line-${task.id}`}
                      x1={ox}
                      y1={oy}
                      x2={tPos.x}
                      y2={tPos.y}
                      stroke={
                        overdue
                          ? 'var(--semantic-danger)'
                          : task.isExam
                            ? 'var(--accent-primary)'
                            : 'rgba(255,248,238,0.16)'
                      }
                      strokeOpacity={0.35}
                      strokeWidth={1}
                      strokeDasharray={task.isExam ? 'none' : '2 4'}
                    />
                  );
                })}
              </svg>

              {/* Central GPA Core Sun */}
              <div
                data-spatial-interactive="true"
                onClick={() => setTrajectoryDrawerOpen(true)}
                style={{ left: scx, top: scy }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer"
                title="Click to inspect GPA trajectory & grade simulator"
              >
                <div className="relative flex h-36 w-36 items-center justify-center rounded-full bg-[radial-gradient(circle,rgba(124,158,194,0.18)_0%,rgba(12,12,18,0.86)_72%)] backdrop-blur-2xl shadow-[0_0_60px_rgba(124,158,194,0.22),inset_0_1px_0_rgba(255,248,238,0.12)] transition-transform group-hover:scale-105">
                  <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full">
                    {ringSegments.length === 0 ? (
                      <circle
                        cx="60"
                        cy="60"
                        r="51"
                        fill="none"
                        stroke="rgba(255,248,238,0.1)"
                        strokeWidth="4"
                      />
                    ) : (
                      ringSegments.map((seg, idx) => {
                        const gap = ringSegments.length > 1 ? 4 : 0;
                        const path = describeArc(
                          60,
                          60,
                          51,
                          seg.startAngleDeg + gap / 2,
                          Math.max(seg.startAngleDeg + gap, seg.endAngleDeg - gap / 2),
                        );
                        const isHovered = hoveredCourseId === seg.course.id;
                        return (
                          <path
                            key={seg.course.id}
                            d={path}
                            fill="none"
                            stroke={
                              isHovered
                                ? 'var(--text-primary)'
                                : SEGMENT_COLORS[idx % SEGMENT_COLORS.length]
                            }
                            strokeOpacity={isHovered ? 1 : 0.85}
                            strokeWidth={isHovered ? 6 : 4.2}
                            strokeLinecap="round"
                          />
                        );
                      })
                    )}
                  </svg>
                  <div className="relative z-10 text-center">
                    <span className="block font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--entity-student)]">
                      {gpaScale === '4.0' ? 'GPA 4.0' : 'GWA 5.0'}
                    </span>
                    <span
                      data-testid="student-gpa-value"
                      className="mt-0.5 block font-mono text-[28px] font-semibold leading-none tabular-nums text-[var(--text-primary)]"
                    >
                      {gpa.gpa.toFixed(2)}
                    </span>
                    <span className="mt-1 block font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      {normalizedGpaPercent}% · {gpa.standingLabel.split(' ')[0]}
                    </span>
                  </div>
                </div>
              </div>

              {/* Orbiting Course Planets */}
              {courses.map((course, idx) => {
                const pos = positions[`course:${course.id}`];
                if (!pos) return null;
                const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
                const isSelected = selectedCourseId === course.id;
                const isHovered = hoveredCourseId === course.id;
                const openCount = studentTasks.filter(
                  (t) => t.courseId === course.id && t.status !== 'done',
                ).length;
                const orbSize = 68 + Math.min(22, course.credits * 4);

                return (
                  <motion.button
                    key={course.id}
                    type="button"
                    data-spatial-interactive="true"
                    onMouseEnter={() => setHoveredCourseId(course.id)}
                    onMouseLeave={() => setHoveredCourseId(null)}
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setRadialTarget({
                        kind: 'course',
                        id: course.id,
                        x: rect.left + rect.width / 2,
                        y: rect.top + rect.height / 2,
                      });
                    }}
                    onDoubleClick={() => openCourseInspector(course)}
                    style={{
                      left: pos.x,
                      top: pos.y,
                      width: orbSize,
                      height: orbSize,
                    }}
                    whileHover={{ scale: 1.09 }}
                    whileTap={{ scale: 0.94 }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center rounded-full backdrop-blur-xl transition-shadow cursor-pointer ${
                      isSelected || isHovered
                        ? 'z-20 bg-[rgba(18,20,28,0.92)] shadow-[0_0_32px_rgba(124,158,194,0.35),inset_0_1px_0_rgba(255,248,238,0.2)]'
                        : 'z-10 bg-[rgba(12,13,18,0.82)] shadow-[0_10px_28px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,248,238,0.1)]'
                    }`}
                    title={`${course.code} — ${course.name} (${course.credits} cr)`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full mb-0.5"
                      style={{ backgroundColor: color, boxShadow: `0 0 8px ${color}` }}
                    />
                    <span className="font-mono text-[11px] font-semibold tracking-tight text-[var(--text-primary)]">
                      {course.code}
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-[var(--text-secondary)]">
                      {course.letterGrade} · {course.credits}c
                    </span>
                    {openCount > 0 && (
                      <span className="mt-0.5 rounded-full bg-[rgba(255,248,238,0.08)] px-1.5 font-mono text-[8.5px] tabular-nums text-[var(--accent-primary)]">
                        {openCount} open
                      </span>
                    )}
                  </motion.button>
                );
              })}

              {/* Orbiting Assignment & Exam Satellites */}
              {visibleOrbitTasks.map((task) => {
                const pos = positions[`task:${task.id}`];
                if (!pos) return null;
                const done = task.status === 'done';
                const overdue = !done && task.dueDate < todayIso;

                return (
                  <motion.button
                    key={task.id}
                    type="button"
                    data-spatial-interactive="true"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setRadialTarget({
                        kind: 'task',
                        id: task.id,
                        x: rect.left + rect.width / 2,
                        y: rect.top + rect.height / 2,
                      });
                    }}
                    onDoubleClick={(e) => {
                      onToggleTask(task.id);
                      dispatchShockwaveFromElement(e.currentTarget, {
                        tone: done ? 'neutral' : 'success',
                        count: 14,
                      });
                    }}
                    style={{ left: pos.x, top: pos.y }}
                    whileHover={{ scale: 1.12 }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex max-w-[146px] items-center gap-1.5 rounded-full px-2.5 py-1 backdrop-blur-xl cursor-pointer transition-opacity ${
                      done ? 'opacity-45' : 'opacity-100'
                    } ${
                      overdue
                        ? 'bg-[rgba(48,18,18,0.84)] shadow-[0_0_20px_rgba(214,104,104,0.28),inset_0_1px_0_rgba(255,140,140,0.2)]'
                        : task.isExam
                          ? 'bg-[rgba(44,30,16,0.86)] shadow-[0_0_22px_rgba(200,155,110,0.28),inset_0_1px_0_rgba(200,155,110,0.25)]'
                          : 'bg-[rgba(14,14,20,0.78)] shadow-[0_8px_20px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,248,238,0.08)]'
                    }`}
                    title={`${task.title} · Due ${task.dueDate}`}
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        done
                          ? 'bg-[var(--semantic-success)]'
                          : overdue
                            ? 'bg-[var(--semantic-danger)] animate-pulse'
                            : task.isExam
                              ? 'bg-[var(--accent-primary)]'
                              : 'bg-[var(--entity-student)]'
                      }`}
                    />
                    <span
                      className={`truncate text-[10.5px] font-medium ${
                        done
                          ? 'line-through text-[var(--text-muted)]'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {task.title}
                    </span>
                  </motion.button>
                );
              })}

              {courses.length === 0 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-16 text-center">
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    Enroll a course orb to anchor your semester constellation.
                  </p>
                </div>
              )}
            </div>
          );
        }}
      </SpatialViewportStage>

      <RadialActionRing
        open={Boolean(radialTarget)}
        x={radialTarget?.x ?? 0}
        y={radialTarget?.y ?? 0}
        title={
          radialTarget?.kind === 'course'
            ? courses.find((c) => c.id === radialTarget.id)?.code
            : studentTasks.find((t) => t.id === radialTarget?.id)?.title
        }
        subtitle={
          radialTarget?.kind === 'course'
            ? courses.find((c) => c.id === radialTarget.id)?.letterGrade
            : studentTasks.find((t) => t.id === radialTarget?.id)?.dueDate
        }
        actions={radialActions}
        onClose={() => setRadialTarget(null)}
      />

      {/* Course Inspector Drawer */}
      <GlassHudDrawer
        open={Boolean(selectedCourse)}
        onClose={() => setSelectedCourseId(null)}
        badge={selectedCourse ? `${selectedCourse.code} · ${selectedCourse.credits} CREDITS` : undefined}
        title={selectedCourse?.name ?? 'Course'}
        subtitle={
          selectedCourse
            ? `${selectedCourse.instructor} · ${selectedCourse.schedule}`
            : undefined
        }
        headerActions={
          selectedCourse && (
            <button
              type="button"
              onClick={() => {
                onDeleteCourse(selectedCourse.id);
                setSelectedCourseId(null);
              }}
              aria-label={`Delete course ${selectedCourse.code}`}
              className="grid h-8 w-8 place-items-center rounded-full bg-[rgba(255,90,90,0.12)] text-[var(--semantic-danger)] hover:bg-[rgba(255,90,90,0.22)] cursor-pointer"
            >
              <Trash2 size={14} />
            </button>
          )
        }
      >
        {selectedCourse && (
          <>
            <div className="rounded-2xl bg-[rgba(255,248,238,0.04)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Recorded Grade
                </span>
                <select
                  aria-label={`Grade for ${selectedCourse.code}`}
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
                  className="rounded-full bg-[rgba(10,10,15,0.85)] px-3 py-1 font-mono text-[12px] text-[var(--text-primary)] outline-none cursor-pointer"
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
              </div>

              {editingCourse ? (
                <div className="space-y-2.5 pt-2 border-t border-[rgba(255,248,238,0.06)]">
                  <input
                    value={editCourseName}
                    onChange={(e) => setEditCourseName(e.target.value)}
                    placeholder="Course title"
                    className="ui-input w-full px-3 py-1.5 text-xs"
                  />
                  <input
                    value={editCourseInstructor}
                    onChange={(e) => setEditCourseInstructor(e.target.value)}
                    placeholder="Instructor"
                    className="ui-input w-full px-3 py-1.5 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={editCourseSchedule}
                      onChange={(e) => setEditCourseSchedule(e.target.value)}
                      placeholder="Schedule"
                      className="ui-input w-full px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      step="0.5"
                      value={editCourseCredits}
                      onChange={(e) => setEditCourseCredits(e.target.value)}
                      placeholder="Credits"
                      className="ui-input w-full px-3 py-1.5 font-mono text-xs tabular-nums"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingCourse(false)}
                      className="rounded-full px-3 py-1 text-xs text-[var(--text-muted)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCourse(selectedCourse.id, {
                          name: editCourseName.trim() || selectedCourse.name,
                          instructor: editCourseInstructor.trim() || 'Faculty',
                          schedule: editCourseSchedule.trim() || 'TBD',
                          credits: Math.max(0.5, Number(editCourseCredits) || 3),
                        });
                        setEditingCourse(false);
                      }}
                      className="rounded-full bg-[var(--accent-primary)] px-3.5 py-1 text-xs font-semibold text-[var(--text-on-accent)] cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingCourse(true)}
                  className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--accent-primary)] hover:underline cursor-pointer"
                >
                  <Pencil size={11} /> Edit course metadata
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Coursework &amp; Exams
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTaskCourseId(selectedCourse.id);
                    setSelectedCourseId(null);
                    setCreateTaskOpen(true);
                  }}
                  className="inline-flex items-center gap-1 font-mono text-[10.5px] text-[var(--accent-primary)] cursor-pointer"
                >
                  <Plus size={12} /> Add
                </button>
              </div>
              {studentTasks.filter((t) => t.courseId === selectedCourse.id).length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  No coursework attached to {selectedCourse.code} yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {studentTasks
                    .filter((t) => t.courseId === selectedCourse.id)
                    .map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-2 rounded-xl bg-[rgba(255,248,238,0.03)] px-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            onToggleTask(t.id);
                            dispatchShockwaveFromElement(e.currentTarget, {
                              tone: t.status === 'done' ? 'neutral' : 'success',
                              count: 10,
                            });
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
                        >
                          <span
                            className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${
                              t.status === 'done'
                                ? 'border-[var(--semantic-success)] bg-[var(--semantic-success)] text-[var(--bg-canvas)]'
                                : 'border-[var(--text-faint)]'
                            }`}
                          >
                            {t.status === 'done' && <Check size={10} />}
                          </span>
                          <span
                            className={`truncate text-xs ${
                              t.status === 'done'
                                ? 'line-through text-[var(--text-muted)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {t.title}
                          </span>
                        </button>
                        <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                          {t.dueDate}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </>
        )}
      </GlassHudDrawer>

      {/* Deliverable Inspector Drawer */}
      <GlassHudDrawer
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTaskId(null)}
        badge={selectedTask?.isExam ? 'EXAMINATION' : 'COURSEWORK'}
        title={selectedTask?.title ?? 'Deliverable'}
        subtitle={selectedTask ? `Due ${selectedTask.dueDate}` : undefined}
      >
        {selectedTask && (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Title
              </span>
              <input
                value={editTaskTitle}
                onChange={(e) => setEditTaskTitle(e.target.value)}
                className="ui-input w-full px-3 py-2 text-xs"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Due Date
                </span>
                <input
                  type="date"
                  value={editTaskDue}
                  onChange={(e) => setEditTaskDue(e.target.value)}
                  className="ui-input w-full px-3 py-2 font-mono text-xs"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Course
                </span>
                <select
                  value={editTaskCourseId}
                  onChange={(e) => setEditTaskCourseId(e.target.value)}
                  className="ui-input w-full px-3 py-2 font-mono text-xs"
                >
                  <option value="">Unassigned</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={(e) => {
                  onToggleTask(selectedTask.id);
                  dispatchShockwaveFromElement(e.currentTarget, {
                    tone: selectedTask.status === 'done' ? 'neutral' : 'success',
                    count: 14,
                  });
                }}
                className="rounded-full bg-[rgba(255,248,238,0.08)] px-4 py-2 font-mono text-[11px] text-[var(--text-primary)] cursor-pointer"
              >
                {selectedTask.status === 'done' ? 'Reopen Deliverable' : 'Mark Complete'}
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
                className="rounded-full bg-[var(--accent-primary)] px-4 py-2 font-mono text-[11px] font-semibold text-[var(--text-on-accent)] cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        )}
      </GlassHudDrawer>

      {/* GPA Trajectory & Grade Simulator Drawer */}
      <GlassHudDrawer
        open={trajectoryDrawerOpen}
        onClose={() => setTrajectoryDrawerOpen(false)}
        badge="ACADEMIC TELEMETRY"
        title="GPA Trajectory & Grade Simulator"
        subtitle={`${gpa.standingLabel} · ${gpa.totalCredits} Credits`}
        widthClassName="max-w-[600px]"
      >
        <AcademicTrajectoryChart
          courses={courses}
          tasks={tasks}
          gpaScale={gpaScale}
          hoveredCourseId={hoveredCourseId}
          onHoverCourse={setHoveredCourseId}
        />

        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Credit-Weighted Grade Simulator
            </span>
            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--accent-primary)]">
              Projected{' '}
              {courses.length
                ? (
                    courses.reduce(
                      (sum, c) => sum + (targetGradeByCourse[c.id] ?? c.gradePoints) * c.credits,
                      0,
                    ) / Math.max(1, courses.reduce((sum, c) => sum + c.credits, 0))
                  ).toFixed(2)
                : '—'}
            </span>
          </div>

          {courses.map((course) => {
            const target = targetGradeByCourse[course.id] ?? course.gradePoints;
            const maxGrade = gpaScale === '4.0' ? 4 : 5;
            return (
              <div
                key={course.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[rgba(255,248,238,0.03)] px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {course.code} · {course.name}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">
                    {course.credits} credits · Current {course.gradePoints.toFixed(1)}
                  </p>
                </div>
                <input
                  type="range"
                  min="0"
                  max={maxGrade}
                  step="0.1"
                  value={target}
                  onChange={(e) =>
                    setTargetGradeByCourse((prev) => ({
                      ...prev,
                      [course.id]: Number(e.target.value),
                    }))
                  }
                  className="w-28 accent-[var(--accent-primary)]"
                />
                <button
                  type="button"
                  disabled={Math.abs(target - course.gradePoints) < 0.001}
                  onClick={() => {
                    const letter =
                      GRADE_OPTIONS_4.find((g) => g.points === target)?.letter.split(' ')[0] ??
                      target.toFixed(1);
                    onUpdateCourseGrade(course.id, target, letter);
                  }}
                  className="rounded-full bg-[rgba(255,248,238,0.08)] px-3 py-1 font-mono text-[10px] text-[var(--accent-primary)] disabled:opacity-35 cursor-pointer"
                >
                  Apply {target.toFixed(1)}
                </button>
              </div>
            );
          })}
        </div>
      </GlassHudDrawer>

      {/* Study Focus Timer Drawer */}
      <GlassHudDrawer
        open={focusDrawerOpen}
        onClose={() => setFocusDrawerOpen(false)}
        badge="STUDY FOCUS"
        title="Deep Study Reactor"
        subtitle="Link a deliverable and lock in a timed study sprint."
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
      </GlassHudDrawer>

      {/* Create Course Drawer */}
      <GlassHudDrawer
        open={createCourseOpen}
        onClose={() => setCreateCourseOpen(false)}
        badge="ENROLL PLANET"
        title="Add Course to Orbit"
      >
        <form onSubmit={handleCreateCourse} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              aria-label="Course code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Code (e.g. CS 402)"
              className="ui-input px-3 py-2 font-mono text-xs"
            />
            <input
              type="number"
              step="0.5"
              aria-label="Course credits"
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
              placeholder="Credits"
              className="ui-input px-3 py-2 font-mono text-xs tabular-nums"
            />
          </div>
          <input
            type="text"
            aria-label="Course title"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Course title"
            className="ui-input w-full px-3 py-2 text-xs"
          />
          <input
            type="text"
            aria-label="Instructor"
            value={instructor}
            onChange={(e) => setInstructor(e.target.value)}
            placeholder="Instructor (optional)"
            className="ui-input w-full px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              aria-label="Schedule"
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              placeholder="Schedule"
              className="ui-input px-3 py-2 text-xs"
            />
            <input
              type="number"
              step="0.1"
              aria-label="Course grade points"
              value={gradePoints}
              onChange={(e) => setGradePoints(e.target.value)}
              placeholder="Grade (4.0)"
              className="ui-input px-3 py-2 font-mono text-xs tabular-nums"
            />
          </div>
          {courseErr && <p className="text-xs text-[var(--semantic-danger)]">{courseErr}</p>}
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="rounded-full bg-[var(--accent-primary)] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
            >
              Launch Course
            </button>
          </div>
        </form>
      </GlassHudDrawer>

      {/* Create Deliverable Drawer */}
      <GlassHudDrawer
        open={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        badge="COURSEWORK SATELLITE"
        title="Launch Deliverable or Exam"
      >
        <form onSubmit={handleCreateStudentTask} className="space-y-3.5">
          <input
            type="text"
            aria-label="Assignment or exam title"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            placeholder="Assignment, lab, or exam title…"
            className="ui-input w-full px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              aria-label="Select course"
              value={taskCourseId}
              onChange={(e) => setTaskCourseId(e.target.value)}
              className="ui-input px-3 py-2 font-mono text-xs"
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
              aria-label="Assignment due date"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              className="ui-input px-3 py-2 font-mono text-xs"
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={isExam}
              onChange={(e) => setIsExam(e.target.checked)}
              className="accent-[var(--accent-primary)]"
            />
            <span>Flag as Exam</span>
          </label>
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="rounded-full bg-[var(--accent-primary)] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-on-accent)] cursor-pointer"
            >
              Launch Deliverable
            </button>
          </div>
        </form>
      </GlassHudDrawer>
    </div>
  );
};
