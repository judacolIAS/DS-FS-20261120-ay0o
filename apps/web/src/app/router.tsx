import { createBrowserRouter } from 'react-router-dom';
import { HomePage } from '@/features/home/home-page';
import { PedidoCampanaPage } from '@/features/pedido-campana/pedido-campana-page';
import { NotFoundPage } from '@/features/not-found/not-found-page';
import { SystemStatusPage } from '@/features/system-status/system-status-page';
import { RouteError } from './route-error';
import type { RouteHandle } from './route-handle';
import { RootLayout } from './root-layout';

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      {
        // Pathless: render errors appear inside the layout, keeping navigation usable.
        errorElement: <RouteError />,
        children: [
          { index: true, element: <HomePage />, handle: { title: 'Home' } satisfies RouteHandle },
          {
            path: 'pedido-campana',
            element: <PedidoCampanaPage />,
            handle: { title: 'Pedido de campaña' } satisfies RouteHandle,
          },
          {
            path: 'system-status',
            element: <SystemStatusPage />,
            handle: { title: 'System status' } satisfies RouteHandle,
          },
          {
            path: '*',
            element: <NotFoundPage />,
            handle: { title: 'Page not found' } satisfies RouteHandle,
          },
        ],
      },
    ],
  },
]);
