import { useId, type ComponentProps } from 'react';
import { useFormContext } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface TextFieldProps extends Pick<
  ComponentProps<'input'>,
  'type' | 'autoComplete' | 'inputMode' | 'placeholder'
> {
  name: string;
  label: string;
  description?: string;
  required?: boolean;
}

/**
 * Labelled input bound to the surrounding `FormProvider`. Label, hint and
 * error are programmatically associated (`aria-describedby`, `aria-invalid`);
 * React Hook Form moves focus to the first invalid field on a failed submit.
 */
export function TextField({ name, label, description, required, ...inputProps }: TextFieldProps) {
  const id = useId();
  const { register, getFieldState, formState } = useFormContext();
  const message = getFieldState(name, formState).error?.message;
  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;
  const describedBy =
    [description !== undefined && descriptionId, message !== undefined && errorId]
      .filter((value) => value !== false)
      .join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required === true && (
          <span className="text-muted-foreground font-normal"> (required)</span>
        )}
      </Label>
      {description !== undefined && (
        <p id={descriptionId} className="text-muted-foreground text-sm">
          {description}
        </p>
      )}
      <Input
        id={id}
        aria-invalid={message !== undefined}
        aria-describedby={describedBy}
        aria-required={required}
        {...inputProps}
        {...register(name)}
      />
      {message !== undefined && (
        <p id={errorId} className="text-destructive text-sm">
          {message}
        </p>
      )}
    </div>
  );
}
