import {
  AddressRecord,
  CompressedPhotoResult,
  EmployeeRecord,
  ExpenditureLogRecord,
  ProjectRecord,
  ProjectStatus,
  SchemeRecord,
  UpdateRequestRecord,
  UserProfile,
} from './types';
import { EDITABLE_REQUEST_FIELDS } from './validation';

const GAS_URL_KEY = 'ARNAB_GAS_WEB_APP_URL';

export const GAS_DOPOST_SNIPPET = `/**
 * =========================================================================
 * PASTE THIS AT THE BOTTOM OF YOUR EXISTING Code.gs
 * Then click: Deploy -> Manage deployments -> Edit -> New version -> Deploy
 * Make sure "Execute as: Me" and "Who has access: Anyone" are selected.
 * =========================================================================
 */
function doPost(e) {
  var out = function(obj) {
    return ContentService.createTextOutput(JSON.stringify(obj))
      .setMimeType(ContentService.MimeType.JSON);
  };
  try {
    var req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var action = req.action || '';
    var p = req.payload || {};

    if (action === 'ping') {
      return out({ success: true, message: 'Connected to ARNAB Google Sheet API' });
    }
    if (action === 'login') {
      return out(authenticateUser(p.role, p.userId, p.password));
    }
    if (action === 'resetPassword') {
      return out(resetUserPassword(p.role, p.userId, p.verificationValue, p.newPassword));
    }
    if (action === 'bootstrap') {
      return out(getPortalBootstrapData(p.userSession));
    }
    if (action === 'uploadPhoto') {
      return out(uploadProgressPhoto(p.slNo, p.caseRecord, p.slot, p.base64Data, p.fileName, p.userSession));
    }
    if (action === 'addRAExpenditure') {
      return out(addRAExpenditure(p.raPayload, p.userSession));
    }
    if (action === 'updateProject') {
      return out(updateProjectDirect(p.projectPayload, p.userSession));
    }
    if (action === 'softDelete') {
      return out(softDeleteProject(p.slNo, p.reason, p.userSession));
    }
    if (action === 'restore') {
      return out(restoreTrashProject(p.slNo, p.userSession));
    }
    if (action === 'submitUpdateRequest') {
      return out(submitUpdateRequest(p.reqPayload, p.userSession));
    }
    if (action === 'reviewUpdateRequest') {
      return out(reviewUpdateRequest(p.rowIndex, p.decision, p.adminRemark, p.userSession));
    }
    if (action === 'updateGPAllotment') {
      return out(updateGPAllotment(p.gpName, p.newEmpRowIndex, p.cascadeProjects, p.userSession));
    }
    if (action === 'saveEmployee') {
      return out(saveEmployeeProfile(p.emp, p.userSession));
    }
    return out({ success: false, message: 'Unknown action: ' + action });
  } catch (err) {
    return out({ success: false, message: 'API Error: ' + err.message });
  }
}`;

export function getSavedGasUrl(): string {
  try {
    return localStorage.getItem(GAS_URL_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedGasUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed) localStorage.setItem(GAS_URL_KEY, trimmed);
    else localStorage.removeItem(GAS_URL_KEY);
  } catch {
    // ignore
  }
}

export async function fetchServerDefaultGasUrl(): Promise<string> {
  try {
    const res = await fetch('/api/gas-config');
    if (!res.ok) return '';
    const data = (await res.json()) as { configured?: boolean; defaultUrl?: string };
    return data.configured && data.defaultUrl ? data.defaultUrl : '';
  } catch {
    return '';
  }
}

export function isValidGasUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      /^\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(parsed.pathname)
    );
  } catch {
    return false;
  }
}

async function callGas<T = Record<string, unknown>>(
  gasUrl: string,
  action: string,
  payload: Record<string, unknown>
): Promise<T & { success: boolean; message?: string }> {
  const res = await fetch('/api/gas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ gasUrl, action, payload }),
  });
  const data = (await res.json()) as T & { success: boolean; message?: string };
  if (!res.ok && !data.message) {
    throw new Error(`Sync server error (${res.status}).`);
  }
  return data;
}

