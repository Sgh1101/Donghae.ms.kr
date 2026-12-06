/**
 * 교무실·현관 TV 보드 데이터 (`/board/teachers`, `/board/classes`)
 *
 * ⚠️ 전부 화면 확인용 더미입니다.
 *    - 학교명·지역만 실제(동해중학교 · 부산광역시 동래구)이고, 교사·학급·과목·변경 내역은
 *      가상입니다. 특정 교사·학생을 알아볼 수 있는 정보(실명·연락처·학번)는 넣지 않습니다.
 *    - 담임·교과 이름은 `src/data/sample.ts`의 시간표 샘플과 같은 가상 인물을 씁니다.
 *
 * 두 보드는 같은 함수(`buildBoardDay`) 하나에서 나온다.
 *  - 반별 시간표(7개 반 × 월~금 × 1~7교시)를 먼저 만들고,
 *  - 그날의 보강·결강·단축·특별실 변경을 얹은 뒤,
 *  - 교사별 보드는 "그 교시에 그 선생님이 어느 반을 가르는가"로 뒤집어 만든다.
 * 그래서 두 화면의 숫자·변경이 항상 서로 맞는다.
 *
 * 샘플 시간표는 한 선생님이 같은 교시에 두 반을 맡지 않도록 만들어진다
 * (보강도 빈 선생님을 골라 넣는다). 교무실 보드에서 같은 교시에 같은 선생님이
 * 두 번 나오면 실제 시간표 오류로 보이기 때문이다.
 *
 * Phase 3에서 NEIS `misTimetable`(반별) + Supabase `timetable_overrides`(변경)를
 * 붙일 때도 이 파일의 `buildBoardDay` 자리에 서버 조회 결과를 넣으면 화면은 그대로다.
 */

import {
  SUBJECT_ROOM,
  SUBJECT_TEACHER,
  WEEK_PLAN,
  schoolProfile,
} from './sample';
import { PERIOD_TIMES, periodTimesFor } from './bellSchedule';
import type { TimetableChangeKind, Weekday } from '../types';
import {
  WEEKDAYS,
  WEEKDAY_LABEL,
  addDays,
  formatDateLabel,
  toISODate,
  weekdayOf,
} from '../utils/timetable';

/* ------------------------------------------------------------------ *
 * 1. 교사 · 학급 명단 (가상)
 * ------------------------------------------------------------------ */

export interface BoardTeacher {
  id: string;
  /** 가상 이름 */
  name: string;
  /** 명단에 보이는 담당 과목 (예: '사회·도덕') */
  subjectLabel: string;
  /** 이 선생님이 가르치는 과목들 */
  subjects: string[];
  /** 담임을 맡은 반 (없으면 교과 전담) */
  homeroomClassId?: string;
}

export interface BoardClass {
  id: string;
  grade: number;
  classNo: number;
  /** 예: '2학년 1반' */
  label: string;
  /** 보드 좁은 칸에 쓰는 짧은 이름 — 예: '2-1' */
  shortLabel: string;
  /** 담임 선생님 id */
  homeroomTeacherId: string;
}

export const boardClasses: BoardClass[] = [
  { id: 'c-1-1', grade: 1, classNo: 1, label: '1학년 1반', shortLabel: '1-1', homeroomTeacherId: 't-kim' },
  { id: 'c-1-2', grade: 1, classNo: 2, label: '1학년 2반', shortLabel: '1-2', homeroomTeacherId: 't-choi' },
  { id: 'c-2-1', grade: 2, classNo: 1, label: '2학년 1반', shortLabel: '2-1', homeroomTeacherId: 't-lee' },
  { id: 'c-2-2', grade: 2, classNo: 2, label: '2학년 2반', shortLabel: '2-2', homeroomTeacherId: 't-han' },
  { id: 'c-2-3', grade: 2, classNo: 3, label: '2학년 3반', shortLabel: '2-3', homeroomTeacherId: 't-park' },
  { id: 'c-3-1', grade: 3, classNo: 1, label: '3학년 1반', shortLabel: '3-1', homeroomTeacherId: 't-jeong' },
  { id: 'c-3-2', grade: 3, classNo: 2, label: '3학년 2반', shortLabel: '3-2', homeroomTeacherId: 't-kang' },
];

