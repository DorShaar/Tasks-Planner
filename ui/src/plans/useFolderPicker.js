import { useCallback, useEffect, useState } from 'react';
import * as api from '../api/plannerApi';

export const PLANS_FOLDER_PATH = '';

/** The picker opens a folder anew on each click and hands on only one that can take a plan. */
export default function useFolderPicker(onPicked) {
  const [listing, setListing] = useState(null);
  const [errors, setErrors] = useState([]);
  const [newName, setNewName] = useState('');

  const open = useCallback(async (path) => {
    const result = await api.browse(path);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setListing(result.data);
    setErrors([]);
    onPicked(result.data.canHoldPlan ? result.data : null);
  }, [onPicked]);

  useEffect(() => {
    open(PLANS_FOLDER_PATH);
  }, [open]);

  const make = async (event) => {
    event.preventDefault();
    const result = await api.makeDirectory(listing?.path ?? PLANS_FOLDER_PATH, newName.trim());
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setNewName('');
    await open(result.data.path);
  };

  const changeNewName = (event) => setNewName(event.target.value);

  const segments = listing?.path ? listing.path.split('/') : [];
  const hasParent = listing !== null && listing.parent !== null && listing.parent !== undefined;
  const canMake = newName.trim() !== '';

  return { listing, errors, newName, segments, hasParent, canMake, open, make, changeNewName };
}