function splitPhotoCell(raw: unknown): { url: string; meta: string } {
  const text = String(raw || '').trim();
  if (!text) return { url: '', meta: '' };
  const parts = text.split(' | ');
  const url = parts[0].trim();
  const meta = parts.slice(1).join(' · ').trim() || (url ? 'Uploaded to Drive' : '');
  return { url: url.startsWith('http') ? url : '', meta };
}

function toGasUserSession(user: UserProfile): Record<string, unknown> {
  return {
    role: user.role,
    userId: user.userId || user.uid,
    name: user.name,
    designation: user.designation,
    district: user.district,
    block: user.block,
    allottedGPs: user.allottedGPs,
    email: user.email,
    mobile: user.mobile,
    title: user.title || '',
    token: user.token || '',
  };
}

export async function gasPing(gasUrl: string): Promise<{ success: boolean; message: string }> {
  const res = await callGas(gasUrl, 'ping', {});
  return {
    success: Boolean(res.success),
    message: res.message || (res.success ? 'Connected successfully.' : 'Connection failed.'),
  };
}

export async function gasLogin(
  gasUrl: string,
  role: 'admin' | 'engineer',
  userId: string,
  password: string
): Promise<{ success: boolean; user?: UserProfile; message?: string }> {
  const res = await callGas<{ user?: Record<string, unknown> }>(gasUrl, 'login', {
    role,
    userId,
    password,
  });
  if (!res.success || !res.user) {
    return { success: false, message: res.message || 'Invalid User ID or Password.' };
  }
  const u = res.user;
  const uid = String(u.userId || userId);
  return {
    success: true,
    user: {
      uid,
      userId: uid,
      email: String(u.email || ''),
      name: String(u.name || uid),
      role: u.role === 'admin' ? 'admin' : 'engineer',
      designation: String(u.designation || (role === 'admin' ? 'Administrator / BDO' : 'AE/JE')),
      district: String(u.district || ''),
      block: String(u.block || ''),
      allottedGPs: String(u.allottedGPs || ''),
      mobile: String(u.mobile || ''),
      title: String(u.title || ''),
      loginHistory: String(u.loginHistory || ''),
      token: String(u.token || ''),
      source: 'gas',
    },
  };
}

