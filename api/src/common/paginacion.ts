import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class PaginacionQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 10;
}

export interface Pagina<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  hayMas: boolean;
}

export function pagina<T>(items: T[], total: number, q: PaginacionQuery): Pagina<T> {
  return { items, total, page: q.page, limit: q.limit, hayMas: q.page * q.limit < total };
}
