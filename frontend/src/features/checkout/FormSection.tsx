import type { ReactNode } from 'react';

type FormSectionProps = {
  title: string;
  action?: ReactNode;
  children: ReactNode;
};

// The legend must be a direct child of the fieldset to name the group, so the optional
// action sits in the top right corner instead of sharing a wrapper with it.
export function FormSection({ title, action, children }: FormSectionProps) {
  return (
    <fieldset className="relative flex min-w-0 flex-col gap-3">
      <legend className="mb-3 font-heading text-base font-semibold">{title}</legend>
      {action && <div className="absolute -top-9 right-0 flex h-6 items-center">{action}</div>}
      {children}
    </fieldset>
  );
}
