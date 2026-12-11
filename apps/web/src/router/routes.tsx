import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';
import { AppLayout } from '@/layouts/AppLayout';
import { AuthLayout } from '@/layouts/AuthLayout';
import { NotFoundPage } from '@/components/NotFoundPage';
import { RouteError } from '@/components/RouteError';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { PendienteValidacionPage } from '@/features/auth/pages/PendienteValidacionPage';
import { RecuperarPasswordPage } from '@/features/auth/pages/RecuperarPasswordPage';
import { OAuthCompletarPage } from '@/features/auth/pages/OAuthCompletarPage';
import { RegistroPage } from '@/features/auth/pages/RegistroPage';
import { RestablecerPasswordPage } from '@/features/auth/pages/RestablecerPasswordPage';
import { VerificarCorreoPage } from '@/features/auth/pages/VerificarCorreoPage';
import { InicioPage } from '@/features/dashboard/pages/InicioPage';
import { ApoyoTab } from '@/features/proyectos/components/tabs/ApoyoTab';
import { ControlDocumentalTab } from '@/features/proyectos/components/tabs/ControlDocumentalTab';
import { DocumentosTab } from '@/features/proyectos/components/tabs/DocumentosTab';
import { ResumenTab } from '@/features/proyectos/components/tabs/ResumenTab';
import { DocumentoHistorialPage } from '@/features/proyectos/pages/DocumentoHistorialPage';
import { ProyectoDetallePage } from '@/features/proyectos/pages/ProyectoDetallePage';
import { ProyectoNuevoPage } from '@/features/proyectos/pages/ProyectoNuevoPage';
import { ProyectosListPage } from '@/features/proyectos/pages/ProyectosListPage';
import { AsyncCrumb } from '@/layouts/Breadcrumbs';
import { BibliotecaPage } from '@/features/aprendizaje/pages/BibliotecaPage';
import { PliegoDetallePage } from '@/features/aprendizaje/pages/PliegoDetallePage';
import { VideoDetallePage } from '@/features/aprendizaje/pages/VideoDetallePage';
import { VideosPage } from '@/features/aprendizaje/pages/VideosPage';
import { AgendarPage } from '@/features/asesorias/pages/AgendarPage';
import { AsesorPerfilPage } from '@/features/asesorias/pages/AsesorPerfilPage';
import { CalificarAsesoriaPage } from '@/features/asesorias/pages/CalificarAsesoriaPage';
import { ChatPage } from '@/features/asesorias/pages/ChatPage';
import { DirectorioPage } from '@/features/asesorias/pages/DirectorioPage';
import { MiPerfilAsesorPage } from '@/features/asesorias/pages/MiPerfilAsesorPage';
import { MisReunionesPage } from '@/features/asesorias/pages/MisReunionesPage';
import { SolicitarAsesoriaPage } from '@/features/asesorias/pages/SolicitarAsesoriaPage';
import { VideollamadaPage } from '@/features/asesorias/pages/VideollamadaPage';
import { ConfiguracionLayout } from '@/features/configuracion/pages/ConfiguracionLayout';
import { NotificacionesPage } from '@/features/configuracion/pages/NotificacionesPage';
import { PasswordPage } from '@/features/configuracion/pages/PasswordPage';
import { PerfilPage } from '@/features/configuracion/pages/PerfilPage';
import { EmpresaDetallePage } from '@/features/empresas/pages/EmpresaDetallePage';
import { EmpresasPage } from '@/features/empresas/pages/EmpresasPage';
import { CatalogoPage } from '@/features/extensiones/pages/CatalogoPage';
import { ExtensionHostPage } from '@/features/extensiones/pages/ExtensionHostPage';
import { AdminDashboardPage } from '@/features/admin/pages/AdminDashboardPage';
import { AsesoresAdminPage } from '@/features/admin/pages/AsesoresAdminPage';
import { ContenidosPage } from '@/features/admin/pages/ContenidosPage';
import { SolicitudesExtensionesPage } from '@/features/admin/pages/SolicitudesExtensionesPage';
import { TiposTEPage } from '@/features/admin/pages/TiposTEPage';
import { UsuarioDetallePage } from '@/features/admin/pages/UsuarioDetallePage';
import { UsuariosPage } from '@/features/admin/pages/UsuariosPage';
import { adminService } from '@/services/adminService';
import { aprendizajeService } from '@/services/aprendizajeService';
import { empresasService } from '@/services/empresasService';
import { extensionesService } from '@/services/extensionesService';
import { asesoriasService } from '@/services/asesoriasService';
import { documentosService } from '@/services/documentosService';
import { proyectosService } from '@/services/proyectosService';
import { ProtectedRoute, PublicOnlyRoute, SessionRoute } from './ProtectedRoute';
import { RoleRoute } from './RoleRoute';
import type { RouteHandle } from './types';

