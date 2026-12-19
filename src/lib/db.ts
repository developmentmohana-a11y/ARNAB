import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  orderBy,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AddressRecord,
  CompressedPhotoResult,
  EmployeeRecord,
  ExpenditureLogRecord,
  MediaAssetRecord,
  ProjectHistoryItem,
  ProjectRecord,
  ProjectStatus,
  SchemeRecord,
  UpdateRequestRecord,
  UserProfile,
} from './types';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  clampStr,
  formatDisplayDate,
  makeSafeId,
  normalizeEmail,
  parseCurrencyToRupees,
} from './validation';

function mapProject(id: string, d: Record<string, unknown>): ProjectRecord {
  return {
    id,
    slNo: String(d.slNo ?? ''),
    district: String(d.district ?? ''),
    block: String(d.block ?? ''),
    gp: String(d.gp ?? ''),
    caseRecord: String(d.caseRecord ?? ''),
    name: String(d.name ?? ''),
    noDamaged: String(d.noDamaged ?? ''),
    sanctionedRaw: String(d.sanctionedRaw ?? ''),
    sanctionedRs: Number(d.sanctionedRs ?? 0),
    type: String(d.type ?? ''),
    roadLen: String(d.roadLen ?? ''),
    noBreaches: String(d.noBreaches ?? ''),
    breachLen: String(d.breachLen ?? ''),
    totalLen: String(d.totalLen ?? ''),
    aeJeName: String(d.aeJeName ?? ''),
    assignedEmail: String(d.assignedEmail ?? ''),
    status: (String(d.status ?? 'Not Started') as ProjectStatus),
    scheme: String(d.scheme ?? ''),
    headOfAccount: String(d.headOfAccount ?? ''),
    beforePhotoId: String(d.beforePhotoId ?? ''),
    beforePhotoMeta: String(d.beforePhotoMeta ?? ''),
    duringPhotoId: String(d.duringPhotoId ?? ''),
    duringPhotoMeta: String(d.duringPhotoMeta ?? ''),
    afterPhotoId: String(d.afterPhotoId ?? ''),
    afterPhotoMeta: String(d.afterPhotoMeta ?? ''),
    totalExpRs: Number(d.totalExpRs ?? 0),
    billCount: Number(d.billCount ?? 0),
    remark: String(d.remark ?? ''),
    isTrash: Boolean(d.isTrash),
    trashReason: String(d.trashReason ?? ''),
    createdBy: String(d.createdBy ?? ''),
  };
}

