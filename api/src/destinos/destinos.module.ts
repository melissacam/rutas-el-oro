import { Module } from '@nestjs/common';
import { ResenasModule } from '../resenas/resenas.module';
import { DestinosController } from './destinos.controller';
import { DestinosService } from './destinos.service';

@Module({ imports: [ResenasModule], controllers: [DestinosController], providers: [DestinosService], exports: [DestinosService] })
export class DestinosModule {}