const h = (crumb: RouteHandle['crumb']): RouteHandle => ({ crumb });

const rutasProyectos: RouteObject = {
  path: 'proyectos',
  handle: h('Proyectos'),
  children: [
    { index: true, element: <ProyectosListPage /> },
    { path: 'nuevo', handle: h('Nuevo proyecto'), element: <ProyectoNuevoPage /> },
    {
      path: ':id',
      element: <ProyectoDetallePage />,
      handle: h((p) => <AsyncCrumb key={p.id} cargar={() => proyectosService.obtener(p.id!).then((x) => x.nombre)} />),
      children: [
        { index: true, element: <Navigate to="resumen" replace /> },
        { path: 'resumen', handle: h('Resumen'), element: <ResumenTab /> },
        {
          path: 'documentos',
          handle: h('Documentos'),
          children: [
            { index: true, element: <DocumentosTab /> },
            {
              path: ':docId',
              element: <DocumentoHistorialPage />,
              handle: h((p) => <AsyncCrumb key={p.docId} cargar={() => documentosService.obtener(p.docId!).then((d) => d.nombre)} />),
            },
          ],
        },
        { path: 'control-documental', handle: h('Control documental'), element: <ControlDocumentalTab /> },
        { path: 'apoyo', handle: h('Apoyo al eléctrico'), element: <ApoyoTab /> },
      ],
    },
  ],
};

const rutasAprendizaje: RouteObject = {
  path: 'aprendizaje',
  handle: h('Aprendizaje'),
  children: [
    { index: true, element: <BibliotecaPage /> },
    {
      path: 'pliegos/:id',
      element: <PliegoDetallePage />,
      handle: h((p) => <AsyncCrumb key={p.id} cargar={() => aprendizajeService.obtenerDocumento(p.id!).then((d) => d.codigo)} />),
    },
    {
      path: 'videos',
      handle: h('Videos'),
      children: [
        { index: true, element: <VideosPage /> },
        {
          path: ':id',
          element: <VideoDetallePage />,
          handle: h((p) => <AsyncCrumb key={p.id} cargar={() => aprendizajeService.obtenerVideo(p.id!).then((v) => v.titulo)} />),
        },
      ],
    },
  ],
};

const rutasAsesorias: RouteObject = {
  path: 'asesorias',
  handle: h('Asesorías'),
  children: [
    { index: true, element: <DirectorioPage /> },
    { path: 'asesores', element: <Navigate to="/asesorias" replace /> },
    { path: 'mi-perfil', handle: h('Mi perfil de asesor'), element: <MiPerfilAsesorPage /> },
    {
      path: 'asesores/:id',
      handle: h((p) => <AsyncCrumb key={p.id} cargar={() => asesoriasService.obtenerAsesor(p.id!).then((a) => a.nombre)} />),
      children: [
        { index: true, element: <AsesorPerfilPage /> },
        { path: 'solicitar', handle: h('Solicitar asesoría'), element: <SolicitarAsesoriaPage /> },
        { path: 'agendar', handle: h('Agendar reunión'), element: <AgendarPage /> },
      ],
    },
    {
      path: 'reuniones',
      handle: h('Mis reuniones'),
      children: [
        { index: true, element: <MisReunionesPage /> },
        { path: ':id', element: <Navigate to="/asesorias/reuniones" replace /> },
        { path: ':id/calificar', handle: h('Calificar asesoría'), element: <CalificarAsesoriaPage /> },
      ],
    },
    {
      path: 'chat',
      handle: h('Mensajes'),
      children: [
        { index: true, element: <ChatPage /> },
        { path: ':conversacionId', element: <ChatPage /> },
      ],
    },
    {
      path: 'videollamada/:reunionId',
      handle: h('Videollamada'),
      element: <VideollamadaPage />,
    },
  ],
};

