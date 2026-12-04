import { BadRequestException } from '@nestjs/common';
import { ZodError, type ZodType } from 'zod';

export function readBody<T>(schema: ZodType<T>, payload: unknown): T {
  try {
    return schema.parse(payload);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new BadRequestException('Invalid request');
    }
    throw error;
  }
}