/** 과목 → 담당 교사 (자율·동아리는 그 반 담임) */
export const boardTeachers: BoardTeacher[] = [
  { id: 't-kim', name: '김하늘', subjectLabel: '국어', subjects: ['국어'], homeroomClassId: 'c-1-1' },
  { id: 't-lee', name: '이준호', subjectLabel: '수학', subjects: ['수학'], homeroomClassId: 'c-2-1' },
  { id: 't-park', name: '박서연', subjectLabel: '영어', subjects: ['영어'], homeroomClassId: 'c-2-3' },
  { id: 't-jeong', name: '정민수', subjectLabel: '과학', subjects: ['과학'], homeroomClassId: 'c-3-1' },
  { id: 't-choi', name: '최유진', subjectLabel: '사회·도덕', subjects: ['사회', '도덕'], homeroomClassId: 'c-1-2' },
  { id: 't-han', name: '한지우', subjectLabel: '역사', subjects: ['역사'], homeroomClassId: 'c-2-2' },
  { id: 't-oh', name: '오세훈', subjectLabel: '기술·가정·정보', subjects: ['기술·가정', '정보'] },
  { id: 't-kang', name: '강태호', subjectLabel: '체육', subjects: ['체육'], homeroomClassId: 'c-3-2' },
  { id: 't-yoon', name: '윤지아', subjectLabel: '음악·미술', subjects: ['음악', '미술'] },
];

const classById = new Map(boardClasses.map((item) => [item.id, item]));
const teacherById = new Map(boardTeachers.map((item) => [item.id, item]));

export function teacherNameOf(id: string | undefined): string | undefined {
  return id ? teacherById.get(id)?.name : undefined;
}

export function homeroomTeacherOf(classId: string): BoardTeacher | undefined {
  const target = classById.get(classId);
  return target ? teacherById.get(target.homeroomTeacherId) : undefined;
}

/* ------------------------------------------------------------------ *
 * 2. 학급별 주간 시간표 (샘플 생성)
 * ------------------------------------------------------------------ */

/** 자율·동아리는 담임이 맡는다 — 교사 중복을 피하려고 학급별 담임으로 푼다 */
function subjectTeacherId(subject: string, classInfo: BoardClass): string {
  if (subject === '자율' || subject === '동아리') return classInfo.homeroomTeacherId;
  const teacher = boardTeachers.find((item) => item.subjects.includes(subject));
  return teacher?.id ?? classInfo.homeroomTeacherId;
}

/** 2학년 1반은 학생 앱(`sampleTimetable`)과 같은 주간 계획을 그대로 쓴다 */
const ANCHOR_CLASS_ID = 'c-2-1';

/** 자율·동아리 고정 교시 — 학생 앱 샘플(수 6교시 자율, 금 7교시 동아리)과 같다 */
function fixedAutonomySubject(day: Weekday, period: number): string | null {
  if (day === 'wed' && period === 6) return '자율';
  if (day === 'fri' && period === 7) return '동아리';
  return null;
}

const ROTATION = ['국어', '수학', '영어', '과학', '사회', '역사', '도덕', '기술·가정', '체육', '음악', '미술', '정보'];

type ClassPlan = Record<Weekday, string[]>;

/**
 * 7개 반 × 월~금 × 1~7교시를 만든다.
 * - 같은 (요일, 교시)에 같은 교사가 두 반을 맡지 않도록 비어 있는 과목을 고른다.
 * - 2학년 1반을 먼저 놓고 나머지 반을 채워 학생 앱 시간표와 어긋나지 않게 한다.
 */
function buildClassPlans(): Map<string, ClassPlan> {
  const plans = new Map<string, ClassPlan>();
  const cursor = new Map<string, number>();
  const order = [
    ...boardClasses.filter((item) => item.id === ANCHOR_CLASS_ID),
    ...boardClasses.filter((item) => item.id !== ANCHOR_CLASS_ID),
  ];

  order.forEach((classInfo) => {
    const plan = {} as ClassPlan;
    WEEKDAYS.forEach((day) => {
      plan[day] = [];
    });
    plans.set(classInfo.id, plan);
  });

  WEEKDAYS.forEach((day) => {
    for (let period = 1; period <= 7; period += 1) {
      const busy = new Set<string>();

      order.forEach((classInfo) => {
        let subject: string;

        const fixed = fixedAutonomySubject(day, period);
        if (fixed) {
          subject = fixed;
        } else if (classInfo.id === ANCHOR_CLASS_ID) {
          subject = WEEK_PLAN[day][period - 1] ?? '자율';
        } else {
          const start = cursor.get(classInfo.id) ?? 0;
          let picked = '';
          for (let step = 0; step < ROTATION.length; step += 1) {
            const candidate = ROTATION[(start + step) % ROTATION.length];
            const teacherId = subjectTeacherId(candidate, classInfo);
            if (!busy.has(teacherId)) {
              picked = candidate;
              cursor.set(classInfo.id, start + step + 1);
              break;
            }
          }
          subject = picked || ROTATION[start % ROTATION.length];
        }

        busy.add(subjectTeacherId(subject, classInfo));
        plans.get(classInfo.id)![day].push(subject);
      });
    }
  });

  return plans;
}

