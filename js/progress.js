// Progress is counted on top-level tasks only: a bar's percentage and its "4 av 9 klara" caption always come from the same two numbers.
// Subtasks show their own count inside their task.

export const topLevel = (tasks) => tasks.filter((t) => !t.parent_id);
export const subtasksOf = (tasks, id) => tasks.filter((t) => t.parent_id === id).sort((a, b) => a.priority - b.priority);

export function count(tasks) {
  const total = tasks.length, done = tasks.filter((t) => t.done).length;
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

export const areaProgress = (tasks, areaId) => count(topLevel(tasks).filter((t) => t.area_id === areaId));

export function phaseProgress(tasks, areas, phase) {
  const ids = new Set(areas.filter((a) => a.phase === phase).map((a) => a.id));
  return count(topLevel(tasks).filter((t) => ids.has(t.area_id)));
}

/** Open top-level tasks, most important first. */
export const openByPriority = (tasks) => topLevel(tasks).filter((t) => !t.done).sort((a, b) => a.priority - b.priority || a.created_at.localeCompare(b.created_at));

/** Drag-to-reorder: `pool` is the list the task is ordered within (by priority), prevId/nextId the rows it was dropped between.
 *  Returns the priority writes needed: one in-between value when there is room, else the pool renumbered 10, 20, 30… */
export function moveTo(pool, id, prevId, nextId) {
  const moved = pool.find((t) => t.id === id);
  const rest = pool.filter((t) => t.id !== id);
  const idx = (ref) => rest.findIndex((t) => t.id === ref);
  const at = idx(prevId) >= 0 ? idx(prevId) + 1 : idx(nextId) >= 0 ? idx(nextId) : rest.length;
  const before = rest[at - 1], after = rest[at];
  let p;
  if (!before && !after) return [];
  if (!before) p = after.priority - 10;
  else if (!after) p = before.priority + 10;
  else if (after.priority - before.priority > 1) p = Math.floor((before.priority + after.priority) / 2);
  if (p !== undefined) return p === moved.priority ? [] : [{ id, priority: p }];
  const old = new Map(pool.map((t) => [t.id, t.priority]));
  return [...rest.slice(0, at), moved, ...rest.slice(at)].map((t, i) => ({ id: t.id, priority: (i + 1) * 10 })).filter((u) => old.get(u.id) !== u.priority);
}
