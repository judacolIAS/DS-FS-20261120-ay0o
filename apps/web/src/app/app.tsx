import { RouterProvider } from 'react-router-dom';
import { AppErrorBoundary } from './app-error-boundary';
import { Providers } from './providers';
import { router } from './router';

export function App() {
  return (
    <AppErrorBoundary>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </AppErrorBoundary>
  );
}
