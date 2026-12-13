import { Controller, Get } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { Model } from 'mongoose';
import { Publico } from '../auth/decoradores';
import { aCategoriaVista, Categoria, CategoriaLean, CategoriaVista } from './categoria.schema';

@ApiTags('Catálogo')
@Controller('categorias')
export class CategoriasController {
  constructor(@InjectModel(Categoria.name) private readonly categorias: Model<Categoria>) {}

  @Publico()
  @Get()
  async listar(): Promise<CategoriaVista[]> {
    const lista = await this.categorias.find().sort({ nombre: 1 }).lean<CategoriaLean[]>().exec();
    return lista.map(aCategoriaVista);
  }
}