export const classWeeklyPlans: Map<string, ClassPlan> = buildClassPlans();

/* ------------------------------------------------------------------ *
 * 3. 그날의 변경 (보강·결강·단축·특별실)
 * ------------------------------------------------------------------ */

interface BoardChangeTemplate {
  classId: string;
  period: number;
  kind: TimetableChangeKind;
  /** 보강이면 바꿔 넣을 과목 — 빈 선생님을 못 찾으면 자동으로 다른 과목을 고른다 */
  subject?: string;
  /** 특별실이면 바뀐 교실 */
  room?: string;
  reason: string;
  /** 단축수업 종료 시각 */
  end?: string;
}

/**
 * 보드 예시 변경. 날짜는 "보여 주는 수업일"에 맞춰 계산하므로
 * 앱을 언제 열어도 오늘 보드에 변경 배지가 보인다.
 */
const BOARD_CHANGES: BoardChangeTemplate[] = [
  { classId: 'c-2-1', period: 2, kind: '결강', reason: '담임 출장 · 자습' },
  { classId: 'c-1-2', period: 4, kind: '보강', reason: '단원 평가 보충' },
  { classId: 'c-3-1', period: 6, kind: '단축', end: '14:55', reason: '학교 행사 준비' },
  { classId: 'c-2-2', period: 5, kind: '특별실', subject: '영어', room: '영어실 2', reason: '원어민 회화 수업' },
  { classId: 'c-3-2', period: 1, kind: '보강', reason: '수행평가 보충' },
];

/* ------------------------------------------------------------------ *
 * 4. 하루치 보드 만들기
 * ------------------------------------------------------------------ */

export interface BoardChangeInfo {
  kind: TimetableChangeKind;
  originalSubject: string;
  originalRoom?: string;
  reason?: string;
}

export interface BoardPeriodCell {
  period: number;
  /** 'HH:MM' */
  start: string;
  end: string;
  hasClass: boolean;
  /** 결강이면 '수업 없음' */
  subject: string;
  teacherId?: string;
  teacherName?: string;
  room?: string;
  change?: BoardChangeInfo;
}

export interface BoardClassDay {
  classInfo: BoardClass;
  homeroomName: string;
  periods: BoardPeriodCell[];
  changeCount: number;
}

export interface BoardTeacherCell extends BoardPeriodCell {
  classLabel: string;
  classShortLabel: string;
}

export interface BoardTeacherDay {
  teacher: BoardTeacher;
  homeroomLabel?: string;
  /** 1~7교시 (수업이 없으면 hasClass=false) */
  cells: BoardTeacherCell[];
  classCount: number;
}

export interface BoardChangeSummary {
  id: string;
  classLabel: string;
  period: number;
  timeLabel: string;
  kind: TimetableChangeKind;
  subjectLabel: string;
  reason?: string;
  teacherName?: string;
}

export interface BoardDay {
  /** YYYY-MM-DD */
  date: string;
  /** 화면에 쓰는 '12월 7일 (월)' */
  dateLabel: string;
  /** '12월 7일' */
  shortDateLabel: string;
  weekday: Weekday;
  /** 오늘이 수업일이면 true, 주말이라 다음 수업일을 보여 주면 false */
  isToday: boolean;
  /** 학기 표시 (샘플) */
  semesterLabel: string;
  classes: BoardClassDay[];
  teachers: BoardTeacherDay[];
  changes: BoardChangeSummary[];
  changeCount: number;
  /** 그날 수업이 있는 교사 수 */
  teachingTeacherCount: number;
}

