/** Lower number = earlier on the POS menu grid (within category). */
const POS_MENU_DISPLAY_ORDER: Record<string, number> = {
  "Chicken Sisig": 1,
  Inasal: 2,
  Barkadahan: 3,
};

export function comparePosMenuDisplayOrder(aName: string, bName: string): number {
  const ao = POS_MENU_DISPLAY_ORDER[aName] ?? 1000;
  const bo = POS_MENU_DISPLAY_ORDER[bName] ?? 1000;
  if (ao !== bo) return ao - bo;
  return aName.localeCompare(bName);
}