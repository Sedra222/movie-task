import type { TransformFnParams } from 'class-transformer';

/**
 * For `@Transform(parseBooleanQuery)` on boolean query parameters: "true"
 * and "false" become booleans; anything else is left as is, so @IsBoolean()
 * rejects it with 400 instead of quietly reading it as false.
 */
export function parseBooleanQuery({ value }: TransformFnParams): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}
