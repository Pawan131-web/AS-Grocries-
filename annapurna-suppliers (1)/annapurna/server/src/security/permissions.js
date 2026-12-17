export const ROLE_PERMISSIONS = {
  super_admin: ['*'],
  manager: [
    'dashboard:read',
    'products:read',
    'products:write',
    'products:delete',
    'categories:read',
    'categories:write',
    'categories:delete',
    'orders:read',
    'orders:update',
    'orders:export',
    'inventory:read',
    'inventory:adjust',
    'customers:read',
    'customers:write',
    'customers:export',
    'coupons:read',
    'coupons:write',
    'banners:read',
    'banners:write',
    'media:read',
    'media:write',
    'media:delete',
    'reports:read'
  ],
  staff: [
    'dashboard:read',
    'products:read',
    'categories:read',
    'orders:read',
    'orders:update',
    'inventory:read',
    'inventory:adjust'
  ],
  viewer: [
    'dashboard:read',
    'products:read',
    'categories:read',
    'orders:read',
    'inventory:read',
    'reports:read'
  ]
};

export function hasPermission(role, permission) {
  const list = ROLE_PERMISSIONS[role];
  if (!list) return false;
  if (list.includes('*')) return true;
  return list.includes(permission);
}
