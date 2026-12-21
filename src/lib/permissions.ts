export interface Permissions {
  canViewAllCalls: boolean;
  canApproveQuotes: boolean;
  canExportPdf: boolean;
  canViewAnalytics: boolean;
  canManageTeam: boolean;
  canManageDevices: boolean;
  canManageBackups: boolean;
  canManageSettings: boolean;
}

export const DEFAULT_PERMISSIONS_BY_ROLE: Record<string, Permissions> = {
  ADMIN: {
    canViewAllCalls: true,
    canApproveQuotes: true,
    canExportPdf: true,
    canViewAnalytics: true,
    canManageTeam: true,
    canManageDevices: true,
    canManageBackups: true,
    canManageSettings: true,
  },
  MANAGER: {
    canViewAllCalls: true,
    canApproveQuotes: true,
    canExportPdf: true,
    canViewAnalytics: true,
    canManageTeam: false,
    canManageDevices: true,
    canManageBackups: false,
    canManageSettings: true,
  },
  SALESPERSON: {
    canViewAllCalls: false,
    canApproveQuotes: true,
    canExportPdf: true,
    canViewAnalytics: false,
    canManageTeam: false,
    canManageDevices: false,
    canManageBackups: false,
    canManageSettings: false,
  },
};

export function resolvePermissions(role: string, permissionsJson?: string | null): Permissions {
  const base = DEFAULT_PERMISSIONS_BY_ROLE[role] ?? DEFAULT_PERMISSIONS_BY_ROLE.SALESPERSON;
  if (!permissionsJson) return { ...base };
  try {
    const overrides = JSON.parse(permissionsJson) as Partial<Permissions>;
    return {
      canViewAllCalls: typeof overrides.canViewAllCalls === "boolean" ? overrides.canViewAllCalls : base.canViewAllCalls,
      canApproveQuotes: typeof overrides.canApproveQuotes === "boolean" ? overrides.canApproveQuotes : base.canApproveQuotes,
      canExportPdf: typeof overrides.canExportPdf === "boolean" ? overrides.canExportPdf : base.canExportPdf,
      canViewAnalytics: typeof overrides.canViewAnalytics === "boolean" ? overrides.canViewAnalytics : base.canViewAnalytics,
      canManageTeam: typeof overrides.canManageTeam === "boolean" ? overrides.canManageTeam : base.canManageTeam,
      canManageDevices: typeof overrides.canManageDevices === "boolean" ? overrides.canManageDevices : base.canManageDevices,
      canManageBackups: typeof overrides.canManageBackups === "boolean" ? overrides.canManageBackups : base.canManageBackups,
      canManageSettings: typeof overrides.canManageSettings === "boolean" ? overrides.canManageSettings : base.canManageSettings,
    };
  } catch {
    return { ...base };
  }
}
