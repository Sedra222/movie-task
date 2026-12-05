import type { ExceptionFilter } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { DomainExceptionFilter } from './domain-exception.filter.js';
import { HttpExceptionFilter } from './http-exception.filter.js';
import { QueryFailedFilter } from './query-failed.filter.js';

/**
 * All global filters, in registration order for `app.useGlobalFilters()`.
 *
 * Nest checks global filters from LAST to FIRST and uses the first whose
 * @Catch() matches. The catch-all filter must therefore be first in this
 * list, or it would answer every error with a 500.
 */
export function createGlobalFilters(): ExceptionFilter[] {
  return [
    new AllExceptionsFilter(),
    new QueryFailedFilter(),
    new HttpExceptionFilter(),
    new DomainExceptionFilter(),
  ];
}
