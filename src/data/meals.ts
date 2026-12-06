/**
 * 급식 데이터 — NEIS 응답과 **학교 홈페이지 식단 스냅샷**을 같은 `Meal` 모양으로 만든다.
 *
 * - `neisAdapter.meals()` : 인증키가 있으면 NEIS `mealServiceDietInfo` (실시간)
 * - 이 파일의 `snapshotMeals()` : 인증키가 없거나 호출이 실패했을 때 쓰는 학교 홈페이지 스냅샷
 * - 화면은 `dishes`(이름 목록)와 `dishItems`(접시별 알레르기 번호)만 본다.
 *   `dishItems`가 없으면 `dishes`로 대신한다 (`mealDishes`).
 */

import type { Meal, MealDish } from '../types';
import { MEAL_SNAPSHOT, MEAL_SNAPSHOT_RANGE, type MealSnapshotEntry } from './mealSnapshot';
import { extractAllergens, parseAllergenNumbers, stripAllergenMarks } from './allergens';

export { MEAL_SNAPSHOT_RANGE };

/** 화면 하단에 밝히는 스냅샷 출처 */
export const MEAL_SNAPSHOT_NOTE = `학교 홈페이지 식단(${MEAL_SNAPSHOT_RANGE.from} ~ ${MEAL_SNAPSHOT_RANGE.to} 조회분)`;

/** 메뉴 원문 줄들 → 접시별 이름·알레르기 번호 */
export function buildDishItems(lines: string[]): MealDish[] {
  return lines
    .map((line) => ({
      name: stripAllergenMarks(line),
      allergens: parseAllergenNumbers(line),
    }))
    .filter((dish) => dish.name.length > 0);
}

/** 스냅샷 한 건 → `Meal` */
export function mealFromSnapshot(entry: MealSnapshotEntry): Meal {
  const dishItems = buildDishItems(entry.dishes);
  return {
    date: entry.date,
    type: '중식',
    calories: entry.calories,
    dishes: dishItems.map((dish) => dish.name),
    dishItems,
    allergens: extractAllergens(entry.dishes),
  };
}

/** 기간(YYYY-MM-DD, 양끝 포함) 안의 스냅샷 식단 */
export function snapshotMeals(fromIso: string, toIso: string): Meal[] {
  return MEAL_SNAPSHOT.filter((entry) => entry.date >= fromIso && entry.date <= toIso)
    .map(mealFromSnapshot)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 그 날짜의 급식 (없으면 null — 주말·공휴일·방학) */
export function mealOn(meals: Meal[], iso: string): Meal | null {
  return meals.find((meal) => meal.date === iso) ?? null;
}

/** 그 날짜 **다음**의 급식 (오늘 급식이 없을 때 '다음 급식일') */
export function nextMealAfter(meals: Meal[], iso: string): Meal | null {
  const next = meals
    .filter((meal) => meal.date > iso)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  return next ?? null;
}

/** 기간 안의 급식 */
export function mealsInRange(meals: Meal[], fromIso: string, toIso: string): Meal[] {
  return meals.filter((meal) => meal.date >= fromIso && meal.date <= toIso);
}

/** `dishItems`가 없는 응답(예전 타입)을 화면이 쓸 수 있게 맞춘다 */
export function mealDishes(meal: Meal): MealDish[] {
  if (meal.dishItems && meal.dishItems.length > 0) return meal.dishItems;
  return meal.dishes.map((name) => ({ name: stripAllergenMarks(name), allergens: [] }));
}

/** 그 급식에서 내 알레르기와 겹치는 접시만 */
export function conflictingDishes(meal: Meal, mine: string[]): MealDish[] {
  if (mine.length === 0) return [];
  const mineSet = new Set(mine.map(String));
  return mealDishes(meal).filter((dish) => dish.allergens.some((no) => mineSet.has(String(no))));
}

/** 급식 한 끼에 내 알레르기가 든 접시가 있는지 */
export function hasConflict(meal: Meal, mine: string[]): boolean {
  return conflictingDishes(meal, mine).length > 0;
}
