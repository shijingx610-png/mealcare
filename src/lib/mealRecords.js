export function updateMealItems(meals, day, meal, update) {
  const dayMeals = meals[day] || { breakfast: [], lunch: [], dinner: [], snack: [] };
  const items = dayMeals[meal] || [];
  const nextItems = update(items);
  if (nextItems === items) return meals;
  return { ...meals, [day]: { ...dayMeals, [meal]: nextItems } };
}

export function removeMealItem(meals, { day, meal, item }) {
  return updateMealItems(meals, day, meal, items => {
    const index = items.indexOf(item);
    if (index === -1) return items;
    return [...items.slice(0, index), ...items.slice(index + 1)];
  });
}

export function restoreMealItem(meals, { day, meal, item, index }) {
  return updateMealItems(meals, day, meal, items => {
    if (items.some(current => current === item || (item.uid && current.uid === item.uid))) return items;
    return [...items.slice(0, index), item, ...items.slice(index)];
  });
}
