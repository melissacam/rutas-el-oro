import { Module } from '@nestjs/common';
import { ResenasModule } from '../resenas/resenas.module';
import { ReservasController } from './reservas.controller';
import { ReservasService } from './reservas.service';

@Module({ imports: [ResenasModule], controllers: [ReservasController], providers: [ReservasService] })
export class ReservasModule {}
