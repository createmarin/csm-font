import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  CSM_PROFILE_LIMITS,
  generateCsmIdCode,
  normalizeProfilePayload,
  type CsmProfile,
  type CsmProfileFormInput,
  type CsmProfilePrivate,
} from './csmProfileSchema';

const PUBLIC_COLLECTION = 'csmProfiles';
const PRIVATE_COLLECTION = 'csmProfilesPrivate';

export interface LoadedCsmAccount {
  profile: CsmProfile | null;
  privateInfo: CsmProfilePrivate | null;
}

export async function fetchCsmAccount(uid: string): Promise<LoadedCsmAccount> {
  const publicPath = `${PUBLIC_COLLECTION}/${uid}`;
  const privatePath = `${PRIVATE_COLLECTION}/${uid}`;

  let profile: CsmProfile | null = null;
  let privateInfo: CsmProfilePrivate | null = null;

  try {
    const publicSnap = await getDoc(doc(db, PUBLIC_COLLECTION, uid));
    if (publicSnap.exists()) {
      profile = publicSnap.data() as CsmProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, publicPath);
  }

  try {
    const privateSnap = await getDoc(doc(db, PRIVATE_COLLECTION, uid));
    if (privateSnap.exists()) {
      privateInfo = privateSnap.data() as CsmProfilePrivate;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, privatePath);
  }

  return { profile, privateInfo };
}

export async function createCsmProfile(
  user: User,
  input: CsmProfileFormInput
): Promise<LoadedCsmAccount> {
  const uid = user.uid;
  const clean = normalizeProfilePayload(input);
  const csmIdCode = generateCsmIdCode(uid);
  const email = (user.email ?? '').slice(0, CSM_PROFILE_LIMITS.emailMax);
  const emailVerified = Boolean(user.emailVerified);

  const publicRef = doc(db, PUBLIC_COLLECTION, uid);
  const privateRef = doc(db, PRIVATE_COLLECTION, uid);

  const batch = writeBatch(db);
  batch.set(publicRef, {
    uid,
    csmIdCode,
    displayName: clean.displayName,
    handle: clean.handle,
    bio: clean.bio,
    roleTitle: clean.roleTitle,
    homeStation: clean.homeStation,
    avatarColor: clean.avatarColor,
    cardTheme: clean.cardTheme,
    favoriteLine: clean.favoriteLine,
    photoURL: clean.photoURL,
    links: clean.links,
    isGateCheckedIn: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(privateRef, {
    uid,
    email,
    emailVerified,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${PUBLIC_COLLECTION}/${uid}`);
  }

  return fetchCsmAccount(uid);
}

export async function updateCsmProfile(
  uid: string,
  input: CsmProfileFormInput
): Promise<CsmProfile | null> {
  const clean = normalizeProfilePayload(input);
  const publicPath = `${PUBLIC_COLLECTION}/${uid}`;
  const publicRef = doc(db, PUBLIC_COLLECTION, uid);

  try {
    await updateDoc(publicRef, {
      displayName: clean.displayName,
      handle: clean.handle,
      bio: clean.bio,
      roleTitle: clean.roleTitle,
      homeStation: clean.homeStation,
      avatarColor: clean.avatarColor,
      cardTheme: clean.cardTheme,
      favoriteLine: clean.favoriteLine,
      photoURL: clean.photoURL,
      links: clean.links,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, publicPath);
  }

  try {
    const snap = await getDoc(publicRef);
    return snap.exists() ? (snap.data() as CsmProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, publicPath);
  }
}

export async function setCsmGateStatus(
  uid: string,
  isGateCheckedIn: boolean
): Promise<void> {
  const publicPath = `${PUBLIC_COLLECTION}/${uid}`;
  try {
    await updateDoc(doc(db, PUBLIC_COLLECTION, uid), {
      isGateCheckedIn,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, publicPath);
  }
}

export async function deleteCsmProfile(uid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, PUBLIC_COLLECTION, uid));
  batch.delete(doc(db, PRIVATE_COLLECTION, uid));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${PUBLIC_COLLECTION}/${uid}`);
  }
}