export async function gasResetPassword(
  gasUrl: string,
  role: 'admin' | 'engineer',
  userId: string,
  verificationValue: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> {
  const res = await callGas(gasUrl, 'resetPassword', {
    role,
    userId,
    verificationValue,
    newPassword,
  });
  return { success: Boolean(res.success), message: res.message || 'Done.' };
}

export interface GasPortalBundle {
  projects: ProjectRecord[];
  employees: EmployeeRecord[];
  schemes: SchemeRecord[];
  addresses: AddressRecord[];
  expenditureLogs: ExpenditureLogRecord[];
  updateRequests: UpdateRequestRecord[];
}

export async function gasFetchBootstrap(
  gasUrl: string,
  user: UserProfile
): Promise<GasPortalBundle> {
  const res = await callGas<{
    projects?: Record<string, unknown>[];
    trashProjects?: Record<string, unknown>[];
    schemes?: Record<string, unknown>[];
    addresses?: Record<string, unknown>[];
    employees?: Record<string, unknown>[];
    updateRequests?: Record<string, unknown>[];
    expLogs?: Record<string, unknown>[];
  }>(gasUrl, 'bootstrap', { userSession: toGasUserSession(user) });

  if (!res.success) {
    throw new Error(res.message || 'Failed to sync data from Google Sheet.');
  }

  const mapGasProject = (p: Record<string, unknown>, isTrash: boolean): ProjectRecord => {
    const sl = String(p.slNo ?? '');
    const before = splitPhotoCell(p.beforePhoto);
    const during = splitPhotoCell(p.duringPhoto);
    const after = splitPhotoCell(p.afterPhoto);
    const pLogs = Array.isArray(p.expLogs) ? p.expLogs : [];
    return {
      id: `${isTrash ? 'trash' : 'active'}_${sl}_${String(p.caseRecord ?? '').replace(/[^a-zA-Z0-9]/g, '')}`,
      slNo: sl,
      district: String(p.district ?? ''),
      block: String(p.block ?? ''),
      gp: String(p.gp ?? ''),
      caseRecord: String(p.caseRecord ?? ''),
      name: String(p.name ?? ''),
      noDamaged: String(p.noDamaged ?? ''),
      sanctionedRaw: String(p.sanctionedRaw ?? ''),
      sanctionedRs: Number(p.sanctionedRs ?? 0),
      type: String(p.type ?? ''),
      roadLen: String(p.roadLen ?? ''),
      noBreaches: String(p.noBreaches ?? ''),
      breachLen: String(p.breachLen ?? ''),
      totalLen: String(p.totalLen ?? ''),
      aeJeName: String(p.aeJeName ?? ''),
      assignedEmail: '',
      status: (String(p.status ?? 'Not Started') as ProjectStatus),
      scheme: String(p.scheme ?? ''),
      headOfAccount: String(p.headOfAccount ?? ''),
      beforePhotoId: before.url ? `gas_b_${sl}` : '',
      beforePhotoMeta: before.meta,
      beforePhotoUrl: before.url,
      duringPhotoId: during.url ? `gas_d_${sl}` : '',
      duringPhotoMeta: during.meta,
      duringPhotoUrl: during.url,
      afterPhotoId: after.url ? `gas_a_${sl}` : '',
      afterPhotoMeta: after.meta,
      afterPhotoUrl: after.url,
      totalExpRs: Number(p.totalExpRs ?? 0),
      billCount: pLogs.length,
      remark: String(p.remark ?? ''),
      isTrash,
      trashReason: isTrash ? String(p.remark ?? '') : '',
      gasHistoryText: String(p.history ?? ''),
      createdBy: 'gas',
    };
  };

  const activeProjects = (res.projects || []).map((p) => mapGasProject(p, false));
  const trashProjects = (res.trashProjects || []).map((p) => mapGasProject(p, true));
  const allProjects = [...activeProjects, ...trashProjects];
  const slToProjectId = new Map<string, string>();
  activeProjects.forEach((p) => slToProjectId.set(p.slNo, p.id));

  const employees: EmployeeRecord[] = (res.employees || []).map((e) => ({
    id: `emp_row_${String(e.rowIndex ?? e.slNo ?? '')}`,
    rowIndex: Number(e.rowIndex ?? 0),
    slNo: Number(e.slNo ?? 0),
    district: String(e.district ?? ''),
    block: String(e.block ?? ''),
    title: String(e.title ?? ''),
    name: String(e.name ?? ''),
    designation: String(e.designation ?? ''),
    allottedGPs: String(e.allottedGPs ?? ''),
    gender: (String(e.gender ?? '') as EmployeeRecord['gender']),
    email: String(e.email ?? ''),
    mobile: String(e.mobile ?? ''),
    userId: String(e.userId ?? ''),
    createdBy: 'gas',
  }));

  const schemes: SchemeRecord[] = (res.schemes || []).map((s, idx) => ({
    id: `sch_${String(s.slNo || idx)}`,
    slNo: String(s.slNo ?? ''),
    name: String(s.name ?? ''),
    accountNo: String(s.accountNo ?? ''),
    bank: String(s.bank ?? ''),
    ifsc: String(s.ifsc ?? ''),
    scope: 'public',
  }));

  const addresses: AddressRecord[] = (res.addresses || []).map((a, idx) => ({
    id: `addr_${idx}`,
    district: String(a.district ?? ''),
    block: String(a.block ?? ''),
    gp: String(a.gp ?? ''),
    village: String(a.village ?? ''),
    scope: 'public',
  }));

  const expenditureLogs: ExpenditureLogRecord[] = (res.expLogs || []).map((l, idx) => {
    const sl = String(l.slNo ?? '');
    return {
      id: `exp_${String(l.logId || idx)}`,
      logId: String(l.logId ?? ''),
      projectId: slToProjectId.get(sl) || sl,
      slNo: sl,
      caseRecord: String(l.caseRecord ?? ''),
      projectName: String(l.projectName ?? ''),
      phaseNo: String(l.phaseNo ?? ''),
      sanctionedRs: Number(l.sanctioned ?? 0),
      prevExpRs: Number(l.prevExp ?? 0),
      currentExpRs: Number(l.currentExp ?? 0),
      cumExpRs: Number(l.cumExp ?? 0),
      balanceRs: Number(l.balance ?? 0),
      billMediaId: '',
      billUrl: String(l.billUrl ?? ''),
      billFileName: `${String(l.phaseNo || 'RA_Bill')}.jpg`,
      uploadedBy: String(l.uploadedBy ?? ''),
      uploadedByUid: '',
      assignedEmail: '',
      displayTime: String(l.timestamp ?? ''),
    };
  });

  const updateRequests: UpdateRequestRecord[] = (res.updateRequests || []).map((r, idx) => ({
    id: `req_${String(r.tokenId || idx)}`,
    rowIndex: Number(r.rowIndex ?? 0),
    tokenId: String(r.tokenId ?? ''),
    projectId: slToProjectId.get(String(r.slNo ?? '')) || String(r.slNo ?? ''),
    slNo: String(r.slNo ?? ''),
    caseRecord: String(r.caseRecord ?? ''),
    projectName: String(r.projectName ?? ''),
    requestedBy: String(r.requestedBy ?? ''),
    requestedByEmail: '',
    requestedByUid: String(r.requestedBy ?? ''),
    fieldKey: '',
    fieldName: String(r.fieldName ?? ''),
    oldValue: String(r.oldValue ?? ''),
    newValue: String(r.newValue ?? ''),
    reason: String(r.reason ?? ''),
    status: (String(r.status ?? 'Pending') as UpdateRequestRecord['status']),
    adminRemark: String(r.adminRemark ?? ''),
    reviewedBy: '',
    displayTime: String(r.timestamp ?? ''),
  }));

  return {
    projects: allProjects,
    employees,
    schemes,
    addresses,
    expenditureLogs,
    updateRequests,
  };
}

export async function gasUploadPhoto(
  gasUrl: string,
  project: ProjectRecord,
  slot: 'before' | 'during' | 'after',
  photo: CompressedPhotoResult,
  user: UserProfile
): Promise<{ url: string; message: string }> {
  const res = await callGas<{ url?: string }>(gasUrl, 'uploadPhoto', {
    slNo: project.slNo,
    caseRecord: project.caseRecord,
    slot,
    base64Data: photo.dataUrl,
    fileName: photo.fileName,
    userSession: toGasUserSession(user),
  });
  if (!res.success) throw new Error(res.message || 'Photo upload failed.');
  return { url: res.url || '', message: res.message || 'Photo uploaded to Google Drive.' };
}

export async function gasAddRAExpenditure(
  gasUrl: string,
  project: ProjectRecord,
  amount: number,
  billPhoto: CompressedPhotoResult,
  user: UserProfile
): Promise<{ message: string; cumExp: number; balance: number }> {
  const res = await callGas<{ cumExp?: number; balance?: number }>(gasUrl, 'addRAExpenditure', {
    raPayload: {
      slNo: project.slNo,
      caseRecord: project.caseRecord,
      projectName: project.name,
      currentAmount: amount,
      base64Data: billPhoto.dataUrl,
      fileName: billPhoto.fileName,
    },
    userSession: toGasUserSession(user),
  });
  if (!res.success) throw new Error(res.message || 'RA bill upload failed.');
  return {
    message: res.message || 'RA bill saved to Google Sheet.',
    cumExp: Number(res.cumExp ?? 0),
    balance: Number(res.balance ?? 0),
  };
}

export async function gasUpdateProject(
  gasUrl: string,
  project: ProjectRecord,
  patch: Partial<ProjectRecord>,
  user: UserProfile
): Promise<string> {
  const res = await callGas(gasUrl, 'updateProject', {
    projectPayload: {
      slNo: project.slNo,
      district: patch.district ?? project.district,
      block: patch.block ?? project.block,
      gp: patch.gp ?? project.gp,
      caseRecord: patch.caseRecord ?? project.caseRecord,
      name: patch.name ?? project.name,
      sanctionedRaw: patch.sanctionedRaw ?? project.sanctionedRaw,
      status: patch.status ?? project.status,
      roadLen: patch.roadLen ?? project.roadLen,
      noBreaches: patch.noBreaches ?? project.noBreaches,
      breachLen: patch.breachLen ?? project.breachLen,
      totalLen: patch.totalLen ?? project.totalLen,
      aeJeName: patch.aeJeName ?? project.aeJeName,
      remark: patch.remark ?? project.remark,
    },
    userSession: toGasUserSession(user),
  });
  if (!res.success) throw new Error(res.message || 'Project update failed.');
  return res.message || 'Project updated in Google Sheet.';
}

export async function gasSoftDelete(
  gasUrl: string,
  slNo: string,
  reason: string,
  user: UserProfile
): Promise<string> {
  const res = await callGas(gasUrl, 'softDelete', {
    slNo,
    reason,
    userSession: toGasUserSession(user),
  });
  if (!res.success) throw new Error(res.message || 'Delete failed.');
  return res.message || 'Moved to Trash sheet.';
}

export async function gasRestoreProject(
  gasUrl: string,
  slNo: string,
  user: UserProfile
): Promise<string> {
  const res = await callGas(gasUrl, 'restore', {
    slNo,
    userSession: toGasUserSession(user),
  });
  if (!res.success) throw new Error(res.message || 'Restore failed.');
  return res.message || 'Restored from Trash.';
}

const GAS_FIELD_HEADER_MAP: Record<string, string> = {
  name: 'Name of the Project/ Infrastructure',
  sanctionedRaw: 'Funds Sanctioned as per SDRF/ NDRF Norms (Rs. in Lakh)',
  caseRecord: 'Case Record Number',
  status: 'Project Status',
  roadLen: 'Length of Road Damaged (in kms)',
  noBreaches: 'No. of Breaches',
  breachLen: 'Length of Breach (in kms)',
  totalLen: 'Total Length of Road & Breaches (in kms)',
  remark: 'Project Remark and Reason',
};

export async function gasSubmitUpdateRequest(
  gasUrl: string,
  project: ProjectRecord,
  fieldKey: string,
  oldValue: string,
  newValue: string,
  reason: string,
  user: UserProfile
): Promise<string> {
  const sheetFieldName =
    GAS_FIELD_HEADER_MAP[fieldKey] ||
    EDITABLE_REQUEST_FIELDS.find((f) => f.key === fieldKey)?.label ||
    fieldKey;
  const res = await callGas<{ tokenId?: string }>(gasUrl, 'submitUpdateRequest', {
    reqPayload: {
      slNo: project.slNo,
      caseRecord: project.caseRecord,
      projectName: project.name,
      fieldName: sheetFieldName,
      oldValue,
      newValue,
      reason,
    },
    userSession: toGasUserSession(user),
  });
  if (!res.success) throw new Error(res.message || 'Request submission failed.');
  return res.tokenId || 'SUBMITTED';
}

export async function gasReviewUpdateRequest(
  gasUrl: string,
  rowIndex: number,
  decision: 'Approved' | 'Rejected',
  adminRemark: string,
  user: UserProfile
): Promise<string> {
  const res = await callGas(gasUrl, 'reviewUpdateRequest', {
    rowIndex,
    decision,
    adminRemark,
    userSession: toGasUserSession(user),
  });
  if (!res.success) throw new Error(res.message || 'Token review failed.');
  return res.message || `Token marked as ${decision}.`;
}

export async function gasUpdateGPAllotment(
  gasUrl: string,
  gpName: string,
  empRowIndex: number,
  cascadeProjects: boolean,
  user: UserProfile
): Promise<string> {
  const res = await callGas(gasUrl, 'updateGPAllotment', {
    gpName,
    newEmpRowIndex: empRowIndex,
    cascadeProjects,
    userSession: toGasUserSession(user),
  });
  if (!res.success) throw new Error(res.message || 'GP allotment failed.');
  return res.message || 'GP allotment updated.';
}

export async function gasSaveEmployee(
  gasUrl: string,
  emp: Omit<EmployeeRecord, 'id' | 'createdBy'> & { id?: string; password?: string },
  user: UserProfile
): Promise<string> {
  const res = await callGas(gasUrl, 'saveEmployee', {
    emp: {
      rowIndex: emp.rowIndex || '',
      title: emp.title,
      name: emp.name,
      designation: emp.designation,
      gender: emp.gender,
      district: emp.district,
      block: emp.block,
      allottedGPs: emp.allottedGPs,
      email: emp.email,
      mobile: emp.mobile,
      userId: emp.userId,
      password: emp.password || '',
    },
    userSession: toGasUserSession(user),
  });
  if (!res.success) throw new Error(res.message || 'Save engineer failed.');
  return res.message || 'Engineer profile saved.';
}
