import * as React from 'react';
import { cn } from '../../lib/utils';

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = 'text', ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      'flex min-h-[42px] w-full rounded-xl border border-input bg-canvas px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground placeholder:transition-opacity placeholder:duration-150 focus:placeholder:opacity-55 transition-[border-color,box-shadow,background-color] duration-150 focus-visible:outline-none focus-visible:border-rule-strong focus-visible:ring-2 focus-visible:ring-accent/30 disabled:cursor-not-allowed disabled:opacity-50',
      className
    )}
    {...props}
  />
));
Input.displayName = 'Input';
