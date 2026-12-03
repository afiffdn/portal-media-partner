export type RoleCode = 'super_admin' | 'admin' | 'operator' | 'media_partner';

export type PeriodStatus = 'draft' | 'scheduled' | 'open' | 'closed';

export type PeriodType = 'bulanan' | 'kegiatan' | 'kontrak' | 'khusus';

export type SubmissionStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'revision_required'
  | 'approved'
  | 'rejected';

export type ItemStatus =
  | 'pending'
  | 'uploaded'
  | 'approved'
  | 'revision_required'
  | 'rejected';

export type ReviewDecision =
  | 'under_review'
  | 'revision_required'
  | 'approved'
  | 'rejected'
  | 'reopened';

export interface RoleRecord {
  id: number;
  code: RoleCode;
  name: string;
  description: string;
  permissions: string[];
}

export interface CategoryRecord {
  id: number;
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
  active_media_count?: number;
}

export interface MediaPartnerRecord {
  id: number;
  name: string;
  slug: string;
  logo_monogram: string;
  logo_url: string | null;
  description: string;
  website_url: string;
  email: string;
  phone: string;
  address: string;
  is_active: boolean;
  categories: CategoryRecord[];
  created_at: string;
  updated_at: string;
  created_by_name?: string | null;
  updated_by_name?: string | null;
  linked_users_count?: number;
}

export interface UserProfile {
  id: number;
  auth_user_id: string;
  name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  role_code: RoleCode;
  role_name: string;
  permissions: string[];
  media_partners: Array<{
    id: number;
    name: string;
    slug: string;
    position_title: string | null;
    is_primary_contact: boolean;
    is_active: boolean;
  }>;
  last_login_at: string | null;
  created_at: string;
}

export interface PublicStatistics {
  active_media_partners: number;
  total_categories: number;
  open_lpj_periods: number;
  verified_submissions_total: number;
  categories_breakdown: Array<{
    name: string;
    slug: string;
    count: number;
  }>;
  announcement?: string;
  instansi_nama?: string;
  bidang_nama?: string;
}

export interface LpjTypeRecord {
  id: number;
  name: string;
  description: string;
  default_is_required: boolean;
  default_allowed_extensions: string;
  default_max_size_mb: number;
  is_active: boolean;
}

export interface LpjPeriodRequirementRecord {
  id: number;
  lpj_period_id: number;
  lpj_type_id: number | null;
  name: string;
  description: string;
  is_required: boolean;
  allowed_extensions: string;
  max_size_mb: number;
  is_active: boolean;
  sort_order: number;
}

export interface LpjPeriodRecord {
  id: number;
  name: string;
  description: string;
  period_type: PeriodType;
  report_start_date: string;
  report_end_date: string;
  submission_start_at: string;
  submission_deadline_at: string;
  status: PeriodStatus;
  target_mode: 'all_active' | 'selected';
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
  target_count?: number;
  submitted_count?: number;
  approved_count?: number;
  requirement_count?: number;
}

export interface LpjFileRecord {
  id: number;
  original_filename: string;
  mime_type: string;
  file_extension: string;
  file_size_bytes: number;
  sha256_hash: string;
  uploaded_by_name: string;
  created_at: string;
}

export interface LpjVersionRecord {
  id: number;
  version_number: number;
  upload_notes: string | null;
  uploaded_by_name: string;
  created_at: string;
  files: LpjFileRecord[];
}

export interface LpjSubmissionItemRecord {
  id: number;
  lpj_period_requirement_id: number;
  requirement_name: string;
  requirement_description: string;
  is_required: boolean;
  allowed_extensions: string;
  max_size_mb: number;
  status: ItemStatus;
  reviewer_notes: string | null;
  current_version_number: number;
  updated_at: string;
  versions: LpjVersionRecord[];
}

export interface LpjReviewRecord {
  id: number;
  lpj_submission_item_id: number | null;
  requirement_name?: string | null;
  reviewer_name: string;
  reviewer_role: string;
  decision: ReviewDecision;
  notes: string;
  created_at: string;
}

export interface LpjSubmissionSummary {
  id: number;
  lpj_period_id: number;
  period_name: string;
  period_status: PeriodStatus;
  submission_deadline_at: string;
  media_partner_id: number;
  media_partner_name: string;
  media_partner_slug: string;
  status: SubmissionStatus;
  submitted_at: string | null;
  reviewed_at: string | null;
  late_permission_granted: boolean;
  extended_deadline_at: string | null;
  required_total: number;
  required_uploaded: number;
  required_approved: number;
  updated_at: string;
}

export interface LpjSubmissionDetail extends LpjSubmissionSummary {
  notes: string | null;
  submitted_by_name: string | null;
  reviewed_by_name: string | null;
  late_permission_reason: string | null;
  items: LpjSubmissionItemRecord[];
  reviews: LpjReviewRecord[];
}

export interface ActivityLogRecord {
  id: number;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  summary: string;
  metadata_json: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface NotificationRecord {
  id: number;
  title: string;
  message: string;
  category: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface SystemSettingsMap {
  instansi_nama: string;
  bidang_nama: string;
  alamat_kantor: string;
  email_kontak: string;
  max_file_size_mb: string;
  allowed_extensions: string;
  portal_announcement: string;
}