const PERIOD_BY_NUMBER = new Map(PERIOD_TIMES.map((item) => [item.period, item]));

/**
 * 보여 줄 수업일.
 *  - 평일: 오늘
 *  - 주말: 다음 월요일 (교무실·현관 TV는 주말에 다음 수업일을 보여 주는 편이 쓸모 있다)
 */
export function boardReference(now: Date = new Date()): { date: Date; isToday: boolean; weekday: Weekday } {
  const weekday = weekdayOf(now);
  if (weekday) return { date: now, isToday: true, weekday };

  let next = addDays(now, 1);
  while (!weekdayOf(next)) next = addDays(next, 1);
  return { date: next, isToday: false, weekday: weekdayOf(next)! };
}

/** 수업 중이면 그 교시, 수업 전·후면 null */
export function currentPeriod(day: BoardDay, now: Date = new Date()): number | null {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const match = day.classes[0]?.periods.find((cell) => {
    const start = toMinutes(cell.start);
    const end = toMinutes(cell.end);
    return start !== null && end !== null && nowMinutes >= start && nowMinutes < end;
  });
  return match ? match.period : null;
}

function toMinutes(value: string): number | null {
  const matched = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!matched) return null;
  return Number(matched[1]) * 60 + Number(matched[2]);
}

/** 'HH:MM' → '오후 2:25' */
export function clockLabel(value: string): string {
  const minutes = toMinutes(value);
  if (minutes === null) return value;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const meridiem = hours < 12 ? '오전' : '오후';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${meridiem} ${hour12}:${String(rest).padStart(2, '0')}`;
}

function buildDayForDate(reference: Date, weekday: Weekday, isToday: boolean): BoardDay {
  /**
   * 1) 반별 시간표에 그날의 변경을 얹는다.
   *    (요일·교시가 같은 다른 반의 교사 배정을 보면서 보강 과목을 고른다)
   */
  const classDayMap = new Map<string, BoardPeriodCell[]>();
  /** 그 요일에 실제로 있는 교시 — 월·수·금은 1~6교시, 화·목은 1~7교시 */
  const periodsOfDay = periodTimesFor(weekday);

  boardClasses.forEach((classInfo) => {
    const plan = classWeeklyPlans.get(classInfo.id)!;
    const cells: BoardPeriodCell[] = periodsOfDay.map((periodTime) => {
      const subject = plan[weekday][periodTime.period - 1] ?? '자율';
      const teacherId = subjectTeacherId(subject, classInfo);
      return {
        period: periodTime.period,
        start: periodTime.start,
        end: periodTime.end,
        hasClass: true,
        subject,
        teacherId,
        teacherName: teacherNameOf(teacherId),
        room: SUBJECT_ROOM[subject] ?? `${classInfo.shortLabel} 교실`,
      };
    });
    classDayMap.set(classInfo.id, cells);
  });

  /** 그 (요일, 교시)에 이미 다른 반을 맡은 선생님 */
  const busyTeachers = (period: number, excludeClassId: string): Set<string> => {
    const busy = new Set<string>();
    classDayMap.forEach((cells, classId) => {
      if (classId === excludeClassId) return;
      const teacherId = cells.find((cell) => cell.period === period)?.teacherId;
      if (teacherId) busy.add(teacherId);
    });
    return busy;
  };

  const changeSummaries: BoardChangeSummary[] = [];

  BOARD_CHANGES.forEach((template, index) => {
    const cells = classDayMap.get(template.classId);
    const classInfo = classById.get(template.classId);
    const target = cells?.find((cell) => cell.period === template.period);
    if (!cells || !classInfo || !target) return;

    const originalSubject = target.subject;
    const time = PERIOD_BY_NUMBER.get(template.period);

    if (template.kind === '결강') {
      const originalRoom = target.room;
      target.hasClass = false;
      target.subject = '수업 없음';
      target.teacherId = undefined;
      target.teacherName = undefined;
      target.room = undefined;
      target.change = { kind: '결강', originalSubject, originalRoom, reason: template.reason };
    }

    if (template.kind === '보강') {
      const busy = busyTeachers(template.period, template.classId);
      const candidates = template.subject
        ? [template.subject, ...ROTATION]
        : [...ROTATION];
      const picked = candidates.find((subject) => {
        if (subject === originalSubject) return false;
        const teacherId = subjectTeacherId(subject, classInfo);
        return !busy.has(teacherId);
      });
      if (picked) {
        const teacherId = subjectTeacherId(picked, classInfo);
        target.hasClass = true;
        target.subject = picked;
        target.teacherId = teacherId;
        target.teacherName = teacherNameOf(teacherId);
        target.room = SUBJECT_ROOM[picked] ?? `${classInfo.shortLabel} 교실`;
        target.change = { kind: '보강', originalSubject, reason: template.reason };
      }
    }

    if (template.kind === '단축') {
      target.end = template.end ?? target.end;
      target.change = { kind: '단축', originalSubject, reason: template.reason };
    }

    if (template.kind === '특별실') {
      const originalRoom = SUBJECT_ROOM[originalSubject];
      // 특별실 수업이면 과목도 바뀌는 경우가 많다 (예: 사회 → 원어민 영어, 영어실 2).
      // 과목이 지정돼 있으면 그 선생님이 그 교시에 비어 있는지 확인하고 바꾼다.
      if (template.subject) {
        const busy = busyTeachers(template.period, template.classId);
        const picked = [template.subject, ...ROTATION].find((subject) => {
          if (subject === originalSubject) return false;
          return !busy.has(subjectTeacherId(subject, classInfo));
        });
        if (picked) {
          const teacherId = subjectTeacherId(picked, classInfo);
          target.subject = picked;
          target.teacherId = teacherId;
          target.teacherName = teacherNameOf(teacherId);
        }
      }
      target.room = template.room ?? SUBJECT_ROOM[target.subject] ?? target.room;
      target.change = { kind: '특별실', originalSubject, originalRoom, reason: template.reason };
    }

    changeSummaries.push({
      id: `board-change-${index + 1}`,
      classLabel: classInfo.label,
      period: template.period,
      timeLabel: `${template.period}교시${time ? ` ${time.start}` : ''}`,
      kind: template.kind,
      subjectLabel: target.change?.kind === '결강' ? `${originalSubject} 결강` : target.subject,
      reason: template.reason,
      teacherName: target.teacherName,
    });
  });

  const classes: BoardClassDay[] = boardClasses.map((classInfo) => {
    const periods = classDayMap.get(classInfo.id)!;
    return {
      classInfo,
      homeroomName: homeroomTeacherOf(classInfo.id)?.name ?? '담임',
      periods,
      changeCount: periods.filter((cell) => cell.change).length,
    };
  });

  /**
   * 2) 반별 시간표를 교사별로 뒤집는다.
   *    한 교시에 두 반이 나오면(샘플에서는 생기지 않지만, 실제 데이터에서는 생길 수 있다)
   *    먼저 나온 반을 남기고 뒤엣것은 '이동 수업'으로 표시하지 않고 비운다.
   */
  const teachers: BoardTeacherDay[] = boardTeachers.map((teacher) => {
    const cells: BoardTeacherCell[] = periodsOfDay.map((periodTime) => {
      const found = classes
        .map((classDay) => ({
          classDay,
          cell: classDay.periods.find((item) => item.period === periodTime.period),
        }))
        .find((entry) => entry.cell?.teacherId === teacher.id && entry.cell.hasClass);

      if (!found || !found.cell) {
        return {
          period: periodTime.period,
          start: periodTime.start,
          end: periodTime.end,
          hasClass: false,
          subject: '공강',
          classLabel: '',
          classShortLabel: '',
        };
      }

      return {
        ...found.cell,
        classLabel: found.classDay.classInfo.label,
        classShortLabel: found.classDay.classInfo.shortLabel,
      };
    });

    const homeroomLabel = teacher.homeroomClassId
      ? classById.get(teacher.homeroomClassId)?.label
      : undefined;

    return {
      teacher,
      homeroomLabel,
      cells,
      classCount: cells.filter((cell) => cell.hasClass).length,
    };
  });

  return {
    date: toISODate(reference),
    dateLabel: formatDateLabel(reference),
    shortDateLabel: `${reference.getMonth() + 1}월 ${reference.getDate()}일`,
    weekday,
    isToday,
    semesterLabel: '2026학년도 2학기',
    classes,
    teachers,
    changes: changeSummaries,
    changeCount: changeSummaries.length,
    teachingTeacherCount: teachers.filter((item) => item.classCount > 0).length,
  };
}

/** 지금 시각 기준 보드 하루치 */
export function buildBoardDay(now: Date = new Date()): BoardDay {
  const reference = boardReference(now);
  return buildDayForDate(reference.date, reference.weekday, reference.isToday);
}

/** 보드 상단 공통 문구 */
export const boardSchool = {
  name: schoolProfile.name,
  region: schoolProfile.region,
};

/** 요일 한 글자 (보드 헤더용) */
export const weekdayLetter = (weekday: Weekday): string => WEEKDAY_LABEL[weekday];

/* ------------------------------------------------------------------ *
 * 실서버 데이터로 보드 하루치 만들기
 * ------------------------------------------------------------------ */

/** 서버 `classes`·`profiles`·`timetable_overrides` (supabaseRepo가 변환한 모양) */
export interface LiveBoardInput {
  classes: {
    id: string;
    grade: number;
    classNo: number;
    label: string;
    shortLabel: string;
    homeroomTeacherId: string | null;
  }[];
  teachers: {
    id: string;
    name: string;
    subject: string | null;
    homeroomClassId: string | null;
  }[];
  overrides: {
    classId: string;
    period: number;
    kind: TimetableChangeKind;
    subject: string | null;
    teacherName: string | null;
    room: string | null;
    note: string | null;
  }[];
  /** 반 id → 요일별 과목 (NEIS). 없으면 변경만 표시한다 */
  plans: Map<string, Record<Weekday, string[]>>;
  academicYear: number | null;
  semester: number | null;
}

const NO_CLASS_LABEL = '수업 정보 없음';

/** 과목명 → 선생님 (NEIS는 교사 이름을 주지 않으므로 담당 과목으로 맞춘다) */
function teacherIndex(teachers: LiveBoardInput['teachers']) {
  const bySubject = new Map<string, { id: string; name: string }>();
  for (const teacher of teachers) {
    const subjects = (teacher.subject ?? '').split(/[·,/]/).map((item) => item.trim()).filter(Boolean);
    for (const subject of subjects) {
      if (!bySubject.has(subject)) bySubject.set(subject, { id: teacher.id, name: teacher.name });
    }
  }
  return bySubject;
}

/**
 * 실데이터 보드 하루치.
 *
 * - 정규 칸은 `plans`(NEIS)가 있을 때만 채운다. 없으면 `hasClass=false` + '수업 정보 없음'.
 * - `overrides`(보강·결강·단축·특별실)는 항상 정규 칸 위에 덮어쓴다.
 * - 교사 보드는 반별 칸을 교사 기준으로 뒤집어 만든다 (샘플 보드와 같은 규칙).
 */
export function buildLiveBoardDay(input: LiveBoardInput, now: Date = new Date()): BoardDay {
  const reference = boardReference(now);
  const { weekday } = reference;
  const bySubject = teacherIndex(input.teachers);
  const nameById = new Map(input.teachers.map((teacher) => [teacher.id, teacher.name]));
  /** 그 요일에 실제로 있는 교시 — 월·수·금은 1~6교시, 화·목은 1~7교시 */
  const periodsOfDay = periodTimesFor(weekday);

  const overridesByClass = new Map<string, Map<number, LiveBoardInput['overrides'][number]>>();
  for (const override of input.overrides) {
    const bucket = overridesByClass.get(override.classId) ?? new Map();
    bucket.set(override.period, override);
    overridesByClass.set(override.classId, bucket);
  }

  const changeSummaries: BoardChangeSummary[] = [];
  const classDays: BoardClassDay[] = [];

  for (const classInfo of input.classes) {
    const plan = input.plans.get(classInfo.id);
    const bucket = overridesByClass.get(classInfo.id) ?? new Map();

    const periods: BoardPeriodCell[] = periodsOfDay.map((periodTime) => {
      const subject = plan?.[weekday]?.[periodTime.period - 1] ?? '';
      const teacher = subject ? bySubject.get(subject) : undefined;
      const cell: BoardPeriodCell = {
        period: periodTime.period,
        start: periodTime.start,
        end: periodTime.end,
        hasClass: Boolean(subject),
        subject: subject || NO_CLASS_LABEL,
        teacherId: teacher?.id,
        teacherName: teacher?.name,
        room: subject ? SUBJECT_ROOM[subject] : undefined,
      };

      const override = bucket.get(periodTime.period);
      if (!override) return cell;

      const originalSubject = cell.hasClass ? cell.subject : override.subject ?? '정규 수업';
      const originalRoom = cell.room;

      if (override.kind === '결강') {
        cell.hasClass = false;
        cell.subject = '수업 없음';
        cell.teacherId = undefined;
        cell.teacherName = undefined;
        cell.room = undefined;
      } else {
        if (override.subject) cell.subject = override.subject;
        if (override.teacherName) cell.teacherName = override.teacherName;
        if (override.room) cell.room = override.room;
        cell.hasClass = true;
        // 선생님 이름만 온 경우(보강)에는 id를 모르니 이름으로 맞춘다
        if (!cell.teacherId && cell.teacherName) {
          const matched = input.teachers.find((teacher) => teacher.name === cell.teacherName);
          cell.teacherId = matched?.id;
        }
        if (!cell.teacherId && cell.subject) {
          cell.teacherId = bySubject.get(cell.subject)?.id;
          cell.teacherName = cell.teacherName ?? bySubject.get(cell.subject)?.name;
        }
      }

      cell.change = { kind: override.kind, originalSubject, originalRoom, reason: override.note ?? undefined };

      changeSummaries.push({
        id: `${classInfo.id}-${periodTime.period}`,
        classLabel: classInfo.label,
        period: periodTime.period,
        timeLabel: `${periodTime.period}교시 ${periodTime.start}`,
        kind: override.kind,
        subjectLabel: override.kind === '결강' ? `${originalSubject} 결강` : cell.subject,
        reason: override.note ?? undefined,
        teacherName: cell.teacherName,
      });

      return cell;
    });

    classDays.push({
      classInfo: {
        id: classInfo.id,
        grade: classInfo.grade,
        classNo: classInfo.classNo,
        label: classInfo.label,
        shortLabel: classInfo.shortLabel,
        homeroomTeacherId: classInfo.homeroomTeacherId ?? '',
      },
      homeroomName: classInfo.homeroomTeacherId
        ? nameById.get(classInfo.homeroomTeacherId) ?? '담임 미지정'
        : '담임 미지정',
      periods,
      changeCount: periods.filter((cell) => cell.change).length,
    });
  }

  const teacherDays: BoardTeacherDay[] = input.teachers.map((teacher) => {
    const homeroom = input.classes.find((item) => item.id === teacher.homeroomClassId);
    const cells: BoardTeacherCell[] = periodsOfDay.map((periodTime) => {
      const found = classDays
        .map((classDay) => ({
          classDay,
          cell: classDay.periods.find((item) => item.period === periodTime.period),
        }))
        .find(
          (entry) =>
            entry.cell?.hasClass &&
            (entry.cell.teacherId === teacher.id || entry.cell.teacherName === teacher.name),
        );

      if (!found?.cell) {
        return {
          period: periodTime.period,
          start: periodTime.start,
          end: periodTime.end,
          hasClass: false,
          subject: '공강',
          classLabel: '',
          classShortLabel: '',
        };
      }
      return {
        ...found.cell,
        classLabel: found.classDay.classInfo.label,
        classShortLabel: found.classDay.classInfo.shortLabel,
      };
    });

    return {
      teacher: {
        id: teacher.id,
        name: teacher.name,
        subjectLabel: teacher.subject ?? '교과',
        subjects: (teacher.subject ?? '').split(/[·,/]/).map((item) => item.trim()).filter(Boolean),
        homeroomClassId: teacher.homeroomClassId ?? undefined,
      },
      homeroomLabel: homeroom?.label,
      cells,
      classCount: cells.filter((cell) => cell.hasClass).length,
    };
  });

  const semesterLabel =
    input.academicYear && input.semester
      ? `${input.academicYear}학년도 ${input.semester}학기`
      : '학기 미설정';

  return {
    date: toISODate(reference.date),
    dateLabel: formatDateLabel(reference.date),
    shortDateLabel: `${reference.date.getMonth() + 1}월 ${reference.date.getDate()}일`,
    weekday,
    isToday: reference.isToday,
    semesterLabel,
    classes: classDays,
    teachers: teacherDays,
    changes: changeSummaries.sort((a, b) => a.period - b.period),
    changeCount: changeSummaries.length,
    teachingTeacherCount: teacherDays.filter((item) => item.classCount > 0).length,
  };
}
