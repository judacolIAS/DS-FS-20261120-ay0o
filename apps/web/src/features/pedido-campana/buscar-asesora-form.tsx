import { FormProvider } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { TextField } from '@/shared/forms/text-field';
import { useZodForm } from '@/shared/forms/use-zod-form';
import { buscarAsesoraSchema } from './esquema';

interface Props {
  alBuscar: (codigo: string) => void;
  deshabilitado: boolean;
}

export function BuscarAsesoraForm({ alBuscar, deshabilitado }: Props) {
  const formulario = useZodForm(buscarAsesoraSchema, { codigo: '' });
  return (
    <FormProvider {...formulario}>
      <form
        noValidate
        role="search"
        aria-label="Buscar asesora"
        onSubmit={formulario.handleSubmit(({ codigo }) => alBuscar(codigo))}
        className="flex flex-wrap items-end gap-3"
      >
        <fieldset disabled={deshabilitado} className="flex flex-wrap items-end gap-3">
          <div className="w-64 max-w-full">
            <TextField
              name="codigo"
              label="Código de asesora"
              description="Ejemplo: A-10233"
              autoComplete="off"
              required
            />
          </div>
          <Button type="submit">Buscar</Button>
        </fieldset>
      </form>
    </FormProvider>
  );
}
