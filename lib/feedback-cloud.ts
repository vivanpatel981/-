import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { getFirebaseServices } from './firebase';
import { handleFirestoreError, OperationType } from './firestore-errors';
import {
  buildFirestoreFeedbackPayload,
  createFeedbackDocId,
  isValidFeedbackCategory,
  isValidFeedbackDocId,
  isValidFeedbackRating,
  type FeedbackCategory,
  type FeedbackRating,
  type SanitizedFeedbackInput,
} from './feedback-store';

export interface CloudFeedbackEntry {
  id: string;
  category: FeedbackCategory;
  rating: FeedbackRating;
  message: string;
  email?: string;
  includeDeviceInfo: boolean;
  deviceSummary?: string;
  createdAt: string;
}

function toIsoTimestamp(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

export async function submitFeedbackToCloud(
  sanitized: SanitizedFeedbackInput,
  docId = createFeedbackDocId()
): Promise<{
  savedToCloud: boolean;
  id: string;
  createdAt: string;
  error?: string;
}> {
  const { db, auth, configured } = getFirebaseServices();
  const safeId = isValidFeedbackDocId(docId) ? docId : createFeedbackDocId();
  const nowIso = new Date().toISOString();

  if (!configured || !db) {
    return {
      savedToCloud: false,
      id: safeId,
      createdAt: nowIso,
      error: 'Cloud database keys are not configured in .env yet.',
    };
  }

  const path = `feedback/${safeId}`;
  try {
    const payload = {
      ...buildFirestoreFeedbackPayload(safeId, sanitized),
      createdAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'feedback', safeId), payload);
    return { savedToCloud: true, id: safeId, createdAt: nowIso };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, path, auth);
    } catch (wrapped) {
      return {
        savedToCloud: false,
        id: safeId,
        createdAt: nowIso,
        error: wrapped instanceof Error ? wrapped.message : 'Unable to save feedback to cloud.',
      };
    }
  }
}

export async function fetchAdminFeedbackFromCloud(): Promise<CloudFeedbackEntry[]> {
  const { db, auth, configured } = getFirebaseServices();
  if (!configured || !db) {
    throw new Error('Firebase configuration is missing in .env.');
  }

  try {
    const q = query(collection(db, 'feedback'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    const items: CloudFeedbackEntry[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      const rawCat = typeof data.category === 'string' ? data.category : 'other';
      const rawRating = Number(data.rating);
      items.push({
        id: docSnap.id,
        category: isValidFeedbackCategory(rawCat) ? rawCat : 'other',
        rating: isValidFeedbackRating(rawRating) ? rawRating : 5,
        message: typeof data.message === 'string' ? data.message : '',
        email: typeof data.email === 'string' ? data.email : undefined,
        includeDeviceInfo: Boolean(data.includeDeviceInfo),
        deviceSummary:
          typeof data.deviceSummary === 'string' ? data.deviceSummary : undefined,
        createdAt: toIsoTimestamp(data.createdAt),
      });
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'feedback', auth);
  }
}

export async function deleteAdminFeedbackFromCloud(id: string): Promise<void> {
  if (!isValidFeedbackDocId(id)) {
    throw new Error('Invalid feedback document ID.');
  }
  const { db, auth, configured } = getFirebaseServices();
  if (!configured || !db) {
    throw new Error('Firebase configuration is missing in .env.');
  }

  const path = `feedback/${id}`;
  try {
    await deleteDoc(doc(db, 'feedback', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path, auth);
  }
}
