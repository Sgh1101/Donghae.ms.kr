/**
 * 대상 학년 필터 — 공지·가정통신문이 "나와 관련 있는 글"인지 판단한다.
 *
 * 규칙
 *  - `targetGrades`가 비어 있거나 없으면 **전 학년 대상**이다. (학교가 학년을 따로 적지 않은 글)
 *  - 값이 있으면 그 학년들만 대상이다. (예: [1, 2] → 1·2학년)
 *  - 필터 '1'~'3'은 **그 학년이 대상인 글**을 남긴다. 전 학년 대상 글도 포함한다.
 *  - 필터 'none'('해당 없음')은 학년 대상이 따로 적히지 않은 글만 남긴다.
 */

export type GradeFilterKey = 'all' | '1' | '2' | '3' | 'none';

export interface GradeFilterOption {
  key: GradeFilterKey;
  label: string;
  /** 접근성 라벨·설명에 쓰는 긴 이름 */
  description: string;
}

export const NOTICE_GRADE_FILTERS: GradeFilterOption[] = [
  { key: 'all', label: '전체', description: '모든 학년 공지' },
  { key: '1', label: '1학년', description: '1학년 대상 공지' },
  { key: '2', label: '2학년', description: '2학년 대상 공지' },
  { key: '3', label: '3학년', description: '3학년 대상 공지' },
  { key: 'none', label: '해당 없음', description: '학년 대상이 따로 없는 공지' },
];

export const NEWSLETTER_GRADE_FILTERS: GradeFilterOption[] = [
  { key: 'all', label: '전체', description: '모든 학년 가정통신문' },
  { key: '1', label: '1학년', description: '1학년 대상 가정통신문' },
  { key: '2', label: '2학년', description: '2학년 대상 가정통신문' },
  { key: '3', label: '3학년', description: '3학년 대상 가정통신문' },
];

interface GradeTargeted {
  /** 새 배열 필드 — 없으면 `targetGrade`(단일)를 본다 */
  targetGrades?: number[] | null;
  /** 기존 단일 학년 필드 (가정통신문) */
  targetGrade?: number | null;
}

/** 글의 대상 학년 배열 — 없으면 빈 배열(= 전 학년) */
export function targetGradesOf(item: GradeTargeted): number[] {
  const grades = item.targetGrades;
  if (Array.isArray(grades) && grades.length > 0) {
    return grades.filter((grade) => Number.isInteger(grade) && grade >= 1 && grade <= 3);
  }
  if (typeof item.targetGrade === 'number' && item.targetGrade >= 1 && item.targetGrade <= 3) {
    return [item.targetGrade];
  }
  return [];
}

/** 학년 배열 → '전 학년' · '1·2학년' · '3학년' */
export function targetGradesLabel(grades: number[]): string {
  if (grades.length === 0) return '전 학년';
  return `${grades.join('·')}학년`;
}

/** 필터에 맞는 글인지 */
export function matchesGradeFilter(item: GradeTargeted, filter: GradeFilterKey): boolean {
  const grades = targetGradesOf(item);
  if (filter === 'all') return true;
  if (filter === 'none') return grades.length === 0;
  const grade = Number(filter);
  // 학년 지정이 없으면 전 학년 대상이므로 어느 학년 필터에도 들어간다.
  return grades.length === 0 || grades.includes(grade);
}

/** 서버·샘플에서 온 학년 배열을 안전하게 정리한다 (1~3만, 중복 제거) */
export function sanitizeGrades(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  const grades = value
    .map((item) => (typeof item === 'number' ? item : Number(item)))
    .filter((item) => Number.isInteger(item) && item >= 1 && item <= 3);
  return Array.from(new Set(grades)).sort((a, b) => a - b);
}
