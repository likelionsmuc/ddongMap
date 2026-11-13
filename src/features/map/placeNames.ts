/**
 * 카카오 로컬 API 결과 → 건물 이름 추천값 (서버 전용으로 쓰지만 순수 함수라 테스트하기 쉽게 따로 둔다).
 *
 * 좌표→주소 변환의 building_name 은 캠퍼스·단지처럼 큰 곳이면 그곳 전체 이름이다
 * (예: 상명대 안 어느 건물을 찍어도 "상명대학교천안캠퍼스"). 그래서 그 이름으로 주변 장소를 검색해
 * "상명대학교 천안캠퍼스 한누리관" 처럼 그 아래에 딸린 건물 이름을 찾는다.
 */

const MAX_NAME_LENGTH = 50;

/** 건물로 보이는 이름만 (주변 검색에 학과·연구소·가게·주차장·ATM 도 섞여 나온다) */
const BUILDING_SUFFIX = /(관|홀|강당|센터|타워|학사|동|빌딩|회관|청사|도서관|기숙사|생활관)\d*$/;

const compact = (s: string) => s.replace(/\s+/g, "");

/**
 * 주변 장소 검색어. building_name 그대로 + "OO대학교" 까지 (캠퍼스 이름이 붙은 장소만 찾으면
 * "상명대학교 종합실기관1" 처럼 학교 이름만 붙은 건물이 빠진다)
 */
export function placeSearchQueries(buildingName: string | null): string[] {
  if (!buildingName) return [];
  const university = buildingName.match(/^.+?대학교/)?.[0];
  return [...new Set([buildingName, university].filter((q): q is string => !!q))];
}

/**
 * 장소 이름에서 앞쪽의 큰 장소 이름(parents)을 떼어 낸 딸린 건물 이름. 딸린 건물이 아니면 null.
 * - ("상명대학교 천안캠퍼스 한누리관", ["상명대학교천안캠퍼스"]) → "한누리관"
 * - ("상명대학교 간호학과", …) → null (건물이 아님)
 * - ("CU 상명대천안점", …) → null (큰 장소 이름으로 시작하지 않음)
 */
export function subBuildingName(placeName: string, parents: string[]): string | null {
  const targets = parents.map(compact).filter(Boolean);
  const tokens = placeName.trim().split(/\s+/);
  let consumed = "";
  let i = 0;
  while (i < tokens.length - 1 && targets.some((p) => p.startsWith(consumed + tokens[i]))) {
    consumed += tokens[i];
    i += 1;
  }
  if (i === 0) return null;
  const name = tokens.slice(i).join(" ");
  if (name.length < 2 || name.length > MAX_NAME_LENGTH || !BUILDING_SUFFIX.test(name)) return null;
  return name;
}

/**
 * 추천 이름 목록 (가까운 순). 딸린 건물을 찾았으면 그것만, 못 찾았으면 building_name 자체
 * (예: "천안역", "잠실역2호선"). 둘 다 없으면 빈 목록 — 사용자가 직접 적는다.
 */
export function suggestBuildingNames(
  buildingName: string | null,
  placeNames: string[],
  max = 5,
): string[] {
  const parents = placeSearchQueries(buildingName);
  const subs = placeNames
    .map((p) => subBuildingName(p, parents))
    .filter((n): n is string => n !== null);
  if (subs.length > 0) return [...new Set(subs)].slice(0, max);
  const own = buildingName?.trim();
  return own && own.length >= 2 && own.length <= MAX_NAME_LENGTH ? [own] : [];
}
