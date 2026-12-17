import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormProvider } from 'react-hook-form';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiError } from '@/shared/api/api-error';
import { renderWithQuery } from '@/test/render';
import { runAxe } from '@/test/axe';
import { applyApiErrors } from './apply-api-errors';
import { TextField } from './text-field';
import { useZodForm } from './use-zod-form';

// Generic fixture: exercises the form conventions, not any business rule.
const schema = z.object({ title: z.string().min(3, 'Title must have at least 3 characters') });
const FIELDS = ['title'] as const;

function Fixture({ submitError }: { submitError?: ApiError }) {
  const form = useZodForm(schema, { title: '' });
  const [submitted, setSubmitted] = useState<string>();
  const [rootError, setRootError] = useState<string>();

  return (
    <FormProvider {...form}>
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          if (submitError) {
            setRootError(applyApiErrors(submitError, form.setError, FIELDS));
            return;
          }
          setSubmitted(values.title);
        })}
      >
        <TextField name="title" label="Title" description="Shown in lists" required />
        <button type="submit">Save</button>
        {rootError !== undefined && <p role="alert">{rootError}</p>}
        {submitted !== undefined && <p role="status">Saved {submitted}</p>}
      </form>
    </FormProvider>
  );
}

describe('form conventions', () => {
  it('labels the field, links the hint, and has no automated a11y violations', async () => {
    const { container } = renderWithQuery(<Fixture />);
    const input = screen.getByLabelText(/Title/);
    expect(screen.getByText('(required)')).toBeInTheDocument();
    expect(input).toHaveAccessibleDescription('Shown in lists');
    expect(input).toBeRequired();
    expect(await runAxe(container)).toEqual([]);
  });

  it('shows the validation message, marks the field invalid and focuses it on a failed submit', async () => {
    const user = userEvent.setup();
    const { container } = renderWithQuery(<Fixture />);

    await user.type(screen.getByLabelText(/Title/), 'ab');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const input = screen.getByLabelText(/Title/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveFocus();
    expect(input).toHaveAccessibleDescription(
      'Shown in lists Title must have at least 3 characters',
    );
    expect(await runAxe(container)).toEqual([]);
  });

  it('submits the parsed values once valid', async () => {
    const user = userEvent.setup();
    renderWithQuery(<Fixture />);
    await user.type(screen.getByLabelText(/Title/), 'abc');
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('status')).toHaveTextContent('Saved abc');
  });

  it('maps backend field errors onto the field', async () => {
    const user = userEvent.setup();
    const error = new ApiError({
      kind: 'http',
      title: 'Bad Request',
      detail: 'Request validation failed.',
      status: 400,
      issues: [{ field: 'title', messages: ['title already exists'] }],
    });
    renderWithQuery(<Fixture submitError={error} />);

    await user.type(screen.getByLabelText(/Title/), 'abc');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('title already exists')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('returns a form-level message for unmapped or unexpected errors without leaking internals', () => {
    const unmapped = new ApiError({
      kind: 'http',
      title: 'Conflict',
      detail: 'Version conflict.',
      status: 409,
      issues: [{ field: 'other', messages: ['x'] }],
    });
    const noop = () => undefined;
    expect(applyApiErrors(unmapped, noop, FIELDS)).toBe('Version conflict.');
    expect(applyApiErrors(new Error('db password=secret'), noop, FIELDS)).toBe(
      'An unexpected error occurred. Please try again.',
    );
  });
});
