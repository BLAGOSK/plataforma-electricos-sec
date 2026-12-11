import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import type { PrismaService } from '../src/prisma/prisma.service';
import { crearApp, crearUsuario, PASSWORD } from './utilidades';

/** Proyectos, control documental con revisiones y catálogo de tipos TE. */
const s = Date.now().toString(36);
const correo = (n: string) => `e2e-pry-${n}-${s}@prueba.cl`;
const CODIGO_TE = `T${s.slice(-6).toUpperCase()}`;

describe('Proyectos y documentos (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const token: Record<string, string> = {};
  let tipoId = '';
  let reqPlano = '';
  let requisito = '';
  let proyectoId = '';
  let documentoId = '';

  const http = () => request(app.getHttpServer());
  const como = (q: string) => ({ Authorization: `Bearer ${token[q]}` });
  const proyecto = () => ({
    nombre: 'Casa Las Condes',
    cliente: { nombre: 'Ana Rojas', rut: '12.345.678-5', email: 'ana@cliente.cl' },
    direccion: 'Av. Apoquindo 1234',
    comuna: 'Las Condes',
    region: 'Metropolitana',
    potenciaKw: 9.5,
    tipoTEId: tipoId,
  });

  beforeAll(async () => {
    ({ app, prisma } = await crearApp());
    for (const [n, rol] of [['admin', 'ADMIN'], ['juan', 'ELECTRICO'], ['otro', 'ELECTRICO']] as const) {
      await crearUsuario(prisma, correo(n), { rol });
      token[n] = (await http().post('/api/auth/login').send({ identificador: correo(n), password: PASSWORD }).expect(200)).body.accessToken;
    }
  });

  afterAll(async () => {
    await prisma.proyecto.deleteMany({ where: { propietario: { email: { in: [correo('juan'), correo('otro')] } } } });
    await prisma.tipoTE.deleteMany({ where: { codigo: CODIGO_TE } });
    await prisma.user.deleteMany({ where: { email: { in: ['admin', 'juan', 'otro'].map(correo) } } });
    await app.close();
  });

  it('el administrador crea un tipo TE y un eléctrico no puede', async () => {
    const tipo = {
      codigo: CODIGO_TE.toLowerCase(),
      nombre: 'Tipo de prueba',
      descripcion: 'x',
      documentosRequeridos: [
        { nombre: 'Plano', categoria: 'PLANO', obligatorio: true },
        { nombre: 'Fotos', categoria: 'FOTOGRAFIA', obligatorio: false },
      ],
      guia: [{ titulo: 'Paso 1', descripcion: 'Hacer algo' }],
      requisitos: [{ texto: 'Licencia vigente' }],
    };
    await http().post('/api/tipos-te').set(como('juan')).send(tipo).expect(403);
    const r = await http().post('/api/tipos-te').set(como('admin')).send(tipo).expect(201);
    expect(r.body.codigo).toBe(CODIGO_TE);
    tipoId = r.body.id;
    reqPlano = r.body.documentosRequeridos[0].id;
    requisito = r.body.requisitos[0].id;
  });

  it('crea un proyecto con código correlativo y lo lista solo para su dueño', async () => {
    const r = await http().post('/api/proyectos').set(como('juan')).send(proyecto()).expect(201);
    proyectoId = r.body.id;
    expect(r.body.codigo).toMatch(/^PRY-\d{4}-\d{3}$/);
    expect(r.body).toMatchObject({ estado: 'BORRADOR', potenciaKw: 9.5, docsRequeridos: 1, docsCargados: 0 });
    expect(r.body.cliente.rut).toBe('12345678-5');

    await http().get(`/api/proyectos/${proyectoId}`).set(como('otro')).expect(404);
    expect((await http().get('/api/proyectos').set(como('otro')).expect(200)).body).toHaveLength(0);
    expect((await http().get(`/api/proyectos?q=apoquindo`).set(como('juan')).expect(200)).body).toHaveLength(1);
    // El administrador ve todos
    await http().get(`/api/proyectos/${proyectoId}`).set(como('admin')).expect(200);
  });

  it('sube un documento: pasa a «en desarrollo» y cuenta el requerido', async () => {
    const r = await http()
      .post(`/api/proyectos/${proyectoId}/documentos`)
      .set(como('juan'))
      .field('nombre', 'Plano de planta')
      .field('categoria', 'PLANO')
      .field('documentoRequeridoId', reqPlano)
      .field('esquemaRevision', 'LETRAS')
      .field('codigo', 'a')
      .field('comentario', '')
      .attach('archivo', Buffer.from('%PDF-1.4'), { filename: 'plano.pdf', contentType: 'application/pdf' })
      .expect(201);
    documentoId = r.body.id;
    expect(r.body.revisiones).toHaveLength(1);
    expect(r.body.revisiones[0]).toMatchObject({ codigo: 'A', esVigente: true, comentario: 'Emisión inicial.' });
    expect(r.body.revisiones[0].archivo.url).toContain('memoria://');

    const p = await http().get(`/api/proyectos/${proyectoId}`).set(como('juan')).expect(200);
    expect(p.body).toMatchObject({ estado: 'EN_DESARROLLO', docsCargados: 1, totalDocumentos: 1 });
  });

  it('rechaza archivos no permitidos y revisiones repetidas o mal formadas', async () => {
    await http()
      .post(`/api/documentos/${documentoId}/revisiones`)
      .set(como('juan'))
      .field('codigo', 'B')
      .field('comentario', 'x')
      .attach('archivo', Buffer.from('MZ'), { filename: 'virus.exe', contentType: 'application/octet-stream' })
      .expect(400);
    for (const codigo of ['A', '1']) {
      await http()
        .post(`/api/documentos/${documentoId}/revisiones`)
        .set(como('juan'))
        .field('codigo', codigo)
        .field('comentario', 'x')
        .attach('archivo', Buffer.from('%PDF'), { filename: 'p.pdf', contentType: 'application/pdf' })
        .expect(codigo === 'A' ? 409 : 400);
    }
  });

  it('una nueva revisión queda como única vigente', async () => {
    const r = await http()
      .post(`/api/documentos/${documentoId}/revisiones`)
      .set(como('juan'))
      .field('codigo', 'B')
      .field('comentario', 'Corrige cotas')
      .attach('archivo', Buffer.from('%PDF-1.4 B'), { filename: 'plano-b.pdf', contentType: 'application/pdf' })
      .expect(201);
    expect(r.body.revisiones.map((x: { codigo: string; esVigente: boolean }) => `${x.codigo}:${x.esVigente}`)).toEqual(['A:false', 'B:true']);
    await http().get(`/api/documentos/${documentoId}`).set(como('otro')).expect(404);
  });

  it('descarga el expediente ZIP con la revisión vigente y el índice', async () => {
    await http().get(`/api/proyectos/${proyectoId}/expediente`).set(como('otro')).expect(404);
    const r = await http()
      .get(`/api/proyectos/${proyectoId}/expediente`)
      .set(como('juan'))
      .buffer(true)
      .parse((res, cb) => {
        const partes: Buffer[] = [];
        res.on('data', (c: Buffer) => partes.push(c));
        res.on('end', () => cb(null, Buffer.concat(partes)));
      })
      .expect(200);
    expect(r.headers['content-type']).toBe('application/zip');
    expect(r.headers['content-disposition']).toMatch(/^attachment; filename="PRY-\d{4}-\d{3}_Casa_Las_Condes_-_expediente\.zip"$/);
    const zip = r.body as Buffer;
    expect(zip.readUInt32LE(0)).toBe(0x04034b50);
    expect(zip.readUInt16LE(zip.length - 22 + 10)).toBe(3); // LEEME, índice y el plano vigente
    const texto = zip.toString('utf8');
    expect(texto).toContain('01 Planos/Plano de planta - Rev B.pdf');
    expect(texto).toContain('%PDF-1.4 B');
    expect(texto).not.toContain('Plano de planta - Rev A');
    expect(texto).toContain('[x] Plano → Plano de planta');
    expect(texto).toContain('1 de 1 obligatorios cargados');
  });

  it('marca requisitos del checklist y declara con folio', async () => {
    expect((await http().post(`/api/proyectos/${proyectoId}/requisitos/${requisito}`).set(como('juan')).expect(200)).body).toEqual([requisito]);
    expect((await http().post(`/api/proyectos/${proyectoId}/requisitos/${requisito}`).set(como('juan')).expect(200)).body).toEqual([]);
    await http().patch(`/api/proyectos/${proyectoId}/estado`).set(como('juan')).send({ estado: 'DECLARADO' }).expect(400);
    const r = await http().patch(`/api/proyectos/${proyectoId}/estado`).set(como('juan')).send({ estado: 'DECLARADO', folioSec: 'TE1-123', fechaDeclaracion: '2026-12-10' }).expect(200);
    expect(r.body).toMatchObject({ estado: 'DECLARADO', folioSec: 'TE1-123' });
    const c = await http().get('/api/proyectos/conteo').set(como('juan')).expect(200);
    expect(c.body.DECLARADO).toBe(1);
  });

  it('no se puede eliminar un tipo TE en uso; el proyecto se elimina de forma lógica', async () => {
    await http().delete(`/api/tipos-te/${tipoId}`).set(como('admin')).expect(409);
    await http().delete(`/api/proyectos/${proyectoId}`).set(como('juan')).expect(204);
    await http().get(`/api/proyectos/${proyectoId}`).set(como('juan')).expect(404);
    expect(await prisma.proyecto.count({ where: { id: proyectoId } })).toBe(1);
  });
});
