import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Combines conditional class names and resolves Tailwind conflicts. */
export function cn(...classInputs: ClassValue[]): string {
  return twMerge(clsx(classInputs));
}
