// A rendered page as text for a snapshot. React numbers its generated ids in mount order, so they are renamed in
// the order they appear: the snapshot still holds which label belongs to which field, not how many ids came before.
const REACT_ID = /_r_[0-9a-z]+_/g;

export function layoutOf(container) {
  const renamed = new Map();
  return container.innerHTML.replace(REACT_ID, (reactId) => {
    if (!renamed.has(reactId)) {
      renamed.set(reactId, `react-id-${renamed.size + 1}`);
    }
    return renamed.get(reactId);
  });
}
