import { doc, getDoc, setDoc, updateDoc, collection, getDocs } from 'firebase/firestore';
import { auth, db, googleProvider, signInWithPopup, signOut } from '../firebase/config';
import {
  cleanShopValue,
  PLACEHOLDER_ADDRESSES,
  PLACEHOLDER_PHONES,
  PLACEHOLDER_SHOP_NAMES,
} from '../firebase/format';
import { runGuarded } from '../firebase/guards';
import type { B2bPartnerProfile, DirectoryOwner, PublicBranding, UserProfile } from '../types/models';

export async function signInWithGoogle() {
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, googleProvider);
  const user = cred.user;
  // Sync minimal directory & user profile without wiping existing fields
  const userRef = doc(db, 'users', user.uid);
  const snap = await getDoc(userRef);
  const existing: Partial<UserProfile> = snap.exists() ? (snap.data() as Partial<UserProfile>) : {};
  const personalName = (existing.personalName || user.displayName || '').trim();
  const patch: Record<string, unknown> = {
    email: user.email || existing.email || '',
  };
  if (!existing.personalName && personalName) patch.personalName = personalName;
  await setDoc(userRef, patch, { merge: true });

  const dirRef = doc(db, 'global_owners_directory', user.uid);
  const dirSnap = await getDoc(dirRef);
  const dirExisting = dirSnap.exists() ? (dirSnap.data() as Partial<DirectoryOwner>) : {};
  await setDoc(
    dirRef,
    {
      email: user.email || dirExisting.email || '',
      personalName: dirExisting.personalName || personalName,
      ownerName: dirExisting.ownerName || existing.ownerName || personalName,
      shopName: cleanShopValue(dirExisting.shopName || existing.shopName, PLACEHOLDER_SHOP_NAMES),
      phone: cleanShopValue(dirExisting.phone || existing.shopPhone, PLACEHOLDER_PHONES),
      personalPhone: dirExisting.personalPhone || existing.phone || '',
      address: cleanShopValue(dirExisting.address || existing.shopAddress, PLACEHOLDER_ADDRESSES),
      personalAddress: dirExisting.personalAddress || existing.address || '',
    },
    { merge: true }
  );
  return user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function saveProfileSettings(uid: string, profile: Partial<UserProfile>): Promise<void> {
  await runGuarded(`save_profile_${uid}`, async () => {
    const personalName = (profile.personalName || '').trim();
    const phone = (profile.phone || '').trim();
    const address = (profile.address || '').trim();
    const shopName = cleanShopValue(profile.shopName, PLACEHOLDER_SHOP_NAMES);
    const shopPhone = cleanShopValue(profile.shopPhone, PLACEHOLDER_PHONES);
    const shopAddress = cleanShopValue(profile.shopAddress, PLACEHOLDER_ADDRESSES);
    const ownerName = (profile.ownerName || personalName).trim();

    await setDoc(
      doc(db, 'users', uid),
      {
        personalName,
        ownerName,
        phone,
        address,
        shopName,
        shopPhone,
        shopAddress,
      },
      { merge: true }
    );

    const brandingPayload: PublicBranding = {
      shopName,
      shopPhone,
      shopAddress,
      ownerName,
    };
    await setDoc(doc(db, 'users', uid, 'public_meta', 'branding'), brandingPayload, { merge: true });

    await setDoc(
      doc(db, 'global_owners_directory', uid),
      {
        personalName,
        ownerName,
        personalPhone: phone,
        personalAddress: address,
        shopName,
        phone: shopPhone || phone,
        address: shopAddress || address,
        email: profile.email || auth.currentUser?.email || '',
      },
      { merge: true }
    );
  });
}

export async function setB2bEnabled(uid: string, enabled: boolean, isSubUser: boolean): Promise<void> {
  if (isSubUser) throw new Error('Only the shop owner can toggle B2B Material Ledger.');
  await runGuarded(`toggle_b2b_${uid}`, async () => {
    await setDoc(doc(db, 'users', uid), { b2bEnabled: enabled }, { merge: true });
  });
}

export async function fetchPartnerProfile(uid: string, fallbackName = 'Partner Shop'): Promise<B2bPartnerProfile> {
  let branding: PublicBranding = {};
  let dir: Partial<DirectoryOwner> = {};
  try {
    const bSnap = await getDoc(doc(db, 'users', uid, 'public_meta', 'branding'));
    if (bSnap.exists()) branding = bSnap.data() as PublicBranding;
  } catch {
    // Public meta may not exist yet
  }
  try {
    const dSnap = await getDoc(doc(db, 'global_owners_directory', uid));
    if (dSnap.exists()) dir = dSnap.data() as Partial<DirectoryOwner>;
  } catch {
    // Directory fallback
  }
  const shopName =
    cleanShopValue(branding.shopName, PLACEHOLDER_SHOP_NAMES) ||
    cleanShopValue(dir.shopName, PLACEHOLDER_SHOP_NAMES) ||
    fallbackName;
  const proprietorName =
    (branding.ownerName || '').trim() ||
    (dir.ownerName || '').trim() ||
    (dir.personalName || '').trim();
  const phone =
    cleanShopValue(branding.shopPhone, PLACEHOLDER_PHONES) ||
    cleanShopValue(dir.phone, PLACEHOLDER_PHONES) ||
    (dir.personalPhone || '').trim();
  const address =
    cleanShopValue(branding.shopAddress, PLACEHOLDER_ADDRESSES) ||
    cleanShopValue(dir.address, PLACEHOLDER_ADDRESSES) ||
    (dir.personalAddress || '').trim();

  return { uid, shopName, proprietorName, phone, address };
}

export async function searchDirectoryOwners(term: string, excludeUid: string): Promise<DirectoryOwner[]> {
  const q = term.trim().toLowerCase();
  const snap = await getDocs(collection(db, 'global_owners_directory'));
  const results: DirectoryOwner[] = [];
  snap.forEach((docSnap) => {
    if (docSnap.id === excludeUid) return;
    const d = docSnap.data() as Partial<DirectoryOwner>;
    const row: DirectoryOwner = {
      uid: docSnap.id,
      shopName: cleanShopValue(d.shopName, PLACEHOLDER_SHOP_NAMES),
      ownerName: d.ownerName || '',
      personalName: d.personalName || '',
      phone: cleanShopValue(d.phone, PLACEHOLDER_PHONES),
      personalPhone: d.personalPhone || '',
      address: cleanShopValue(d.address, PLACEHOLDER_ADDRESSES),
      personalAddress: d.personalAddress || '',
      email: d.email || '',
    };
    if (!q) {
      results.push(row);
      return;
    }
    const hay = [
      row.shopName,
      row.ownerName,
      row.personalName,
      row.phone,
      row.personalPhone,
      row.address,
      row.email,
    ]
      .join(' ')
      .toLowerCase();
    if (hay.includes(q)) results.push(row);
  });
  return results;
}

export function getDisplayShopOrName(profile: Partial<UserProfile> | null | undefined): string {
  if (!profile) return 'Tailor Shop';
  const shop = cleanShopValue(profile.shopName, PLACEHOLDER_SHOP_NAMES);
  return shop || profile.personalName || profile.ownerName || profile.email || 'Tailor Shop';
}

export async function requestAccountDeletion(uid: string): Promise<void> {
  await runGuarded(`del_account_${uid}`, async () => {
    await updateDoc(doc(db, 'users', uid), {
      deletionRequestedAt: Date.now(),
      updatedAt: Date.now(),
    });
  });
}
