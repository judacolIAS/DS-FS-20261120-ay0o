import { FormProvider } from 'react-hook-form';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/shared/forms/text-field';
import { useZodForm } from '@/shared/forms/use-zod-form';
import { iniciarSesionSchema } from './esquema';
import { useSesion } from './sesion-contexto';

/** Sesión de prueba: el token se genera fuera de la app (`pnpm token:lider`). No hay proveedor de login. */
export function IniciarSesionForm() {
  const { iniciarSesion, motivoCierre } = useSesion();
  const formulario = useZodForm(iniciarSesionSchema, { token: '' });

  return (
    <section aria-labelledby="titulo-sesion" className="max-w-xl space-y-4">
      <h2 id="titulo-sesion" className="text-lg font-semibold">
        Iniciar sesión de prueba
      </h2>
      {motivoCierre !== undefined && (
        <Alert variant="destructive">
          <AlertDescription className="text-foreground!">{motivoCierre}</AlertDescription>
        </Alert>
      )}
      <p className="text-muted-foreground text-sm">
        Genera un token con <code>pnpm token:lider --zona Z-112</code> y pégalo aquí. Se guarda solo
        en la memoria de esta pestaña: al cerrarla, recargarla o cerrar sesión se descarta junto con
        el borrador del pedido.
      </p>
      <FormProvider {...formulario}>
        <form
          noValidate
          onSubmit={formulario.handleSubmit(({ token }) => iniciarSesion(token))}
          className="space-y-4"
        >
          <TextField
            name="token"
            label="Token de prueba (JWT HS256)"
            type="password"
            autoComplete="off"
            required
          />
          <Button type="submit">Iniciar sesión</Button>
        </form>
      </FormProvider>
    </section>
  );
}
