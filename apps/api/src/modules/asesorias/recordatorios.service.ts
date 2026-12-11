import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { AsesoriasService } from './asesorias.service';

const INTERVALO_MS = 5 * 60_000;

/** Revisa cada 5 minutos las reuniones de las próximas 24 h y envía los recordatorios. */
@Injectable()
export class RecordatoriosService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RecordatoriosService.name);
  private temporizador: NodeJS.Timeout | null = null;

  constructor(private readonly asesorias: AsesoriasService) {}

  onApplicationBootstrap() {
    this.temporizador = setInterval(() => void this.revisar(), INTERVALO_MS);
    // No mantiene vivo el proceso (pruebas, cierre ordenado)
    this.temporizador.unref();
  }

  onModuleDestroy() {
    if (this.temporizador) clearInterval(this.temporizador);
  }

  async revisar() {
    try {
      const n = await this.asesorias.enviarRecordatorios();
      if (n) this.logger.log(`Recordatorios enviados: ${n}`);
    } catch (e) {
      this.logger.error(`Recordatorios: ${(e as Error).message}`);
    }
  }
}
