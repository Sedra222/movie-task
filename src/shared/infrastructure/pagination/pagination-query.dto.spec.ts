import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { PaginationQueryDto } from './pagination-query.dto.js';
import { paginate } from './paginated.js';

/** Same steps as ValidationPipe({ transform: true }) on a query string. */
function parse(query: Record<string, string>) {
  const dto = plainToInstance(PaginationQueryDto, query);
  const errors = validateSync(dto);
  return { dto, errors: errors.map((e) => e.property) };
}

describe('PaginationQueryDto', () => {
  it('defaults to page 1 and limit 20', () => {
    const { dto, errors } = parse({});

    expect(errors).toEqual([]);
    expect(dto.page).toBe(1);
    expect(dto.limit).toBe(20);
    expect(dto.offset).toBe(0);
  });

  it('converts query strings to numbers', () => {
    const { dto, errors } = parse({ page: '3', limit: '100' });

    expect(errors).toEqual([]);
    expect(dto.page).toBe(3);
    expect(dto.limit).toBe(100);
    expect(dto.offset).toBe(200);
  });

  it.each([
    ['page is 0', { page: '0' }, 'page'],
    ['page is negative', { page: '-1' }, 'page'],
    ['page is not a number', { page: 'abc' }, 'page'],
    ['page is a fraction', { page: '1.5' }, 'page'],
    ['limit is 0', { limit: '0' }, 'limit'],
    ['limit is above 100', { limit: '101' }, 'limit'],
    ['limit is not a number', { limit: 'ten' }, 'limit'],
  ])('rejects the query when %s', (_case, query, property) => {
    expect(parse(query).errors).toEqual([property]);
  });
});

describe('paginate', () => {
  it('wraps items with page, limit and total', () => {
    expect(paginate(['a', 'b'], 7, { page: 2, limit: 2 })).toEqual({
      items: ['a', 'b'],
      meta: { page: 2, limit: 2, total: 7 },
    });
  });
});
