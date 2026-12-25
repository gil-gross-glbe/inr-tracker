import { INRResult } from '../types';
import { saveINRResultsLocal } from './localStorage';

export const mergeINRResults = (existing: INRResult[], incoming: INRResult[]): INRResult[] => {
  const incomingIds = new Set(incoming.map((result) => result.id));
  return [...existing.filter((result) => !incomingIds.has(result.id)), ...incoming]
    .sort((a, b) => a.createdAt - b.createdAt);
};

export const removeINRResult = (existing: INRResult[], id: string): INRResult[] => {
  return existing.filter((result) => result.id !== id);
};

export const sortINRResultsNewestFirst = (results: INRResult[]): INRResult[] => {
  return [...results].sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) return dateDiff;
    return b.createdAt - a.createdAt;
  });
};

export const sanitizeINRResult = (result: INRResult): INRResult => {
  const sanitized: INRResult = {
    id: result.id,
    date: result.date,
    value: result.value,
    weeklyDoseMg: result.weeklyDoseMg,
    weeklyDoseOverridden: result.weeklyDoseOverridden,
    createdAt: result.createdAt,
  };
  const notes = result.notes?.trim();
  if (notes) {
    sanitized.notes = notes;
  }
  return sanitized;
};

export const toFirestoreINRPayload = (result: INRResult): INRResult => {
  return sanitizeINRResult(result);
};

export const persistGuestINRResults = (results: INRResult[]): void => {
  saveINRResultsLocal(results.map(sanitizeINRResult));
};
