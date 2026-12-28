/**
 * How the books move: in step s, book b is with player (b + result[s]) % players.
 * No number comes twice, so nobody gets a book back. As few distances as possible repeat,
 * so that people hand their books to someone else each time.
 */
export function passing(players: number, steps: number): number[] {
  for (let repeats = 0; ; repeats++) {
    const found = search(players, steps, repeats);
    if (found) return found;
  }
}

function search(players: number, steps: number, repeats: number): number[] | undefined {
  const places = [0];
  const visited = new Set(places);
  const distances = new Set<number>();
  let tries = 20_000;
  const go = (left: number): boolean => {
    if (places.length === steps) return true;
    if (!tries--) return false;
    const at = places.at(-1)!;
    // Far and near in turn, 0, 1, -1, 2, -2, which solves it for even numbers
    for (let i = 1; i < players; i++) {
      const distance = places.length % 2 ? i : players - i;
      const next = (at + distance) % players;
      const again = distances.has(distance);
      if (visited.has(next) || (again && !left)) continue;
      places.push(next);
      visited.add(next);
      distances.add(distance);
      if (go(left - Number(again))) return true;
      if (tries <= 0) return false;
      places.pop();
      visited.delete(next);
      if (!again) distances.delete(distance);
    }
    return false;
  };
  return go(repeats) ? places : undefined;
}
