import {
  buildMessage,
  ValidateBy,
  type ValidationOptions,
} from 'class-validator';
import { isCalendarDate } from '../../domain/zoned-time.js';

/** A real calendar date written as YYYY-MM-DD (so 2026-02-30 fails with 400). */
export function IsCalendarDate(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isCalendarDate',
      validator: {
        validate: (value) => isCalendarDate(value),
        defaultMessage: buildMessage(
          (each) =>
            `${each}$property must be a real date written as YYYY-MM-DD`,
          options,
        ),
      },
    },
    options,
  );
}
