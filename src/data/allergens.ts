/**
 * 알레르기 유발 식품 번호(①~⑲) — 학교 급식식단·NEIS 공통 표기
 *
 * 범례 출처: 동해중학교 홈페이지 「오늘의식단」 상단 안내
 *   ① 난류 ② 우유 ③ 메밀 ④ 땅콩 ⑤ 대두 ⑥ 밀 ⑦ 고등어 ⑧ 게 ⑨ 새우 ⑩ 돼지고기
 *   ⑪ 복숭아 ⑫ 토마토 ⑬ 아황산류 ⑭ 호두 ⑮ 닭고기 ⑯ 쇠고기 ⑰ 오징어
 *   ⑱ 조개류(굴·전복·홍합 포함) ⑲ 잣
 *
 * 메뉴 줄은 '닭개장 (5.6.15)'처럼 이름 끝에 번호가 붙는다. 번호를 지우면 알레르기 경고를
 * 만들 수 없으므로, 파싱은 여기서만 하고 화면은 `MealDish.allergens`만 본다.
 */

export interface AllergenInfo {
  /** 1 ~ 19 */
  no: number;
  /** 범례 이름 */
  name: string;
  /** 좁은 칸(월간 달력·배지)에 쓰는 더 짧은 이름 */
  short: string;
}

export const ALLERGENS: AllergenInfo[] = [
  { no: 1, name: '난류', short: '난류' },
  { no: 2, name: '우유', short: '우유' },
  { no: 3, name: '메밀', short: '메밀' },
  { no: 4, name: '땅콩', short: '땅콩' },
  { no: 5, name: '대두', short: '대두' },
  { no: 6, name: '밀', short: '밀' },
  { no: 7, name: '고등어', short: '고등어' },
  { no: 8, name: '게', short: '게' },
  { no: 9, name: '새우', short: '새우' },
  { no: 10, name: '돼지고기', short: '돼지' },
  { no: 11, name: '복숭아', short: '복숭아' },
  { no: 12, name: '토마토', short: '토마토' },
  { no: 13, name: '아황산류', short: '아황산' },
  { no: 14, name: '호두', short: '호두' },
  { no: 15, name: '닭고기', short: '닭고기' },
  { no: 16, name: '쇠고기', short: '쇠고기' },
  { no: 17, name: '오징어', short: '오징어' },
  { no: 18, name: '조개류', short: '조개류' },
  { no: 19, name: '잣', short: '잣' },
];

const BY_NO = new Map(ALLERGENS.map((allergen) => [String(allergen.no), allergen]));

/** 번호 → 범례 이름. 모르는 번호는 '기타' */
export function allergenName(no: string): string {
  return BY_NO.get(String(no))?.name ?? '기타';
}

/** 번호 → 짧은 이름 */
export function allergenShort(no: string): string {
  return BY_NO.get(String(no))?.short ?? '기타';
}

/** 번호 목록 → '우유 · 대두' */
export function describeAllergens(numbers: string[]): string {
  return numbers.map(allergenName).join(' · ');
}

/** '1.5.6' · '(1, 5, 6)' 같은 표기에서 1~19 번호만 뽑는다 */
export function parseAllergenNumbers(raw: string): string[] {
  const found = new Set<string>();
  const groups = raw.match(/\(([\d.\s,]+)\)/g) ?? [];
  for (const group of groups) {
    for (const token of group.replace(/[()]/g, '').split(/[.,\s]+/)) {
      const value = Number(token);
      if (Number.isInteger(value) && value >= 1 && value <= 19) found.add(String(value));
    }
  }
  return Array.from(found).sort((a, b) => Number(a) - Number(b));
}

/** 메뉴 이름 끝의 알레르기 번호 '(1.5.6)'를 떼어 낸다 — 화면에는 이름만 */
export function stripAllergenMarks(dish: string): string {
  return dish
    .replace(/\s*\([\d.\s,]+\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** 여러 메뉴의 번호를 합쳐 1~19 순으로 (카드 하단 '함유' 줄) */
export function extractAllergens(dishes: string[]): string[] {
  const found = new Set<string>();
  for (const dish of dishes) {
    for (const no of parseAllergenNumbers(dish)) found.add(no);
  }
  return Array.from(found).sort((a, b) => Number(a) - Number(b));
}

/** 내 알레르기와 겹치는 번호만 (메뉴 하나 기준) */
export function matchingAllergens(numbers: string[], mine: string[]): string[] {
  if (mine.length === 0) return [];
  const mineSet = new Set(mine.map(String));
  return numbers.filter((no) => mineSet.has(String(no)));
}

/** 내가 설정한 번호를 '①우유 · ⑤대두'처럼 */
export function summarizeMine(mine: string[], separator = ' · '): string {
  return mine
    .slice()
    .sort((a, b) => Number(a) - Number(b))
    .map((no) => allergenName(no))
    .join(separator);
}
