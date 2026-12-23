import type { PaginationMeta } from '../dto/pagination-query.dto.js';

/**
 * Every endpoint returns this shape so the frontend has one contract to handle.
 * Errors keep Nest's standard envelope, normalised by HttpExceptionFilter.
 */
export interface ApiResponse<T> {
  data: T;
  meta?: PaginationMeta;
}

/** Response for a paginated list: `meta` is always present. */
export interface PaginatedApiResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export function ok<T>(data: T, meta?: PaginationMeta): ApiResponse<T> {
  return meta ? { data, meta } : { data };
}

export function paginated<T>(data: T[], meta: PaginationMeta): PaginatedApiResponse<T> {
  return { data, meta };
}
