import { Injectable, PipeTransform } from '@nestjs/common';
import { Types } from 'mongoose';
import { ErrorApi } from './errores';

/** Un id mal formado se trata como "no existe" (404), sin revelar detalles de la base. */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, Types.ObjectId> {
  transform(valor: string): Types.ObjectId {
    if (!/^[a-f0-9]{24}$/i.test(valor)) {
      throw ErrorApi.noEncontrado();
    }
    return new Types.ObjectId(valor);
  }
}