export async function ensureUserProfile(authUser: User): Promise<UserProfile> {
  const email = normalizeEmail(authUser.email);
  const uid = authUser.uid;
  const userRef = doc(db, 'users', uid);

  let isBootstrappedAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL && authUser.emailVerified;
  if (!isBootstrappedAdmin) {
    try {
      const admSnap = await getDoc(doc(db, 'admins', uid));
      if (admSnap.exists()) isBootstrappedAdmin = true;
    } catch {
      // ignore if not admin
    }
  }

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const d = snap.data();
      const role = isBootstrappedAdmin ? 'admin' : d.role === 'admin' ? 'admin' : 'engineer';
      return {
        uid,
        email: String(d.email ?? email),
        name: String(d.name ?? authUser.displayName ?? 'Portal User'),
        role,
        designation: String(d.designation ?? (role === 'admin' ? 'Administrator / BDO' : 'Junior Engineer')),
        district: String(d.district ?? 'Gajapati'),
        block: String(d.block ?? 'Mohana'),
        allottedGPs: String(d.allottedGPs ?? (role === 'admin' ? 'ALL' : '')),
        mobile: String(d.mobile ?? ''),
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  let matchedEmp: Partial<EmployeeRecord> | null = null;
  if (!isBootstrappedAdmin) {
    try {
      const eq = query(collection(db, 'employees'), where('email', '==', email), limit(1));
      const es = await getDocs(eq);
      if (!es.empty) {
        matchedEmp = es.docs[0].data() as EmployeeRecord;
      }
    } catch {
      // proceed with default engineer profile
    }
  }

  const role = isBootstrappedAdmin ? 'admin' : 'engineer';
  const profile: UserProfile = {
    uid,
    email,
    name: clampStr(matchedEmp?.name || authUser.displayName || email.split('@')[0] || 'User', 120),
    role,
    designation: clampStr(
      matchedEmp?.designation || (role === 'admin' ? 'Administrator / BDO' : 'Junior Engineer'),
      80
    ),
    district: clampStr(matchedEmp?.district || 'Gajapati', 80),
    block: clampStr(matchedEmp?.block || 'Mohana', 80),
    allottedGPs: clampStr(matchedEmp?.allottedGPs || (role === 'admin' ? 'ALL' : ''), 500),
    mobile: clampStr(matchedEmp?.mobile || '', 20),
  };

  try {
    await setDoc(userRef, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}`);
  }

  return profile;
}

export async function updateOwnUserProfile(
  uid: string,
  updates: { name: string; mobile: string; designation: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: clampStr(updates.name, 120),
      mobile: clampStr(updates.mobile, 20),
      designation: clampStr(updates.designation, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export interface PortalBundle {
  projects: ProjectRecord[];
  employees: EmployeeRecord[];
  schemes: SchemeRecord[];
  addresses: AddressRecord[];
  expenditureLogs: ExpenditureLogRecord[];
  updateRequests: UpdateRequestRecord[];
}

export async function fetchPortalBundle(user: UserProfile): Promise<PortalBundle> {
  const isAdmin = user.role === 'admin';
  const userEmail = normalizeEmail(user.email);

  const projects: ProjectRecord[] = [];
  const employees: EmployeeRecord[] = [];
  const schemes: SchemeRecord[] = [];
  const addresses: AddressRecord[] = [];
  const expenditureLogs: ExpenditureLogRecord[] = [];
  const updateRequests: UpdateRequestRecord[] = [];

  try {
    const pQuery = isAdmin
      ? query(collection(db, 'projects'), limit(500))
      : query(collection(db, 'projects'), where('assignedEmail', '==', userEmail), limit(250));
    const pSnap = await getDocs(pQuery);
    pSnap.forEach((ds) => projects.push(mapProject(ds.id, ds.data())));
    projects.sort((a, b) => Number(a.slNo) - Number(b.slNo) || a.slNo.localeCompare(b.slNo));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'projects');
  }

  try {
    const eQuery = isAdmin
      ? query(collection(db, 'employees'), limit(200))
      : query(collection(db, 'employees'), where('email', '==', userEmail), limit(5));
    const eSnap = await getDocs(eQuery);
    eSnap.forEach((ds) => {
      const d = ds.data();
      employees.push({
        id: ds.id,
        slNo: Number(d.slNo ?? 0),
        district: String(d.district ?? ''),
        block: String(d.block ?? ''),
        title: String(d.title ?? ''),
        name: String(d.name ?? ''),
        designation: String(d.designation ?? ''),
        allottedGPs: String(d.allottedGPs ?? ''),
        gender: (String(d.gender ?? '') as EmployeeRecord['gender']),
        email: String(d.email ?? ''),
        mobile: String(d.mobile ?? ''),
        userId: String(d.userId ?? ''),
        createdBy: String(d.createdBy ?? ''),
      });
    });
    employees.sort((a, b) => a.slNo - b.slNo);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'employees');
  }

  try {
    const sSnap = await getDocs(
      query(collection(db, 'schemes'), where('scope', '==', 'public'), limit(100))
    );
    sSnap.forEach((ds) => {
      const d = ds.data();
      schemes.push({
        id: ds.id,
        slNo: String(d.slNo ?? ''),
        name: String(d.name ?? ''),
        accountNo: String(d.accountNo ?? ''),
        bank: String(d.bank ?? ''),
        ifsc: String(d.ifsc ?? ''),
        scope: 'public',
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schemes');
  }

  try {
    const aSnap = await getDocs(
      query(collection(db, 'addresses'), where('scope', '==', 'public'), limit(300))
    );
    aSnap.forEach((ds) => {
      const d = ds.data();
      addresses.push({
        id: ds.id,
        district: String(d.district ?? ''),
        block: String(d.block ?? ''),
        gp: String(d.gp ?? ''),
        village: String(d.village ?? ''),
        scope: 'public',
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'addresses');
  }

  try {
    const expQuery = isAdmin
      ? query(collection(db, 'expenditureLogs'), limit(500))
      : query(collection(db, 'expenditureLogs'), where('assignedEmail', '==', userEmail), limit(250));
    const exSnap = await getDocs(expQuery);
    exSnap.forEach((ds) => {
      const d = ds.data();
      expenditureLogs.push({
        id: ds.id,
        logId: String(d.logId ?? ''),
        projectId: String(d.projectId ?? ''),
        slNo: String(d.slNo ?? ''),
        caseRecord: String(d.caseRecord ?? ''),
        projectName: String(d.projectName ?? ''),
        phaseNo: String(d.phaseNo ?? ''),
        sanctionedRs: Number(d.sanctionedRs ?? 0),
        prevExpRs: Number(d.prevExpRs ?? 0),
        currentExpRs: Number(d.currentExpRs ?? 0),
        cumExpRs: Number(d.cumExpRs ?? 0),
        balanceRs: Number(d.balanceRs ?? 0),
        billMediaId: String(d.billMediaId ?? ''),
        billFileName: String(d.billFileName ?? ''),
        uploadedBy: String(d.uploadedBy ?? ''),
        uploadedByUid: String(d.uploadedByUid ?? ''),
        assignedEmail: String(d.assignedEmail ?? ''),
        displayTime: String(d.displayTime ?? ''),
      });
    });
    expenditureLogs.sort((a, b) => b.logId.localeCompare(a.logId));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'expenditureLogs');
  }

  try {
    const reqQuery = isAdmin
      ? query(collection(db, 'updateRequests'), limit(300))
      : query(collection(db, 'updateRequests'), where('requestedByUid', '==', user.uid), limit(150));
    const rSnap = await getDocs(reqQuery);
    rSnap.forEach((ds) => {
      const d = ds.data();
      updateRequests.push({
        id: ds.id,
        tokenId: String(d.tokenId ?? ''),
        projectId: String(d.projectId ?? ''),
        slNo: String(d.slNo ?? ''),
        caseRecord: String(d.caseRecord ?? ''),
        projectName: String(d.projectName ?? ''),
        requestedBy: String(d.requestedBy ?? ''),
        requestedByEmail: String(d.requestedByEmail ?? ''),
        requestedByUid: String(d.requestedByUid ?? ''),
        fieldKey: String(d.fieldKey ?? ''),
        fieldName: String(d.fieldName ?? ''),
        oldValue: String(d.oldValue ?? ''),
        newValue: String(d.newValue ?? ''),
        reason: String(d.reason ?? ''),
        status: (String(d.status ?? 'Pending') as UpdateRequestRecord['status']),
        adminRemark: String(d.adminRemark ?? ''),
        reviewedBy: String(d.reviewedBy ?? ''),
        displayTime: String(d.displayTime ?? ''),
      });
    });
    updateRequests.sort((a, b) => b.tokenId.localeCompare(a.tokenId));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'updateRequests');
  }

  return { projects, employees, schemes, addresses, expenditureLogs, updateRequests };
}

export async function fetchMediaById(mediaId: string): Promise<MediaAssetRecord | null> {
  if (!mediaId) return null;
  try {
    const snap = await getDoc(doc(db, 'media', mediaId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: snap.id,
      projectId: String(d.projectId ?? ''),
      kind: d.kind as MediaAssetRecord['kind'],
      fileName: String(d.fileName ?? ''),
      mimeType: String(d.mimeType ?? 'image/jpeg'),
      dataUrl: String(d.dataUrl ?? ''),
      origSizeKB: Number(d.origSizeKB ?? 0),
      compSizeKB: Number(d.compSizeKB ?? 0),
      geoLabel: String(d.geoLabel ?? ''),
      watermarked: Boolean(d.watermarked),
      uploadedBy: String(d.uploadedBy ?? ''),
      uploadedByUid: String(d.uploadedByUid ?? ''),
      assignedEmail: String(d.assignedEmail ?? ''),
      displayTime: String(d.displayTime ?? ''),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `media/${mediaId}`);
  }
}

export async function fetchProjectHistory(projectId: string): Promise<ProjectHistoryItem[]> {
  try {
    const q = query(
      collection(db, 'projects', projectId, 'history'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((ds) => {
      const d = ds.data();
      return {
        id: ds.id,
        action: String(d.action ?? ''),
        actorName: String(d.actorName ?? ''),
        actorUid: String(d.actorUid ?? ''),
        displayTime: String(d.displayTime ?? ''),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `projects/${projectId}/history`);
  }
}

export async function uploadProgressPhotoAtomic(
  project: ProjectRecord,
  slot: 'before' | 'during' | 'after',
  photo: CompressedPhotoResult,
  user: UserProfile
): Promise<{ mediaId: string; metaText: string }> {
  const mediaId = makeSafeId(`med_${slot}`);
  const histId = makeSafeId('hist');
  const displayTime = formatDisplayDate(new Date(), true);
  const shortDate = formatDisplayDate(new Date(), false);
  const metaParts = [`Uploaded ${shortDate}`];
  if (photo.geoLabel) metaParts.push(photo.geoLabel);
  const metaText = clampStr(metaParts.join(' · '), 200);

  const batch = writeBatch(db);
  batch.set(doc(db, 'media', mediaId), {
    projectId: project.id,
    kind: slot,
    fileName: clampStr(photo.fileName, 160),
    mimeType: clampStr(photo.mimeType, 40),
    dataUrl: photo.dataUrl,
    origSizeKB: photo.origSizeKB,
    compSizeKB: photo.compSizeKB,
    geoLabel: clampStr(photo.geoLabel, 120),
    watermarked: photo.watermarked,
    uploadedBy: clampStr(user.name, 120),
    uploadedByUid: user.uid,
    assignedEmail: normalizeEmail(project.assignedEmail),
    displayTime,
    createdAt: serverTimestamp(),
  });

  const slotPatch =
    slot === 'before'
      ? { beforePhotoId: mediaId, beforePhotoMeta: metaText }
      : slot === 'during'
      ? { duringPhotoId: mediaId, duringPhotoMeta: metaText }
      : { afterPhotoId: mediaId, afterPhotoMeta: metaText };

  batch.update(doc(db, 'projects', project.id), {
    ...slotPatch,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'projects', project.id, 'history', histId), {
    action: clampStr(
      `${slot.toUpperCase()} progress photo uploaded (${photo.compSizeKB} KB)${photo.geoLabel ? ` at ${photo.geoLabel}` : ''}`,
      400
    ),
    actorName: clampStr(user.name, 120),
    actorUid: user.uid,
    displayTime,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { mediaId, metaText };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `projects/${project.id}`);
  }
}

export async function addRAExpenditureAtomic(
  project: ProjectRecord,
  currentExpRs: number,
  billPhoto: CompressedPhotoResult,
  user: UserProfile
): Promise<{ logId: string; billMediaId: string; cumExpRs: number; balanceRs: number }> {
  const mediaId = makeSafeId('bill');
  const expDocId = makeSafeId('exp');
  const histId = makeSafeId('hist');
  const now = new Date();
  const displayTime = formatDisplayDate(now, true);
  const stampCode = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(
    now.getMinutes()
  ).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
  const logId = `EXP-${stampCode}`;
  const nextBillCount = Number(project.billCount || 0) + 1;
  const phaseNo = `Phase ${nextBillCount}`;
  const prevExpRs = Number(project.totalExpRs || 0);
  const amount = Math.round(Number(currentExpRs || 0));
  const cumExpRs = prevExpRs + amount;
  const balanceRs = Number(project.sanctionedRs || 0) - cumExpRs;

  const batch = writeBatch(db);
  batch.set(doc(db, 'media', mediaId), {
    projectId: project.id,
    kind: 'ra_bill',
    fileName: clampStr(billPhoto.fileName, 160),
    mimeType: clampStr(billPhoto.mimeType, 40),
    dataUrl: billPhoto.dataUrl,
    origSizeKB: billPhoto.origSizeKB,
    compSizeKB: billPhoto.compSizeKB,
    geoLabel: clampStr(billPhoto.geoLabel, 120),
    watermarked: billPhoto.watermarked,
    uploadedBy: clampStr(user.name, 120),
    uploadedByUid: user.uid,
    assignedEmail: normalizeEmail(project.assignedEmail),
    displayTime,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'expenditureLogs', expDocId), {
    logId,
    projectId: project.id,
    slNo: clampStr(project.slNo, 32),
    caseRecord: clampStr(project.caseRecord, 100),
    projectName: clampStr(project.name, 240),
    phaseNo,
    sanctionedRs: Number(project.sanctionedRs || 0),
    prevExpRs,
    currentExpRs: amount,
    cumExpRs,
    balanceRs,
    billMediaId: mediaId,
    billFileName: clampStr(billPhoto.fileName, 160),
    uploadedBy: clampStr(user.name, 120),
    uploadedByUid: user.uid,
    assignedEmail: normalizeEmail(project.assignedEmail),
    displayTime,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'projects', project.id), {
    totalExpRs: cumExpRs,
    billCount: nextBillCount,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'projects', project.id, 'history', histId), {
    action: clampStr(
      `${phaseNo} RA Expenditure bill uploaded: ₹${amount.toLocaleString('en-IN')} (Cumulative: ₹${cumExpRs.toLocaleString('en-IN')})`,
      400
    ),
    actorName: clampStr(user.name, 120),
    actorUid: user.uid,
    displayTime,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { logId, billMediaId: mediaId, cumExpRs, balanceRs };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `expenditureLogs/${expDocId}`);
  }
}

export async function createProject(
  input: Omit<
    ProjectRecord,
    | 'id'
    | 'sanctionedRs'
    | 'beforePhotoId'
    | 'beforePhotoMeta'
    | 'duringPhotoId'
    | 'duringPhotoMeta'
    | 'afterPhotoId'
    | 'afterPhotoMeta'
    | 'totalExpRs'
    | 'billCount'
    | 'isTrash'
    | 'trashReason'
    | 'createdBy'
  >,
  user: UserProfile
): Promise<string> {
  const id = makeSafeId('proj');
  const histId = makeSafeId('hist');
  const sanctionedRs = parseCurrencyToRupees(input.sanctionedRaw);
  const displayTime = formatDisplayDate(new Date(), true);

  const batch = writeBatch(db);
  batch.set(doc(db, 'projects', id), {
    slNo: clampStr(input.slNo, 32),
    district: clampStr(input.district, 80),
    block: clampStr(input.block, 80),
    gp: clampStr(input.gp, 120),
    caseRecord: clampStr(input.caseRecord, 100),
    name: clampStr(input.name, 240),
    noDamaged: clampStr(input.noDamaged, 40),
    sanctionedRaw: clampStr(input.sanctionedRaw, 40),
    sanctionedRs,
    type: clampStr(input.type, 120),
    roadLen: clampStr(input.roadLen, 40),
    noBreaches: clampStr(input.noBreaches, 40),
    breachLen: clampStr(input.breachLen, 40),
    totalLen: clampStr(input.totalLen, 40),
    aeJeName: clampStr(input.aeJeName, 120),
    assignedEmail: normalizeEmail(input.assignedEmail),
    status: input.status,
    scheme: clampStr(input.scheme, 160),
    headOfAccount: clampStr(input.headOfAccount, 200),
    beforePhotoId: '',
    beforePhotoMeta: '',
    duringPhotoId: '',
    duringPhotoMeta: '',
    afterPhotoId: '',
    afterPhotoMeta: '',
    totalExpRs: 0,
    billCount: 0,
    remark: clampStr(input.remark, 500),
    isTrash: false,
    trashReason: '',
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'projects', id, 'history', histId), {
    action: clampStr(`Project record created (${input.caseRecord || input.slNo})`, 400),
    actorName: clampStr(user.name, 120),
    actorUid: user.uid,
    displayTime,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `projects/${id}`);
  }
}

export async function updateProjectDirect(
  project: ProjectRecord,
  patch: Partial<ProjectRecord>,
  user: UserProfile
): Promise<void> {
  const histId = makeSafeId('hist');
  const displayTime = formatDisplayDate(new Date(), true);
  const sanctionedRaw = patch.sanctionedRaw !== undefined ? patch.sanctionedRaw : project.sanctionedRaw;
  const sanctionedRs = parseCurrencyToRupees(sanctionedRaw);

  const changedKeys = Object.keys(patch).filter(
    (k) => String((patch as Record<string, unknown>)[k] ?? '') !== String((project as unknown as Record<string, unknown>)[k] ?? '')
  );

  const batch = writeBatch(db);
  batch.update(doc(db, 'projects', project.id), {
    district: clampStr(patch.district ?? project.district, 80),
    block: clampStr(patch.block ?? project.block, 80),
    gp: clampStr(patch.gp ?? project.gp, 120),
    caseRecord: clampStr(patch.caseRecord ?? project.caseRecord, 100),
    name: clampStr(patch.name ?? project.name, 240),
    noDamaged: clampStr(patch.noDamaged ?? project.noDamaged, 40),
    sanctionedRaw: clampStr(sanctionedRaw, 40),
    sanctionedRs,
    type: clampStr(patch.type ?? project.type, 120),
    roadLen: clampStr(patch.roadLen ?? project.roadLen, 40),
    noBreaches: clampStr(patch.noBreaches ?? project.noBreaches, 40),
    breachLen: clampStr(patch.breachLen ?? project.breachLen, 40),
    totalLen: clampStr(patch.totalLen ?? project.totalLen, 40),
    aeJeName: clampStr(patch.aeJeName ?? project.aeJeName, 120),
    assignedEmail: normalizeEmail(patch.assignedEmail ?? project.assignedEmail),
    status: patch.status ?? project.status,
    scheme: clampStr(patch.scheme ?? project.scheme, 160),
    headOfAccount: clampStr(patch.headOfAccount ?? project.headOfAccount, 200),
    remark: clampStr(patch.remark ?? project.remark, 500),
    updatedAt: serverTimestamp(),
  });

  if (changedKeys.length > 0) {
    batch.set(doc(db, 'projects', project.id, 'history', histId), {
      action: clampStr(`Admin updated fields: ${changedKeys.join(', ')}`, 400),
      actorName: clampStr(user.name, 120),
      actorUid: user.uid,
      displayTime,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}`);
  }
}

