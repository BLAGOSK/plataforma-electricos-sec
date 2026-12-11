import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { AprendizajeService } from '../aprendizaje/aprendizaje.service';
import { JwtGuard, Roles } from '../auth/jwt.guard';

const MESES = 6;

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Roles('ADMIN')
@Controller('admin/metricas')
export class MetricasController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly aprendizaje: AprendizajeService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Indicadores del panel de administración' })
  async metricas() {
    const desde = new Date();
    desde.setUTCDate(1);
    desde.setUTCHours(0, 0, 0, 0);
    desde.setUTCMonth(desde.getUTCMonth() - (MESES - 1));
    const [usuarios, solicitudesPendientes, proyectos, tipos, reunionesAgendadas, totalDocumentos, registros, contenidoReciente] = await Promise.all([
      this.prisma.user.groupBy({ by: ['estado'], where: { rol: 'ELECTRICO' }, _count: { _all: true } }),
      this.prisma.solicitudExtension.count({ where: { estado: 'PENDIENTE' } }),
      this.prisma.proyecto.groupBy({ by: ['estado', 'tipoTEId'], where: { eliminadoAt: null }, _count: { _all: true } }),
      this.prisma.tipoTE.findMany({ select: { id: true, codigo: true, nombre: true }, orderBy: { orden: 'asc' } }),
      this.prisma.reunion.count({ where: { estado: 'AGENDADA', fechaInicio: { gte: new Date() } } }),
      this.prisma.documento.count({ where: { proyecto: { eliminadoAt: null } } }),
      this.prisma.user.findMany({ where: { createdAt: { gte: desde } }, select: { createdAt: true } }),
      this.aprendizaje.recientes(),
    ]);
    const registrosPorMes = Array.from({ length: MESES }, (_, i) => {
      const d = new Date(desde);
      d.setUTCMonth(d.getUTCMonth() + i);
      const total = registros.filter((r) => r.createdAt.getUTCFullYear() === d.getUTCFullYear() && r.createdAt.getUTCMonth() === d.getUTCMonth()).length;
      return { mes: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, total };
    });
    return {
      usuariosPorEstado: Object.fromEntries(usuarios.map((u) => [u.estado, u._count._all])),
      solicitudesPendientes,
      totalProyectos: proyectos.reduce((n, p) => n + p._count._all, 0),
      proyectosPorEstado: proyectos.reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.estado]: (acc[p.estado] ?? 0) + p._count._all }), {}),
      proyectosPorTipo: tipos
        .map((t) => ({ codigo: t.codigo, nombre: t.nombre, total: proyectos.filter((p) => p.tipoTEId === t.id).reduce((n, p) => n + p._count._all, 0) }))
        .sort((a, b) => b.total - a.total),
      reunionesAgendadas,
      totalDocumentos,
      registrosPorMes,
      contenidoReciente,
    };
  }
}
