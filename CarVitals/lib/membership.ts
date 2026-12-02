// lib/membership.ts
// 使用者群組等級制度與功能權限核心定義（前後端共用單一真相來源）

export type MembershipTier = 'standard' | 'premium';

export const VALID_MEMBERSHIP_TIERS: MembershipTier[] = ['standard', 'premium'];

export interface TierMetadata {
  id: MembershipTier | 'admin';
  level: number;
  label: string;
  badgeText: string;
  description: string;
  canUploadAttachments: boolean;
  badgeClass: string;
}

export const MEMBERSHIP_TIER_MAP: Record<MembershipTier | 'admin', TierMetadata> = {
  standard: {
    id: 'standard',
    level: 1,
    label: '一般會員',
    badgeText: 'Lv.1 一般會員',
    description: '可使用車籍管理、保養工單、加油與費用分析；單據照片上傳功能未開通',
    canUploadAttachments: false,
    badgeClass: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20',
  },
  premium: {
    id: 'premium',
    level: 2,
    label: '高級會員',
    badgeText: 'Lv.2 高級會員',
    description: '享有全功能，並開通保養工單、加油與其他費用單據圖片壓縮與上傳權限',
    canUploadAttachments: true,
    badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  },
  admin: {
    id: 'admin',
    level: 99,
    label: '系統管理者',
    badgeText: 'Admin 管理者',
    description: '具備全站系統管理、使用者等級提升與核定、以及單據附件完整權限',
    canUploadAttachments: true,
    badgeClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30',
  },
};

export const UPLOAD_RESTRICTION_MESSAGE =
  '單據圖片上傳功能僅限「高級會員」與「系統管理者」使用，請聯絡系統管理員協助提升會員等級。';

export function isValidMembershipTier(tier: string | null | undefined): tier is MembershipTier {
  return tier === 'standard' || tier === 'premium';
}

export function normalizeMembershipTier(tier: string | null | undefined): MembershipTier {
  return tier === 'premium' ? 'premium' : 'standard';
}

export function getEffectiveTierInfo(
  role: string | null | undefined,
  tier: string | null | undefined
): TierMetadata {
  if (role === 'admin') {
    return MEMBERSHIP_TIER_MAP.admin;
  }
  return MEMBERSHIP_TIER_MAP[normalizeMembershipTier(tier)];
}

export function canUploadAttachments(
  role: string | null | undefined,
  tier: string | null | undefined
): boolean {
  return role === 'admin' || normalizeMembershipTier(tier) === 'premium';
}
