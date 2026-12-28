export const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const
export const nutrients = ['kcal', 'protein', 'carbs', 'fat'] as const
export type Nutrient = (typeof nutrients)[number]
export type FoodEntry = {
  id: string
  name: string
  kind: 'Food' | 'Drink'
  meal: (typeof meals)[number]
  date: string
  time: string
  portion: string
  servings: number
  notes: string
} & Partial<Record<Nutrient, number>>

// Missing label values are unknown. A label reporting zero is a known value.
export function summary(entries: FoodEntry[]) {
  return nutrients.map((key) => {
    let count = 0,
      total = 0
    for (const item of entries) {
      const n = item[key]
      if (n !== undefined) {
        total += n * item.servings
        count++
      }
    }
    return { key, count, value: count ? Math.round(total * 100) / 100 : undefined }
  })
}
export function foodDay(entries: FoodEntry[], date: string) {
  return entries.filter((e) => e.date === date).sort((a, b) => a.time.localeCompare(b.time))
}
