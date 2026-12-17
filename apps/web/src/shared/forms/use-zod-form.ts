import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, type DefaultValues, type UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';

/**
 * Form convention: a Zod schema is the single source of truth for validation
 * and types. Validate on blur, then on change once a field has been touched.
 * Render `<form noValidate>` so Zod messages replace native browser bubbles.
 */
export function useZodForm<
  TSchema extends z.ZodType<Record<string, unknown>, Record<string, unknown>>,
>(
  schema: TSchema,
  defaultValues: DefaultValues<z.input<TSchema>>,
): UseFormReturn<z.input<TSchema>, unknown, z.output<TSchema>> {
  return useForm<z.input<TSchema>, unknown, z.output<TSchema>>({
    resolver: zodResolver(schema),
    defaultValues,
    mode: 'onTouched',
  });
}
