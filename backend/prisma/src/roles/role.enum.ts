/**
 * The three roles the PRD defines. `roles` rows are seeded from this list,
 * but the application never assumes a role row exists by id.
 */
export const ROLE_NAMES = {
  ADMIN: 'Administrator',
  STAFF: 'Inventory Staff',
  VIEWER: 'Viewer',
} as const;

export type RoleName = (typeof ROLE_NAMES)[keyof typeof ROLE_NAMES];

export const ALL_ROLES: readonly RoleName[] = Object.values(ROLE_NAMES);
