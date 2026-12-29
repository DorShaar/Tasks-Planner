import { useEffect, useState } from 'react';

/** Every feature starts ticked as delivered each time the dialog opens. */
export default function useDoneDialog({ open, task }) {
  const [deliveredByName, setDeliveredByName] = useState({});

  useEffect(() => {
    if (open) {
      setDeliveredByName(Object.fromEntries(task.features.map((feature) => [feature.name, true])));
    }
  }, [open, task]);

  const isDelivered = (feature) => deliveredByName[feature.name] ?? false;
  const markDelivered = (feature, isNowDelivered) => (
    setDeliveredByName({ ...deliveredByName, [feature.name]: isNowDelivered }));

  return { deliveredByName, isDelivered, markDelivered };
}
