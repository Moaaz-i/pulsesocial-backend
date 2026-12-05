import { USER_CONSTANTS } from '../constants';

export interface PaginationParams {
  page: number;
  limit: number;
  skip: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export function parsePagination(pageInput?: unknown, limitInput?: unknown): PaginationParams {
  const rawPage = Number(pageInput);
  const rawLimit = Number(limitInput);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : USER_CONSTANTS.DEFAULT_PAGE;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), USER_CONSTANTS.MAX_LIMIT)
      : USER_CONSTANTS.DEFAULT_LIMIT;

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
}

export function buildPaginationMeta(total: number, page: number, limit: number): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPrevPage: page > 1,
  };
}
