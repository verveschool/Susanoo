/** @template {{id:string}} T @param {T[]} people @param {string} query */
export function matching(people, query) {
  const terms = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  return people.filter(({id, ...profile}) => {
    const text = Object.values(profile).join(" ").toLowerCase();
    return terms.every(term => text.includes(term));
  });
}
