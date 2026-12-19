export type UserRole = 'admin' | 'engineer';

export type ProjectStatus =
  | 'Completed'
  | 'Ongoing'
  | 'Not Started'
  | 'Proposed for Diversion'
  | 'Duplicate'
  | 'Invalid';

export type MediaKind = 'before' | 'during' | 'after' | 'ra_bill';

export type RequestStatus = 'Pending' | 'Approved' | 'Rejected';

export type PortalTab =
  | 'dashboard'
  | 'capture'
  | 'projects'
  | 'requests'
  | 'gp-allot'
  | 'employees'
  | 'reports'
  | 'trash'
  | 'adv-search'
  | 'profile';

export type SyncMode = 'gas' | 'firebase';

export type CompressionPreset = 'fast' | 'high';

export interface UploadTask {
  id: string;
  projectName: string;
  label: string;
  sizeKB: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

export interface UserProfile {
  uid: string;
  userId?: string;
  email: string;
  name: string;
  role: UserRole;
  designation: string;
  district: string;
  block: string;
  allottedGPs: string;
  mobile: string;
  title?: string;
  loginHistory?: string;
  token?: string;
  source?: SyncMode;
}

export interface EmployeeRecord {
  id: string;
  rowIndex?: number;
  slNo: number;
  district: string;
  block: string;
  title: string;
  name: string;
  designation: string;
  allottedGPs: string;
  gender: 'Male' | 'Female' | 'Other' | '';
  email: string;
  mobile: string;
  userId: string;
  createdBy: string;
}

export interface ProjectRecord {
  id: string;
  slNo: string;
  district: string;
  block: string;
  gp: string;
  caseRecord: string;
  name: string;
  noDamaged: string;
  sanctionedRaw: string;
  sanctionedRs: number;
  type: string;
  roadLen: string;
  noBreaches: string;
  breachLen: string;
  totalLen: string;
  aeJeName: string;
  assignedEmail: string;
  status: ProjectStatus;
  scheme: string;
  headOfAccount: string;
  beforePhotoId: string;
  beforePhotoMeta: string;
  beforePhotoUrl?: string;
  duringPhotoId: string;
  duringPhotoMeta: string;
  duringPhotoUrl?: string;
  afterPhotoId: string;
  afterPhotoMeta: string;
  afterPhotoUrl?: string;
  totalExpRs: number;
  billCount: number;
  remark: string;
  isTrash: boolean;
  trashReason: string;
  gasHistoryText?: string;
  createdBy: string;
}

export interface ProjectHistoryItem {
  id: string;
  action: string;
  actorName: string;
  actorUid: string;
  displayTime: string;
}

export interface ExpenditureLogRecord {
  id: string;
  logId: string;
  projectId: string;
  slNo: string;
  caseRecord: string;
  projectName: string;
  phaseNo: string;
  sanctionedRs: number;
  prevExpRs: number;
  currentExpRs: number;
  cumExpRs: number;
  balanceRs: number;
  billMediaId: string;
  billUrl?: string;
  billFileName: string;
  uploadedBy: string;
  uploadedByUid: string;
  assignedEmail: string;
  displayTime: string;
}

export interface MediaAssetRecord {
  id: string;
  projectId: string;
  kind: MediaKind;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  origSizeKB: number;
  compSizeKB: number;
  geoLabel: string;
  watermarked: boolean;
  uploadedBy: string;
  uploadedByUid: string;
  assignedEmail: string;
  displayTime: string;
}

export interface UpdateRequestRecord {
  id: string;
  rowIndex?: number;
  tokenId: string;
  projectId: string;
  slNo: string;
  caseRecord: string;
  projectName: string;
  requestedBy: string;
  requestedByEmail: string;
  requestedByUid: string;
  fieldKey: string;
  fieldName: string;
  oldValue: string;
  newValue: string;
  reason: string;
  status: RequestStatus;
  adminRemark: string;
  reviewedBy: string;
  displayTime: string;
}

export interface SchemeRecord {
  id: string;
  slNo: string;
  name: string;
  accountNo: string;
  bank: string;
  ifsc: string;
  scope: 'public';
}

export interface AddressRecord {
  id: string;
  district: string;
  block: string;
  gp: string;
  village: string;
  scope: 'public';
}

export interface CompressedPhotoResult {
  dataUrl: string;
  fileName: string;
  mimeType: string;
  origSizeKB: number;
  compSizeKB: number;
  geoLabel: string;
  watermarked: boolean;
}
