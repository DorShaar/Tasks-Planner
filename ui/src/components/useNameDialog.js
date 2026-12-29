import { useEffect, useState } from 'react';

/** The typed name starts again from initialName each time the dialog opens. */
export default function useNameDialog({ open, initialName, onClose, onSubmit }) {
  const [name, setName] = useState('');
  const [errors, setErrors] = useState([]);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialName ?? '');
      setErrors([]);
    }
  }, [open, initialName]);

  const changeName = (event) => setName(event.target.value);

  const submit = async (event) => {
    event.preventDefault();
    setIsBusy(true);
    const result = await onSubmit(name.trim());
    setIsBusy(false);
    if (result.ok) {
      onClose();
      return;
    }
    setErrors(result.errors);
  };

  const canSubmit = !isBusy && name.trim() !== '';

  return { name, changeName, errors, canSubmit, submit };
}
