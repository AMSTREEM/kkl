import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-xs font-medium transition-[transform,color,background-color,border-color,box-shadow] duration-150 active:scale-[0.98] cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-accent-hover',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-surface-muted border border-border',
        outline:
          'bg-surface text-foreground border border-rule-strong hover:bg-surface-muted',
        ghost: 'text-ink-secondary hover:text-foreground hover:bg-surface-muted',
        destructive:
          'bg-destructive text-destructive-foreground hover:opacity-90',
        destructiveOutline:
          'bg-transparent text-destructive border border-destructive/35 hover:bg-destructive/10',
      },
      size: {
        default: 'min-h-[40px] px-4 py-2',
        sm: 'min-h-[34px] px-3 py-1.5 text-[11px]',
        lg: 'min-h-[44px] px-6 py-2.5 text-sm',
        icon: 'h-10 w-10 p-0',
        touch: 'min-h-[44px] px-5 py-2.5 text-xs',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type = 'button', ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        type={asChild ? undefined : type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { buttonVariants };