export async function softDeleteProject(
  project: ProjectRecord,
  reason: string,
  user: UserProfile
): Promise<void> {
  const histId = makeSafeId('hist');
  const displayTime = formatDisplayDate(new Date(), true);
  const safeReason = clampStr(reason || 'Moved to Trash by Admin', 300);

  const batch = writeBatch(db);
  batch.update(doc(db, 'projects', project.id), {
    isTrash: true,
    trashReason: safeReason,
    remark: clampStr(`${project.remark ? project.remark + ' | ' : ''}DELETED: ${safeReason}`, 500),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'projects', project.id, 'history', histId), {
    action: clampStr(`Moved to Trash. Reason: ${safeReason}`, 400),
    actorName: clampStr(user.name, 120),
    actorUid: user.uid,
    displayTime,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}`);
  }
}

export async function restoreTrashProject(project: ProjectRecord, user: UserProfile): Promise<void> {
  const histId = makeSafeId('hist');
  const displayTime = formatDisplayDate(new Date(), true);

  const batch = writeBatch(db);
  batch.update(doc(db, 'projects', project.id), {
    isTrash: false,
    trashReason: '',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'projects', project.id, 'history', histId), {
    action: 'Restored from Trash to Active Project Database',
    actorName: clampStr(user.name, 120),
    actorUid: user.uid,
    displayTime,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `projects/${project.id}`);
  }
}

export async function submitUpdateRequest(
  project: ProjectRecord,
  fieldKey: string,
  fieldName: string,
  oldValue: string,
  newValue: string,
  reason: string,
  user: UserProfile,
  existingCount: number
): Promise<string> {
  const reqId = makeSafeId('req');
  const yr = new Date().getFullYear();
  const tokenId = `REQ-${yr}-${String(existingCount + 1).padStart(4, '0')}`;
  const displayTime = formatDisplayDate(new Date(), true);

  try {
    await setDoc(doc(db, 'updateRequests', reqId), {
      tokenId,
      projectId: project.id,
      slNo: clampStr(project.slNo, 32),
      caseRecord: clampStr(project.caseRecord, 100),
      projectName: clampStr(project.name, 240),
      requestedBy: clampStr(user.name, 120),
      requestedByEmail: normalizeEmail(user.email),
      requestedByUid: user.uid,
      fieldKey: clampStr(fieldKey, 40),
      fieldName: clampStr(fieldName, 120),
      oldValue: clampStr(oldValue, 500),
      newValue: clampStr(newValue, 500),
      reason: clampStr(reason, 500),
      status: 'Pending',
      adminRemark: '',
      reviewedBy: '',
      displayTime,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return tokenId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `updateRequests/${reqId}`);
  }
}

export async function reviewUpdateRequest(
  req: UpdateRequestRecord,
  decision: 'Approved' | 'Rejected',
  adminRemark: string,
  user: UserProfile
): Promise<void> {
  const histId = makeSafeId('hist');
  const displayTime = formatDisplayDate(new Date(), true);
  const batch = writeBatch(db);

  batch.update(doc(db, 'updateRequests', req.id), {
    status: decision,
    adminRemark: clampStr(adminRemark, 300),
    reviewedBy: clampStr(user.name, 120),
    updatedAt: serverTimestamp(),
  });

  if (decision === 'Approved' && req.fieldKey) {
    const allowedKeys = new Set([
      'name',
      'sanctionedRaw',
      'caseRecord',
      'status',
      'roadLen',
      'noBreaches',
      'breachLen',
      'totalLen',
      'remark',
    ]);
    if (allowedKeys.has(req.fieldKey)) {
      const updatePayload: Record<string, unknown> = {
        [req.fieldKey]: req.newValue,
        updatedAt: serverTimestamp(),
      };
      if (req.fieldKey === 'sanctionedRaw') {
        updatePayload.sanctionedRs = parseCurrencyToRupees(req.newValue);
      }
      batch.update(doc(db, 'projects', req.projectId), updatePayload);
      batch.set(doc(db, 'projects', req.projectId, 'history', histId), {
        action: clampStr(
          `Token ${req.tokenId} APPROVED: ${req.fieldName} updated to "${req.newValue}"`,
          400
        ),
        actorName: clampStr(user.name, 120),
        actorUid: user.uid,
        displayTime,
        createdAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `updateRequests/${req.id}`);
  }
}

export async function saveEmployeeProfile(
  emp: Omit<EmployeeRecord, 'id' | 'createdBy'> & { id?: string },
  user: UserProfile
): Promise<void> {
  const isEdit = Boolean(emp.id);
  const id = emp.id || makeSafeId('emp');
  const payload = {
    slNo: Number(emp.slNo || 0),
    district: clampStr(emp.district || user.district, 80),
    block: clampStr(emp.block || user.block, 80),
    title: clampStr(emp.title || 'Sri', 20),
    name: clampStr(emp.name, 120),
    designation: clampStr(emp.designation || 'Junior Engineer', 80),
    allottedGPs: clampStr(emp.allottedGPs, 600),
    gender: emp.gender || 'Male',
    email: normalizeEmail(emp.email),
    mobile: clampStr(emp.mobile, 20),
    userId: clampStr(emp.userId || emp.email.split('@')[0], 64),
  };

  try {
    if (isEdit) {
      await updateDoc(doc(db, 'employees', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'employees', id), {
        ...payload,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, `employees/${id}`);
  }
}

export async function updateGPAllotmentAtomic(
  gpName: string,
  targetEmp: EmployeeRecord,
  allEmployees: EmployeeRecord[],
  allProjects: ProjectRecord[],
  cascadeProjects: boolean,
  user: UserProfile
): Promise<number> {
  const gpNorm = gpName.trim().toLowerCase();
  const batch = writeBatch(db);
  const displayTime = formatDisplayDate(new Date(), true);

  for (const emp of allEmployees) {
    let gps = emp.allottedGPs
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const hadIt = gps.some((g) => g.toLowerCase() === gpNorm);

    if (emp.id === targetEmp.id) {
      if (!hadIt) {
        gps.push(gpName);
        batch.update(doc(db, 'employees', emp.id), {
          allottedGPs: clampStr(gps.join(', '), 600),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (hadIt) {
      gps = gps.filter((g) => g.toLowerCase() !== gpNorm);
      batch.update(doc(db, 'employees', emp.id), {
        allottedGPs: clampStr(gps.join(', '), 600),
        updatedAt: serverTimestamp(),
      });
    }
  }

  let cascaded = 0;
  if (cascadeProjects) {
    for (const p of allProjects) {
      if (!p.isTrash && p.gp.trim().toLowerCase() === gpNorm) {
        batch.update(doc(db, 'projects', p.id), {
          aeJeName: clampStr(targetEmp.name, 120),
          assignedEmail: normalizeEmail(targetEmp.email),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'projects', p.id, 'history', makeSafeId('hist')), {
          action: clampStr(`GP ${gpName} re-allotted to ${targetEmp.name}`, 400),
          actorName: clampStr(user.name, 120),
          actorUid: user.uid,
          displayTime,
          createdAt: serverTimestamp(),
        });
        cascaded++;
      }
    }
  }

  try {
    await batch.commit();
    return cascaded;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'employees');
  }
}

export async function addAddressRecord(
  district: string,
  block: string,
  gp: string,
  village: string,
  user: UserProfile
): Promise<void> {
  const id = makeSafeId('addr');
  try {
    await setDoc(doc(db, 'addresses', id), {
      district: clampStr(district, 80),
      block: clampStr(block, 80),
      gp: clampStr(gp, 120),
      village: clampStr(village, 120),
      scope: 'public',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `addresses/${id}`);
  }
}

export async function addSchemeRecord(
  slNo: string,
  name: string,
  accountNo: string,
  bank: string,
  ifsc: string,
  user: UserProfile
): Promise<void> {
  const id = makeSafeId('sch');
  try {
    await setDoc(doc(db, 'schemes', id), {
      slNo: clampStr(slNo, 20),
      name: clampStr(name, 160),
      accountNo: clampStr(accountNo, 60),
      bank: clampStr(bank, 120),
      ifsc: clampStr(ifsc, 20),
      scope: 'public',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `schemes/${id}`);
  }
}

export async function seedSampleMohanaData(user: UserProfile): Promise<boolean> {
  const seedRef = doc(db, 'meta', 'seed_status');
  try {
    const snap = await getDoc(seedRef);
    if (snap.exists() && snap.data().seeded === true) {
      return false;
    }
  } catch {
    // proceed
  }

  const batch = writeBatch(db);
  const displayTime = formatDisplayDate(new Date(), true);

  const schemes = [
    { id: 'sch_sdrf_1', slNo: '1', name: 'SDRF Restoration Grant', accountNo: '39104200118', bank: 'State Bank of India', ifsc: 'SBIN0003421' },
    { id: 'sch_ndrf_2', slNo: '2', name: 'NDRF Special Assistance', accountNo: '39104200992', bank: 'State Bank of India', ifsc: 'SBIN0003421' },
  ];
  for (const { id, ...s } of schemes) {
    batch.set(doc(db, 'schemes', id), { ...s, scope: 'public', createdBy: user.uid, createdAt: serverTimestamp() });
  }

  const addrs = [
    { id: 'addr_mohana_1', district: 'Gajapati', block: 'Mohana', gp: 'Mohana', village: 'Mohana Proper' },
    { id: 'addr_chandragiri_2', district: 'Gajapati', block: 'Mohana', gp: 'Chandragiri', village: 'Chandragiri' },
    { id: 'addr_adava_3', district: 'Gajapati', block: 'Mohana', gp: 'Adava', village: 'Adava Bazar' },
    { id: 'addr_luhagudi_4', district: 'Gajapati', block: 'Mohana', gp: 'Luhagudi', village: 'Luhagudi' },
  ];
  for (const { id, ...a } of addrs) {
    batch.set(doc(db, 'addresses', id), { ...a, scope: 'public', createdBy: user.uid, createdAt: serverTimestamp() });
  }

  const emps = [
    {
      id: 'emp_ae_1',
      slNo: 1,
      district: 'Gajapati',
      block: 'Mohana',
      title: 'Sri',
      name: 'Rajesh Kumar Panda',
      designation: 'Assistant Engineer',
      allottedGPs: 'Mohana, Chandragiri',
      gender: 'Male',
      email: user.email,
      mobile: '9437001122',
      userId: 'ae_mohana',
    },
    {
      id: 'emp_je_2',
      slNo: 2,
      district: 'Gajapati',
      block: 'Mohana',
      title: 'Smt',
      name: 'Sujata Mohanty',
      designation: 'Junior Engineer',
      allottedGPs: 'Adava, Luhagudi',
      gender: 'Female',
      email: 'je.adava@example.gov.in',
      mobile: '9437003344',
      userId: 'je_adava',
    },
  ];
  for (const { id, ...e } of emps) {
    batch.set(doc(db, 'employees', id), {
      ...e,
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const projects: Array<{
    id: string;
    slNo: string;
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
    remark: string;
  }> = [
    {
      id: 'proj_sample_1',
      slNo: '1',
      gp: 'Mohana',
      caseRecord: 'CR-SDRF-2026-01',
      name: 'Restoration of Mohana to Nuagada Rural Road',
      noDamaged: '1',
      sanctionedRaw: '8.50',
      sanctionedRs: 850000,
      type: 'Rural Road',
      roadLen: '2.4',
      noBreaches: '2',
      breachLen: '0.18',
      totalLen: '2.58',
      aeJeName: 'Rajesh Kumar Panda',
      assignedEmail: user.email,
      status: 'Ongoing',
      scheme: 'SDRF Restoration Grant',
      headOfAccount: '2245-02-101-SDRF-Roads',
      remark: 'Earthwork complete; WBM & culvert repair in progress.',
    },
    {
      id: 'proj_sample_2',
      slNo: '2',
      gp: 'Chandragiri',
      caseRecord: 'CR-SDRF-2026-02',
      name: 'Repair of Primary School Boundary Wall & Roof',
      noDamaged: '1',
      sanctionedRaw: '4.20',
      sanctionedRs: 420000,
      type: 'School Building',
      roadLen: '0',
      noBreaches: '0',
      breachLen: '0',
      totalLen: '0',
      aeJeName: 'Rajesh Kumar Panda',
      assignedEmail: user.email,
      status: 'Completed',
      scheme: 'SDRF Restoration Grant',
      headOfAccount: '2245-02-101-SDRF-Edu',
      remark: 'Final inspection pending photo verification.',
    },
    {
      id: 'proj_sample_3',
      slNo: '3',
      gp: 'Adava',
      caseRecord: 'CR-NDRF-2026-03',
      name: 'Breach Closure on Adava Check Dam Embankment',
      noDamaged: '2',
      sanctionedRaw: '12.00',
      sanctionedRs: 1200000,
      type: 'Irrigation / Embankment',
      roadLen: '0.6',
      noBreaches: '3',
      breachLen: '0.32',
      totalLen: '0.92',
      aeJeName: 'Sujata Mohanty',
      assignedEmail: 'je.adava@example.gov.in',
      status: 'Ongoing',
      scheme: 'NDRF Special Assistance',
      headOfAccount: '2245-02-102-NDRF-Irrig',
      remark: 'Stone pitching started on upstream face.',
    },
    {
      id: 'proj_sample_4',
      slNo: '4',
      gp: 'Luhagudi',
      caseRecord: 'CR-SDRF-2026-04',
      name: 'Reconstruction of Pipe Culvert near Luhagudi Market',
      noDamaged: '1',
      sanctionedRaw: '3.75',
      sanctionedRs: 375000,
      type: 'Culvert / Bridge',
      roadLen: '0.1',
      noBreaches: '1',
      breachLen: '0.05',
      totalLen: '0.15',
      aeJeName: 'Sujata Mohanty',
      assignedEmail: 'je.adava@example.gov.in',
      status: 'Not Started',
      scheme: 'SDRF Restoration Grant',
      headOfAccount: '2245-02-101-SDRF-Roads',
      remark: 'Site layout scheduled this week.',
    },
  ];

  for (const { id, ...p } of projects) {
    batch.set(doc(db, 'projects', id), {
      ...p,
      district: 'Gajapati',
      block: 'Mohana',
      beforePhotoId: '',
      beforePhotoMeta: '',
      duringPhotoId: '',
      duringPhotoMeta: '',
      afterPhotoId: '',
      afterPhotoMeta: '',
      totalExpRs: 0,
      billCount: 0,
      isTrash: false,
      trashReason: '',
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'projects', id, 'history', makeSafeId('hist')), {
      action: 'Sample record initialized for Mohana Block testing',
      actorName: clampStr(user.name, 120),
      actorUid: user.uid,
      displayTime,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(seedRef, {
    seeded: true,
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'meta/seed_status');
  }
}