const rutasExtensiones: RouteObject = {
  path: 'extensiones',
  handle: h('Extensiones'),
  children: [
    { index: true, element: <CatalogoPage /> },
    {
      path: ':slug',
      element: <ExtensionHostPage />,
      handle: h((p) => <AsyncCrumb key={p.slug} cargar={() => extensionesService.obtenerPorSlug(p.slug!).then((e) => e.nombre)} />),
    },
  ],
};

const rutasEmpresas: RouteObject = {
  path: 'empresas',
  handle: h('Empresas'),
  children: [
    { index: true, element: <EmpresasPage /> },
    {
      path: ':id',
      handle: h((p) => <AsyncCrumb key={p.id} cargar={() => empresasService.obtener(p.id!).then((e) => e.nombre)} />),
      element: <EmpresaDetallePage />,
    },
  ],
};

const rutasConfiguracion: RouteObject = {
  path: 'configuracion',
  element: <ConfiguracionLayout />,
  handle: h('Configuración'),
  children: [
    { index: true, element: <Navigate to="perfil" replace /> },
    { path: 'perfil', handle: h('Perfil'), element: <PerfilPage /> },
    { path: 'password', handle: h('Contraseña'), element: <PasswordPage /> },
    { path: 'notificaciones', handle: h('Notificaciones'), element: <NotificacionesPage /> },
  ],
};

const rutasAdmin: RouteObject = {
  path: 'admin',
  element: <RoleRoute roles={['admin']} />,
  handle: h('Administración'),
  children: [
    { index: true, element: <AdminDashboardPage /> },
    {
      path: 'usuarios',
      handle: h('Usuarios'),
      children: [
        { index: true, element: <UsuariosPage /> },
        {
          path: ':id',
          element: <UsuarioDetallePage />,
          handle: h((p) => <AsyncCrumb key={p.id} cargar={() => adminService.obtenerUsuario(p.id!).then((u) => u.nombre)} />),
        },
      ],
    },
    { path: 'tipos-te', handle: h('Tipos TE'), element: <TiposTEPage /> },
    { path: 'contenidos', handle: h('Contenidos'), element: <ContenidosPage /> },
    { path: 'asesores', handle: h('Asesores'), element: <AsesoresAdminPage /> },
    { path: 'solicitudes-extensiones', handle: h('Solicitudes de extensiones'), element: <SolicitudesExtensionesPage /> },
  ],
};

export const router = createBrowserRouter([
  {
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicOnlyRoute />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              { path: '/login', element: <LoginPage /> },
              { path: '/registro', element: <RegistroPage /> },
              { path: '/recuperar', element: <RecuperarPasswordPage /> },
              { path: '/oauth/completar', element: <OAuthCompletarPage /> },
            ],
          },
        ],
      },
      // Enlaces de los correos: funcionan con o sin sesión iniciada
      {
        element: <AuthLayout />,
        children: [
          { path: '/restablecer', element: <RestablecerPasswordPage /> },
          { path: '/verificar-correo', element: <VerificarCorreoPage /> },
        ],
      },
      {
        element: <SessionRoute />,
        children: [{ element: <AuthLayout />, children: [{ path: '/pendiente-validacion', element: <PendienteValidacionPage /> }] }],
      },
      {
        element: <ProtectedRoute />,
        children: [
          {
            path: '/',
            element: <AppLayout />,
            children: [
              { index: true, element: <InicioPage /> },
              rutasProyectos,
              rutasAprendizaje,
              rutasAsesorias,
              rutasExtensiones,
              rutasEmpresas,
              rutasConfiguracion,
              rutasAdmin,
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
]);
