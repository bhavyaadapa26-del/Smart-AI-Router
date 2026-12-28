import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  ItineraryStop,
  SavedPlaceRecord,
  SupportedLang,
  TripRecord,
  UserProfileRecord,
} from '../types.ts';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase connectivity issue: client is offline.');
    }
  }
}
void testConnection();

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);
  return cleaned || `id_${Date.now()}`;
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

function clamp(val: string | undefined | null, max: number, fallback = ''): string {
  const str = (val ?? fallback).toString().trim();
  return str.slice(0, max);
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(cred.user);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<UserProfileRecord> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfileRecord;
    }
    const profile = {
      uid: user.uid,
      displayName: clamp(user.displayName || user.email?.split('@')[0], 80, 'Traveler'),
      email: clamp(user.email, 160, ''),
      preferredLanguage: 'en' as SupportedLang,
      homeCity: '',
      travelStyle: 'Balanced' as const,
      budgetTier: 'Moderate' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile as unknown as UserProfileRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfileRecord, 'displayName' | 'preferredLanguage' | 'homeCity' | 'travelStyle' | 'budgetTier'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) payload.displayName = clamp(updates.displayName, 80, 'Traveler');
    if (updates.preferredLanguage !== undefined) payload.preferredLanguage = updates.preferredLanguage;
    if (updates.homeCity !== undefined) payload.homeCity = clamp(updates.homeCity, 100);
    if (updates.travelStyle !== undefined) payload.travelStyle = updates.travelStyle;
    if (updates.budgetTier !== undefined) payload.budgetTier = updates.budgetTier;
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchTrips(uid: string): Promise<TripRecord[]> {
  const path = `users/${uid}/trips`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as TripRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createTripWithStops(
  uid: string,
  tripInput: {
    title: string;
    originName: string;
    destinationName: string;
    state: string;
    durationDays: number;
    budgetTier: 'Budget' | 'Moderate' | 'Luxury';
    startDate: string;
    notes: string;
  },
  stops: Omit<ItineraryStop, 'id'>[]
): Promise<TripRecord> {
  const tripId = makeId('trip');
  const tripPath = `users/${uid}/trips/${tripId}`;
  const clampedStops = stops.slice(0, 40);
  try {
    const batch = writeBatch(db);
    const tripRef = doc(db, 'users', uid, 'trips', tripId);
    const tripDoc = {
      id: tripId,
      ownerId: uid,
      title: clamp(tripInput.title, 140, tripInput.destinationName),
      originName: clamp(tripInput.originName, 180),
      destinationName: clamp(tripInput.destinationName, 180, 'India Destination'),
      state: clamp(tripInput.state, 80),
      durationDays: Math.min(Math.max(Math.round(tripInput.durationDays), 1), 30),
      budgetTier: tripInput.budgetTier,
      startDate: clamp(tripInput.startDate, 20),
      notes: clamp(tripInput.notes, 1000),
      stopsCount: clampedStops.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(tripRef, tripDoc);

    clampedStops.forEach((s, idx) => {
      const stopId = makeId(`stop${idx}`);
      const stopRef = doc(db, 'users', uid, 'trips', tripId, 'stops', stopId);
      batch.set(stopRef, {
        id: stopId,
        ownerId: uid,
        tripId,
        dayNumber: Math.min(Math.max(Math.round(s.dayNumber), 1), 30),
        orderIndex: Math.min(Math.max(Math.round(s.orderIndex ?? idx), 0), 500),
        name: clamp(s.name, 160, 'Stop'),
        category: clamp(s.category, 60),
        description: clamp(s.description, 600),
        bestTime: clamp(s.bestTime, 140),
        duration: clamp(s.duration, 80),
        lat: Number.isFinite(s.lat) ? s.lat : 20.5937,
        lng: Number.isFinite(s.lng) ? s.lng : 78.9629,
        detourInfo: clamp(s.detourInfo, 160),
        createdAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return tripDoc as unknown as TripRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, tripPath);
  }
}

export async function fetchTripStops(uid: string, tripId: string): Promise<ItineraryStop[]> {
  const path = `users/${uid}/trips/${tripId}/stops`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      where('tripId', '==', tripId),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ItineraryStop)
      .sort((a, b) => a.dayNumber - b.dayNumber || a.orderIndex - b.orderIndex);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addStopToTrip(
  uid: string,
  tripId: string,
  stop: Omit<ItineraryStop, 'id'>,
  newStopsCount: number
): Promise<ItineraryStop> {
  const stopId = makeId('stop');
  const stopPath = `users/${uid}/trips/${tripId}/stops/${stopId}`;
  try {
    const stopRef = doc(db, 'users', uid, 'trips', tripId, 'stops', stopId);
    const docData = {
      id: stopId,
      ownerId: uid,
      tripId,
      dayNumber: Math.min(Math.max(Math.round(stop.dayNumber), 1), 30),
      orderIndex: Math.min(Math.max(Math.round(stop.orderIndex), 0), 500),
      name: clamp(stop.name, 160, 'Stop'),
      category: clamp(stop.category, 60),
      description: clamp(stop.description, 600),
      bestTime: clamp(stop.bestTime, 140),
      duration: clamp(stop.duration, 80),
      lat: Number.isFinite(stop.lat) ? stop.lat : 20.5937,
      lng: Number.isFinite(stop.lng) ? stop.lng : 78.9629,
      detourInfo: clamp(stop.detourInfo, 160),
      createdAt: serverTimestamp(),
    };
    const batch = writeBatch(db);
    batch.set(stopRef, docData);
    batch.update(doc(db, 'users', uid, 'trips', tripId), {
      stopsCount: Math.min(Math.max(newStopsCount, 0), 200),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return docData as unknown as ItineraryStop;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, stopPath);
  }
}

export async function removeStopFromTrip(
  uid: string,
  tripId: string,
  stopId: string,
  newStopsCount: number
): Promise<void> {
  const stopPath = `users/${uid}/trips/${tripId}/stops/${stopId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'trips', tripId, 'stops', stopId));
    batch.update(doc(db, 'users', uid, 'trips', tripId), {
      stopsCount: Math.min(Math.max(newStopsCount, 0), 200),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, stopPath);
  }
}

export async function updateTripMeta(
  uid: string,
  tripId: string,
  updates: Partial<Pick<TripRecord, 'title' | 'startDate' | 'notes' | 'budgetTier'>>
): Promise<void> {
  const path = `users/${uid}/trips/${tripId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined) payload.title = clamp(updates.title, 140, 'Trip');
    if (updates.startDate !== undefined) payload.startDate = clamp(updates.startDate, 20);
    if (updates.notes !== undefined) payload.notes = clamp(updates.notes, 1000);
    if (updates.budgetTier !== undefined) payload.budgetTier = updates.budgetTier;
    await updateDoc(doc(db, 'users', uid, 'trips', tripId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeTrip(uid: string, tripId: string): Promise<void> {
  const path = `users/${uid}/trips/${tripId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'trips', tripId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchSavedPlaces(uid: string): Promise<SavedPlaceRecord[]> {
  const path = `users/${uid}/savedPlaces`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SavedPlaceRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePlaceRecord(
  uid: string,
  place: Omit<SavedPlaceRecord, 'id' | 'ownerId' | 'createdAt'>
): Promise<SavedPlaceRecord> {
  const placeId = sanitizeId(place.name.toLowerCase().replace(/\s+/g, '_')).slice(0, 80);
  const path = `users/${uid}/savedPlaces/${placeId}`;
  try {
    const docData = {
      id: placeId,
      ownerId: uid,
      name: clamp(place.name, 160, 'Saved Place'),
      category: clamp(place.category, 60, 'Attraction'),
      city: clamp(place.city, 100),
      state: clamp(place.state, 80),
      description: clamp(place.description, 600),
      bestTime: clamp(place.bestTime, 160),
      address: clamp(place.address, 240),
      lat: Number.isFinite(place.lat) ? place.lat : 20.5937,
      lng: Number.isFinite(place.lng) ? place.lng : 78.9629,
      mapsUrl: clamp(place.mapsUrl, 400),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'savedPlaces', placeId), docData);
    return docData as unknown as SavedPlaceRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeSavedPlace(uid: string, placeId: string): Promise<void> {
  const path = `users/${uid}/savedPlaces/${placeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedPlaces', placeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
