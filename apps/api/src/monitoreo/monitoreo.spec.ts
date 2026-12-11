import { BadRequestException, InternalServerErrorException, type ArgumentsHost } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import * as Sentry from '@sentry/node';
import { validarEnv } from '../config/env';
import { iniciarMonitoreo, MonitoreoFilter } from './monitoreo';

jest.mock('@sentry/node', () => ({
  init: jest.fn(),
  captureException: jest.fn(),
  withScope: (fn: (s: unknown) => void) => fn({ setUser: jest.fn(), setTag: jest.fn() }),
}));

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  WEB_URL: 'http://localhost:5173',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
  S3_BUCKET: 'bucket',
  S3_ACCESS_KEY: 'a',
  S3_SECRET_KEY: 'b',
};

const host = {
  getType: () => 'http',
  switchToHttp: () => ({ getRequest: () => ({ method: 'GET', route: { path: '/api/x' }, usuario: { id: 'u1' } }) }),
} as unknown as ArgumentsHost;

describe('monitoreo', () => {
  beforeAll(() => jest.spyOn(BaseExceptionFilter.prototype, 'catch').mockImplementation(() => undefined));
  beforeEach(() => jest.mocked(Sentry.captureException).mockClear());

  it('sin SENTRY_DSN no se activa', () => {
    expect(iniciarMonitoreo(validarEnv(base))).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it('con DSN se activa sin recolectar datos personales', () => {
    expect(iniciarMonitoreo(validarEnv({ ...base, SENTRY_DSN: 'https://clave@o1.ingest.sentry.io/1', SENTRY_ENTORNO: 'staging' }))).toBe(true);
    const opciones = jest.mocked(Sentry.init).mock.calls[0][0]!;
    expect(opciones.environment).toBe('staging');
    expect(opciones.dataCollection).toMatchObject({ cookies: false, httpHeaders: false, httpBodies: [] });
  });

  it('reporta errores del servidor y no los 4xx', () => {
    const filtro = new MonitoreoFilter();
    filtro.catch(new BadRequestException('dato inválido'), host);
    expect(Sentry.captureException).not.toHaveBeenCalled();
    filtro.catch(new InternalServerErrorException(), host);
    filtro.catch(new Error('fallo inesperado'), host);
    expect(Sentry.captureException).toHaveBeenCalledTimes(2);
  });
});
