import { Toaster as Sonner, type ToasterProps } from 'sonner';

export function Toaster({ ...props }: ToasterProps) {
  return (
    <Sonner
      position="bottom-right"
      duration={5000}
      visibleToasts={3}
      closeButton
      className="toaster group z-[60]"
      offset={{ bottom: 20, right: 20 }}
      mobileOffset={{ bottom: 76, left: 16, right: 16 }}
      toastOptions={{
        classNames: {
          toast:
            'group toast rounded-lg border border-border bg-popover text-popover-foreground shadow-lg text-xs font-sans',
          title: 'font-medium text-foreground',
          description: 'text-muted-foreground',
          actionButton:
            'rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90',
          cancelButton:
            'rounded-md bg-muted px-2.5 py-1 text-[11px] font-medium text-foreground',
          closeButton:
            'border border-border bg-card text-muted-foreground hover:text-foreground',
          success: 'border-success/30 bg-success-subtle text-success',
          error: 'border-destructive/30 bg-destructive-subtle text-destructive',
          warning: 'border-warning/30 bg-warning-subtle text-warning',
          info: 'border-info/30 bg-info-subtle text-info',
        },
      }}
      {...props}
    />
  );
}
