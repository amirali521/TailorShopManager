# TailorShopManager — 1:1 Web App / PWA Handoff Blueprint

> **Purpose:** Use this document as the single source of truth when building the **Web App / PWA** version of **TailorShopManager** inside your **existing supported website project** (or in another AI Studio workspace). It mirrors the Android app's exact Firebase project, all 31 Firestore collections, field names, business rules, and design system so Web and Android stay **100% live-synced with zero data conflicts**.

---

## 0. Should You Add This to Your Existing Supported Website?

**Yes — adding it to your existing website project is the best and cleanest choice.**

- **One domain, one deployment, one SSL certificate** (e.g., `https://yourwebsite.com/app` or a dedicated subdomain `https://app.yourwebsite.com`).
- **Zero conflict with Android:** The Web App connects to the exact same Firebase project (`tailorflow-17625`) using the Firebase Web SDK, while the Android app continues using `app/google-services.json` (`com.tailorshopmanager.tsm`).
- **Keep public website pages isolated:** Leave your existing landing/support/privacy/terms pages untouched on `/`, `/support`, `/privacy`, etc. Mount the authenticated TailorShopManager app under `/app/*` with its own layout, theme wrapper, and PWA manifest scope (`/app/`).
- **Works everywhere:** Desktop PC, tablets, and Android/iOS browsers can install it as a PWA. If you ever want a Windows-only `.exe`, wrap the exact same built site with **Tauri** (recommended, tiny installer) or **Electron** (see Section 2.4).
- **Only rule:** Never rename any Firestore collection, field, enum string, or document ID format defined in Section 4.

---

## 1. Firebase Console Setup Checklist

Do **not** create a new Firebase project. Reuse **`tailorflow-17625`**.

1. Open [Firebase Console](https://console.firebase.google.com/) → select **`tailorflow-17625`**.
2. Go to **Project Settings → General → Your apps → Add app → Web (`</>`)**.
   - App nickname: `TailorShopManager Web`
   - Copy the generated `firebaseConfig` values (store them in environment variables only — **never hardcode keys in source code**).
3. Go to **Authentication → Settings → Authorized domains** and add:
   - `localhost` (for dev)
   - Your existing website domain (e.g., `yourwebsite.com`, `app.yourwebsite.com`)
   - Any preview/hosting domain your AI Studio web workspace uses.
4. Go to **Authentication → Sign-in method**:
   - Confirm **Google** is enabled.
   - **Do NOT enable or call Anonymous Sign-In** — Android and backend rules require Google Sign-In only.
5. **Storage Bucket** (already provisioned): `tailorflow-17625.firebasestorage.app`.
6. **Firestore Rules:** Keep your existing production rules in Firebase Console. Verify that authenticated users can access their own `users/{uid}/...`, active helpers can access allowed `users/{ownerId}/...` according to `helper_links/{uid}`, and `b2b_links`/`b2b_entries`/`b2b_invites`/`chats` check participant UIDs.

---

## 2. Commands: Project Setup, Build & Optional Windows `.exe`

### 2.1 If Creating a Standalone React + Vite + TypeScript Web App
```bash
npm create vite@latest tailorshop-web -- --template react-ts
cd tailorshop-web
npm install
npm install firebase react-router-dom lucide-react date-fns
npm install -D tailwindcss @tailwindcss/vite vite-plugin-pwa
```

### 2.2 If Adding to an Existing React / Vite Website Project
Run inside your existing website root:
```bash
npm install firebase react-router-dom lucide-react date-fns
npm install -D vite-plugin-pwa
```
*(If your existing website uses Next.js, put the app inside `app/app/page.tsx` with `'use client'`, use `NEXT_PUBLIC_FIREBASE_*` env vars instead of `VITE_FIREBASE_*`, and keep all Firestore logic client-side.)*

### 2.3 Environment Variables (`.env.example` → `.env.local` / Hosting Secrets)
Never commit real values to Git. Declare placeholders in `.env.example` and paste real values from Firebase Console into your hosting / AI Studio **Secrets** panel:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=tailorflow-17625.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=tailorflow-17625
VITE_FIREBASE_STORAGE_BUCKET=tailorflow-17625.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

### 2.4 Local Dev & Production Build Commands
```bash
npm run dev      # Local dev server
npm run build    # Production bundle (dist/)
npm run preview  # Verify production build locally
```

### 2.5 Optional: Wrap as a Windows-Only Desktop App (`.exe`)
After the Web App is built and working (or hosted at `https://yourwebsite.com/app`):
```bash
# Option A: Tauri (recommended — lightweight native WebView2 Windows .exe)
npm install -D @tauri-apps/cli
npx tauri init
# Point frontendDist to ../dist (or your hosted URL) and set window title "TailorShopManager"
npx tauri build
# Output: src-tauri/target/release/bundle/nsis/*.exe and .../msi/*.msi

# Option B: Electron (if you prefer Chromium bundled)
npm install -D electron electron-builder
```

### 2.6 PWA Manifest Setup (`public/manifest.webmanifest` or `vite-plugin-pwa`)
```json
{
  "name": "TailorShopManager",
  "short_name": "TailorShop",
  "start_url": "/app",
  "scope": "/app",
  "display": "standalone",
  "background_color": "#FBF8F3",
  "theme_color": "#9E6B0D",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

---

## 3. Recommended Folder Structure (Inside Existing Website)

```text
src/
  app/
    firebase/
      config.ts              # initializeApp, auth (GoogleAuthProvider), db (persistentLocalCache)
      guards.ts              # atomic in-flight op lock Set<string> (anti double-submit)
      format.ts              # formatCompactAmount (K/M/B, NO currency signs)
    types/
      models.ts              # Exact TS interfaces matching Section 4
    services/
      authService.ts         # Google Sign-In, profile sync, branding, directory
      shopService.ts         # Customers, templates, fields, measurements, values
      ledgerService.ts       # Ledger, orders, payments, inventory
      staffService.ts        # Employees, work records, payment/advance records
      b2bService.ts          # B2B links, invites, entries, catalog, stock delta
      helperService.ts       # Helper invites, allowed_helpers, helper_links
      chatService.ts         # Chats, messages, measurement sharing, block, report
      notificationService.ts # users/{uid}/notifications
    context/
      AppContext.tsx         # activeOwnerId, isSubUser, helperPerms, theme, live listeners
    pages/
      AuthGate.tsx           # Google Sign-In screen (preserves public website pages outside /app)
      AppShell.tsx           # Responsive sidebar rail (PC/tablet) + bottom nav (mobile)
      CustomersPage.tsx      # Customers + measurement sheets + orders + payments
      InventoryPage.tsx      # Stock + ONLY place where Profit & Loss is calculated/shown
      TemplatesPage.tsx      # Sizing templates & custom fields builder
      StaffPage.tsx          # Employees, work logs, payment/advance cycles
      B2bPage.tsx            # Seller Partners + Buyer Purchases + Catalog + Statements
      ChatsPage.tsx          # Directory search, chats, measurement cards, helper/b2b requests
      ProfilePage.tsx        # Personal Profile, optional Shop Info, Helpers, Notifications, Theme
    components/
      ReceiptModal.tsx       # Single-order/payment receipt & full period statement (print/share)
      SelectMeasurementsModal.tsx # Searchable multi-select measurement sharing modal
      CompactUI.tsx          # Compact buttons, inputs, 24px filter pills, slim summary cards
    styles/
      tokens.css             # Exact Modern Bespoke Atelier light/dark CSS variables
```

---

## 4. Complete 1:1 Firestore Schema (All 31 Collections)

**Critical Rules:**
- **Soft-Delete Entities** (`isDeleted: boolean`, default `false`): Always filter `where('isDeleted', '==', false)` (or filter client-side if documents may omit the field) and set `{ isDeleted: true, updatedAt: Date.now(), isSynced: true }` instead of deleting the doc.
- **Hard-Delete Entities:** Only `b2b_entries` and `users/{ownerId}/b2b_items` are hard-deleted with `deleteDoc()`.
- **Timestamps:** All stored as epoch **milliseconds** (`number`, e.g., `Date.now()` — matches Kotlin `Long`).
- **Boolean flags:** Store `isSynced: true` when written from Web.
- **Deterministic IDs:**
  - Pair chat ID: `[uidA, uidB].sort().join('_')`
  - B2B link ID: `[uidA, uidB].sort().join('_')`
  - B2B invite ID: `${requesterId}_${targetId}`
  - Helper invite ID: `${ownerId}_${helperUid}`

### 4.1 Account, Profile & Discovery Collections

1. **`users/{uid}`**
   - `email?: string`
   - `personalName?: string` (primary name; fallback proprietor name if `shopOwnerName` is blank)
   - `ownerName?: string`
   - `phone?: string`
   - `address?: string`
   - `shopName?: string` (optional)
   - `shopPhone?: string` (optional)
   - `shopAddress?: string` (optional)
   - `b2bEnabled?: boolean`

2. **`users/{uid}/public_meta/branding`** *(single doc with ID `branding`)*
   - `shopName?: string`
   - `shopPhone?: string`
   - `shopAddress?: string`
   - `ownerName?: string`
   - **Ignore placeholder strings when reading:** `"TailorShopManager"`, `"+1 (555) 019-9922"`, `"City Tailoring Blvd, Suite 100"`.

3. **`global_owners_directory/{uid}`**
   - `shopName?: string`
   - `ownerName?: string`
   - `personalName?: string`
   - `phone?: string`
   - `personalPhone?: string`
   - `address?: string`
   - `personalAddress?: string`
   - `email?: string`

4. **`users/{uid}/notifications/{id}`**
   - `id: string`
   - `senderId: string`
   - `senderName: string`
   - `title: string`
   - `message: string`
   - `timestamp: number`
   - `isRead: boolean`

5. **`users/{uid}/blocks/{blockedUid}`** and **`users/{blockedUid}/blocked_by/{uid}`** *(write/delete in a single Firestore batch)*
   - `blocks`: `{ blocked: true, timestamp: number }`
   - `blocked_by`: `{ blockedByMe: true, timestamp: number }`

6. **`user_reports/{reportId}`**
   - `id: string`
   - `reporterId: string`
   - `reporterName: string`
   - `reportedUserId: string`
   - `reportedUserName: string`
   - `reason: string`
   - `description: string`
   - `timestamp: number`
   - `type: "user" | "message"`
   - `messageId?: string`
   - `messageContent?: string`

7. **Legacy / Preserve (Do not delete or repurpose):**
   - `shop_codes`
   - `users/{ownerId}/sub_users`
   - `global_sub_users`

### 4.2 Core Shop Collections (Under `users/{activeOwnerId}/`, ALL Soft-Deleted)

8. **`users/{ownerId}/customers/{id}`**
   - `id: string`
   - `userId: string` (ownerId)
   - `name: string`
   - `phone: string`
   - `address: string`
   - `updatedAt: number`
   - `isSynced: boolean`
   - `isDeleted: boolean`

9. **`users/{ownerId}/sizing_templates/{id}`**
   - `id: string`, `userId: string`, `name: string`
   - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

10. **`users/{ownerId}/measurement_fields/{id}`**
    - `id: string`, `userId: string`, `templateId: string`
    - `label: string`
    - `type: "TEXT" | "NUMBER" | "RADIO" | "CHECKBOX"`
    - `options: string` (comma-separated)
    - `displayOrder: number`
    - `isDemand: boolean`
    - `hasSubInput: boolean`
    - `subInputType: "TEXT" | "NUMBER" | "RADIO" | "CHECKBOX" | string`
    - `subInputLabel: string`
    - `subInputOptions: string`
    - `subInputTargetOption: string`
    - `hasNoteInput: boolean`
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

11. **`users/{ownerId}/customer_measurements/{id}`**
    - `id: string`, `userId: string`, `customerId: string`
    - `templateId: string`
    - `templateName: string` (snapshot name at save time)
    - `title: string`
    - `date: number`
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

12. **`users/{ownerId}/measurement_values/{id}`**
    - `id: string`, `userId: string`, `customerId: string`, `measurementId: string`, `fieldId: string`
    - `value: string`, `subValue: string`, `note: string`
    - Snapshot fields (so deleting/editing a template never breaks saved cards):
      `fieldLabel: string`, `fieldType: string`, `fieldOptions: string`, `displayOrder: number`, `isDemand: boolean`, `hasSubInput: boolean`, `subInputType: string`, `subInputLabel: string`, `subInputOptions: string`, `subInputTargetOption: string`, `hasNoteInput: boolean`
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

13. **`users/{ownerId}/inventory_items/{id}`**
    - `id: string`, `userId: string`, `name: string`
    - `unitType: "Meters" | "Suits"`
    - `purchasePrice: number`
    - `sellingPrice: number`
    - `stockQuantity: number` (integer)
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`
    - Computed (not stored):
      - `profitPerUnit = sellingPrice - purchasePrice`
      - `totalPotentialProfit = profitPerUnit * stockQuantity`

14. **`users/{ownerId}/ledger_records/{id}`**
    - `id: string`, `userId: string`, `customerId: string`
    - `totalValue: number`, `amountPaid: number`, `pendingDebt: number`
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

15. **`users/{ownerId}/order_records/{id}`**
    - `id: string`, `userId: string`, `customerId: string`, `ledgerId: string`
    - `itemName: string`, `price: number`, `quantity: number`, `orderDate: number`
    - `isCompleted: boolean`
    - `status: "PENDING" | "COMPLETED" | "RETURNED"`
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

16. **`users/{ownerId}/payment_records/{id}`**
    - `id: string`, `userId: string`, `customerId: string`, `ledgerId: string`
    - `amountPaid: number`, `paymentDate: number`, `note: string`
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

### 4.3 Staff / Employee Collections (Under `users/{activeOwnerId}/`, ALL Soft-Deleted)

17. **`users/{ownerId}/employees/{id}`**
    - `id: string`, `userId: string`, `name: string`, `phoneOrEmail: string`, `role: string`
    - `defaultPieceRate: number`, `notes: string`, `createdAt: number`
    - `rateItemsJson: string` (JSON array of `{ name: string, rate: number }`)
    - `isCycleOpen: boolean`
    - `wagePermission: "NONE" | "ADD_ONLY" | "ADD_AND_EDIT"`
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

18. **`users/{ownerId}/employee_work_records/{id}`**
    - `id: string`, `userId: string`, `employeeId: string`, `suitType: string`
    - `piecesCount: number`, `ratePaid: number`, `totalAmount: number`
    - `date: number`, `notes: string`, `isClosed: boolean`
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

19. **`users/{ownerId}/employee_payment_records/{id}`**
    - `id: string`, `userId: string`, `employeeId: string`
    - `paymentType: "PAYMENT" | "ADVANCE"`
    - `amount: number`, `date: number`, `notes: string`, `isClosed: boolean`
    - `updatedAt: number`, `isSynced: boolean`, `isDeleted: boolean`

### 4.4 B2B Wholesale / Partner Ledger Collections

20. **`users/{ownerId}/b2b_items/{id}`** *(hard-delete OK; no stock tracking)*
    - `id: string`, `ownerId: string`, `name: string`, `defaultPrice: number`, `updatedAt: number`

21. **`b2b_invites/{requesterId}_{targetId}`**
    - `id: string`, `requesterId: string`, `requesterName: string`, `requesterShopName: string`
    - `targetId: string`, `targetName: string`
    - `status: "PENDING" | "ACCEPTED" | "DECLINED" | "REMOVED"`
    - `chatId: string`, `chatMessageId: string`
    - `createdAt: number`, `updatedAt: number`

22. **`b2b_links/{minUid}_{maxUid}`**
    - `id: string`, `partnerAId: string`, `partnerAName: string`
    - `partnerBId: string`, `partnerBName: string`
    - `participants: [string, string]` *(query with `where('participants', 'array-contains', uid)`)*
    - `linkedAt: number`
    - **Multi-partner support:** Unlimited buyers (seller's `Partners` view) and unlimited sellers (buyer's `Purchases` view grouped by `sellerId`).

23. **`b2b_entries/{entryId}`** *(hard-delete OK)*
    - `id: string`
    - `sellerId: string`, `sellerName: string`
    - `buyerId: string`, `buyerName: string`
    - `entryType: "ORDER" | "PAYMENT"`
    - `items: Array<{ name: string; quantity: number; unitPrice: number; total: number; inventoryItemId?: string; costPrice?: number }>`
    - `totalAmount: number`
    - `paidAmount: number`
    - `balanceDelta: number` *(ORDER remaining debt = positive `totalAmount - paidAmount`; PAYMENT = negative `-paidAmount`)*
    - `paymentStatus: "FULL" | "PARTIAL" | "PENDING" | "PAYMENT"`
    - `note: string`
    - `createdAt: number`, `updatedAt: number`
    - `createdByUid: string`, `createdByName: string`
    - **STRICT INVENTORY P&L RULE:** `inventoryItemId` and `costPrice` are ONLY stored when an item is picked from **Inventory stock**. Profit/loss (`total - costPrice * quantity`) MUST **only** be calculated and displayed on the **Inventory Page** — NEVER in B2B cards, B2B dialogs, statements, or receipts.

### 4.5 Helper / Multi-Staff Access Collections

24. **`helper_invites/{ownerId}_{helperUid}`**
    - `id: string`, `ownerId: string`, `ownerName: string`, `ownerEmail: string`, `ownerShopName: string`
    - `helperUid: string`, `helperEmail: string`, `helperName: string`
    - `wagePermission: "NONE" | "ADD_ONLY" | "ADD_AND_EDIT"`
    - `b2bPermission: "NONE" | "VIEW_ONLY" | "MANAGE"` (match existing permission strings from Firestore docs)
    - `status: "PENDING" | "ACCEPTED" | "DECLINED" | "REMOVED"`
    - `chatId: string`, `chatMessageId: string`
    - `createdAt: number`, `updatedAt: number`

25. **`users/{ownerId}/allowed_helpers/{helperUid}`**
    - `helperUid: string`, `helperEmail: string`, `helperName: string`, `ownerId: string`
    - `wagePermission: string`, `b2bPermission: string`, `linkedAt: number`

26. **`helper_links/{helperUid}`**
    - `helperUid: string`, `helperEmail: string`, `helperName: string`
    - `ownerId: string`, `ownerName: string`, `ownerShopName: string`
    - `wagePermission: string`, `b2bPermission: string`, `updatedAt: number`

### 4.6 Real-Time Chat & Measurement Sharing

27. **`chats/{minUid}_{maxUid}/messages/{messageId}`**
    - `id: string`, `senderId: string`, `senderName: string`, `receiverId: string`
    - `content: string`, `timestamp: number`
    - `type: "text" | "measurements" | "helper_request" | "b2b_request"`
    - `customerNames?: string[]`
    - `sharedCustomers?: Array<{ customer: Customer; measurements: CustomerMeasurement[]; values: MeasurementValue[] }>`
    - `shareStatus?: "pending" | "accepted" | "rejected" | "cancelled" | "removed"`
    - `wagePermission?: string`, `b2bPermission?: string`, `helperInviteId?: string`

---

## 5. Mandatory Backend Business Logic & Safety Rules

Implement ALL of these rules identically to Android:

### 5.1 Active User & Helper Data Scoping
- On sign-in, listen to `helper_links/{user.uid}`:
  - **Normal Owner:** `activeOwnerId = user.uid`, `isSubUser = false`.
  - **Active Helper:** `activeOwnerId = link.ownerId`, `isSubUser = true`, enforce `wagePermission` and `b2bPermission` across UI controls.
- **Data Preservation:** When someone accepts a helper invite, **never delete or move** their personal data in `users/{helperUid}/...`. Simply point UI listeners to `activeOwnerId`. When removed or leaving helper mode, switch `activeOwnerId` back to `user.uid` and their shop data reappears intact.

### 5.2 Strict Helper ↔ B2B Mutual Exclusion
- **Active Helper cannot become a B2B partner** (and cannot send/accept B2B requests) until they are no longer a helper.
  - In Chat: **Disable** the "B2B Partner Request" button for any active helper (and show a short tooltip/label explaining why).
  - In `b2bService`: Reject sending/accepting an invite if the user or target has an active `helper_links` record.
- **Active B2B Partner cannot become a Helper** (and cannot send/accept Helper requests) until removed as a B2B partner.
  - In Chat: **Disable** the "Helper Request" button for any active B2B partner.
  - In `helperService`: Reject sending/accepting an invite if the user or target is linked in `b2b_links`.

### 5.3 Double-Tap / Multi-Click Submit Protection (Whole App!)
1. **Service-layer atomic lock (`src/app/firebase/guards.ts`):**
   ```ts
   const inFlightOps = new Set<string>();

   export async function runGuarded<T>(opKey: string, task: () => Promise<T>): Promise<T | null> {
     if (inFlightOps.has(opKey)) return null;
     inFlightOps.add(opKey);
     try {
       return await task();
     } finally {
       inFlightOps.delete(opKey);
     }
   }
   ```
   Wrap **every** write/create/update/delete/accept/decline/cancel/send call in `runGuarded(...)`.
2. **UI-layer submit state:** Every modal/form button (`Save`, `Add`, `Update`, `Delete`, `Send`, `Accept`, `Decline`, `Cancel`, `Pay`) must track `isSubmitting`, immediately set `disabled={isSubmitting}`, and show `"Saving..."` (or spinner) while awaiting Firestore.

### 5.4 B2B Inventory Stock Deduction & Profit/Loss Rule
- When adding a line item to a B2B **ORDER**, allow two sources:
  1. **B2B Catalog item** (`b2b_items`, no stock adjustment, no `inventoryItemId`/`costPrice`).
  2. **Inventory Stock item** (`inventory_items`, stores `inventoryItemId` and `costPrice = item.purchasePrice`).
- On **Save / Edit / Delete** of a B2B `ORDER`:
  - Compute the quantity delta per `inventoryItemId`.
  - Update `users/{sellerId}/inventory_items/{inventoryItemId}.stockQuantity` by subtracting delta (clamped `>= 0`).
  - Use a Firestore `writeBatch` or `runTransaction` so entry + stock update stay consistent.
- On **Inventory Page ONLY**:
  - Aggregate all `b2b_entries` where `sellerId == activeOwnerId` and `entryType == "ORDER"` containing items with `inventoryItemId`.
  - Calculate and display B2B Stock **Revenue**, **Cost**, and **Profit / Loss** (`total - costPrice * quantity`) inside the Inventory page summary ONLY.
  - **Do NOT** show cost price, profit, or loss anywhere in B2B cards, dialogs, receipts, or statements.

### 5.5 Number Formatting (NO Currency Signs + K/M/B Compacting)
- **Zero currency symbols anywhere** (no `$`, `Rs`, `PKR`, `USD`, `€`, `£` — anywhere in UI, statements, or receipts).
- Implement `formatCompactAmount(value: number): string`:
  ```ts
  export function formatCompactAmount(value: number): string {
    const abs = Math.abs(value);
    const sign = value < 0 ? '-' : '';
    const trim = (n: number) => n.toFixed(2).replace(/\.?0+$/, '');
    if (abs >= 1_000_000_000) return `${sign}${trim(abs / 1_000_000_000)}B`;
    if (abs >= 1_000_000) return `${sign}${trim(abs / 1_000_000)}M`;
    if (abs >= 1_000) return `${sign}${trim(abs / 1_000)}K`;
    return `${sign}${trim(abs)}`;
  }
  ```
- Use **raw numeric values** inside editable `<input>` fields; use `formatCompactAmount()` for all display totals, summaries, history rows, badges, and tables.

### 5.6 Partner Profile Fallback (`fetchPartnerProfile`)
When displaying partner/seller/buyer details (especially on Statements & Receipts):
1. Read `users/{uid}/public_meta/branding` first (`shopName`, `shopPhone`, `shopAddress`, `ownerName`).
2. Read `global_owners_directory/{uid}` as fallback (`shopName`, `ownerName`, `personalName`, `phone`, `personalPhone`, `address`, `personalAddress`, `email`).
3. Ignore legacy placeholders: `"TailorShopManager"`, `"+1 (555) 019-9922"`, `"City Tailoring Blvd, Suite 100"`.
4. If shop owner name is blank, display `personalName` as the proprietor name.

### 5.7 Replacing Android `READ_CONTACTS` on Web
Browsers cannot scan the device address book. On the Web App `Chats` page:
- Provide a live **Directory Search** querying `global_owners_directory` by phone, email, shop name, or owner name.
- Always list already-connected **B2B Partners**, **Helpers**, and existing **Chat Threads** immediately without needing to search.

---

## 6. Design System & UI Requirements (Modern Bespoke Atelier)

### 6.1 Typography (Google Fonts)
- **Display / Headings:** `Playfair Display` (weights 600, 700)
- **Body / UI / Numbers:** `Plus Jakarta Sans` (weights 400, 500, 600, 700)

### 6.2 Color Palette (Light & Dark CSS Variables)
```css
:root {
  --primary: #9E6B0D;
  --primary-container: #FFF0CE;
  --on-primary-container: #2D1D00;
  --secondary: #2F4858;
  --secondary-container: #E5ECF0;
  --tertiary: #1D6F51;       /* Paid / Emerald */
  --b2b-teal: #00695C;       /* B2B accents */
  --pending-amber: #C77700;  /* Pending / Partial */
  --error: #C6362C;          /* Debt / Delete / Crimson */
  --bg: #FBF8F3;
  --surface: #FFFFFF;
  --surface-variant: #F1ECE3;
  --on-surface: #181512;
  --on-surface-variant: #5A534A;
  --outline: #D0C7B9;
  --outline-variant: #E7E0D4;

  /* Radiant gradients */
  --grad-gold: linear-gradient(135deg, #C88B14, #945E06);
  --grad-emerald: linear-gradient(135deg, #1F8A61, #135E42);
  --grad-slate: linear-gradient(135deg, #36556B, #1F3647);
  --grad-amber: linear-gradient(135deg, #EA7C1F, #C45508);
  --grad-crimson: linear-gradient(135deg, #D44338, #A3261D);
}

[data-theme="dark"] {
  --primary: #F0C252;
  --primary-container: #4A3400;
  --on-primary-container: #FFF0CE;
  --secondary: #A7C4D4;
  --tertiary: #6DD4AA;
  --bg: #13110E;
  --surface: #1D1A15;
  --surface-variant: #2A2620;
  --on-surface: #F0ECE4;
  --on-surface-variant: #B8B0A2;
  --outline: #4E473D;
  --outline-variant: #353029;
}
```

### 6.3 Compact Density Rules (User Preference — STRICT)
- **NO oversized buttons or tall inputs:** Inputs `34px–38px` high; primary/secondary buttons `32px–36px` high with compact horizontal padding; icon actions clean and crisp.
- **Chat Filter Pills:** Ultra-compact `24px` height (half of standard chip height), tight text padding.
- **Slim Summary Cards:** `Supplied`, `Paid`, and `Balance` summary strip uses minimal vertical height/padding in a 3-column horizontal row.
- **Narrow, Tight History Cards:** Minimal vertical gaps between rows and compact padding inside B2B/ledger history cards, with a small inline **`Receipt`** button on each entry.
- **Control Center Spacing:** Minimal vertical gap between the Control Center heading and the `Connected` username card/row.
- **Responsive Shell:**
  - Desktop/Tablet (`>= 900px`): Fixed compact **Sidebar Navigation Rail** + max-width content area (`List-Detail` split view on Chats, Customers, and B2B).
  - Mobile (`< 900px`): Compact **Bottom Navigation Bar**.

### 6.4 Required Pages & Core Features
1. **Customers Page:** Add/edit/soft-delete customer, search by name/phone/address, measurement sheets (from template snapshot), order history, partial payments, ledger summary (compact K/M/B, no `$`).
2. **Inventory Page:** Add/edit/soft-delete fabric/suit items (`Meters` or `Suits`), stock alerts, unit profit, total potential profit, AND the **B2B Stock Profit & Loss** summary section (ONLY shown here).
3. **Templates Page:** Create/edit/soft-delete sizing templates and dynamic fields (`TEXT`, `NUMBER`, `RADIO`, `CHECKBOX`, `isDemand`, conditional `subInput`, `hasNoteInput`).
4. **Staff Page:** Employees, JSON piece-rate items, work records, payment/advance records, open/close cycle, wage permission badges.
5. **B2B Page:**
   - Tabs: **Partners** (seller view — unlimited buyers), **Purchases** (buyer view — unlimited sellers grouped by `sellerId`), **Catalog** (`b2b_items`).
   - Add Order (mix B2B catalog items + Inventory stock items), Add Payment, Edit, Delete (with stock restoration).
   - Period Filters: **`All`**, **`Weekly` (last 7 days)**, **`Monthly` (this calendar month)**, **`Date Range`** (start/end date picker).
   - **Full Statement Receipt Button:** Generates a printable/downloadable/shareable statement showing **Seller AND Buyer Shop Name, Proprietor/Owner Name, Phone, Address**, selected period, itemized entries, `Supplied / Paid / Balance` totals, **NO currency signs**, **NO profit/loss**.
   - **Single Entry `Receipt` Button** on each history card: Generates a small, focused receipt for **only that single order/payment** (same header details, no currency signs, printable via `@media print`, copyable text, and Web Share API `navigator.share` fallback).
6. **Chats Page:**
   - Compact `24px` filter pills (`All`, `Chats`, `Partners`, `Helpers`, etc.).
   - Directory search by phone/email/name to find new partners.
   - Real-time chat supporting `text`, `measurements`, `helper_request`, `b2b_request`.
   - **Select Customer Measurements Modal:** **Search bar** filtering customers by name, phone, or address + checkboxes + `"Send (N) Sizing Cards"` button with `isSubmitting` guard.
   - Mutual-exclusion button states (disabled B2B request for active helpers; disabled Helper request for active B2B partners).
   - Block / Unblock and Report user/message actions.
7. **Profile Page:**
   - Personal Profile (primary: name, phone, address) + optional Shop Info (shop name, phone, address) syncing to `users/{uid}`, `users/{uid}/public_meta/branding`, and `global_owners_directory/{uid}`.
   - Helper management (send/manage/remove helpers, leave helper mode).
   - Notifications inbox (mark read).
   - Dark / Light theme toggle.
   - Sign out.

---

## 7. Security Rules Reminder (Verify in Firebase Console)
Do **not** weaken existing rules. Confirm these invariants remain enforced:
- Reject all unauthenticated reads/writes (`request.auth != null`).
- Never use anonymous auth.
- `users/{uid}/...` writable by `uid` (or authorized helper per `helper_links` + `allowed_helpers` permissions).
- `b2b_links/{id}` and `b2b_entries/{id}` readable/writable only by `participants` (`sellerId` / `buyerId` / authorized helper of owner).
- `chats/{chatId}/messages/{msgId}` readable/writable only by the two UIDs encoded in `chatId`.
- `user_reports/{id}` create-only by authenticated reporters (`reporterId == request.auth.uid`).

---

## 8. Copy-Paste Master Prompt (For Your Website / Other AI Studio Project)

Paste the prompt below together with this blueprint file into your existing website project's AI Studio chat:

> Add the **TailorShopManager** Web App / PWA to this existing website project under the `/app` route so my public landing and support pages stay completely untouched. Connect it via the Firebase Web SDK to my existing Firebase project **`tailorflow-17625`** (use `VITE_FIREBASE_*` environment variables declared in `.env.example` — never hardcode secrets) using **Google Sign-In only** (no anonymous auth).
>
> Follow every single specification in `webapp_blueprint.md` **verbatim** so it stays 100% live-synced with my Android app (`com.tailorshopmanager.tsm`):
> 1. Use the exact 31 Firestore collection paths, document ID patterns (`${minUid}_${maxUid}`, `${requesterId}_${targetId}`, `${ownerId}_${helperUid}`), field names, enum strings, soft-deletes (`isDeleted: true`), and hard-deletes (`b2b_entries`, `b2b_items` only).
> 2. Enforce activeOwnerId helper scoping without deleting a helper's own data, strict Helper ↔ B2B mutual exclusion (disable the opposite request button in chat and reject in service layer), atomic in-flight submit guards (`Set<string>`) + `isSubmitting` disabled `"Saving..."` buttons on **every** form/dialog/action across the entire app.
> 3. Show **zero currency symbols** (`$`, etc.) anywhere, format all display numbers >= 1000 in compact `K / M / B` format (keep raw numbers inside inputs), and calculate/show B2B Inventory Stock Profit & Loss **ONLY** on the Inventory page (never in B2B cards, dialogs, receipts, or statements).
> 4. Support unlimited buyers (Partners) and unlimited sellers (Purchases), B2B period filters (`All`, `Weekly`, `Monthly`, `Date Range`), shareable/printable **Full Statement** (showing Seller & Buyer shop name, proprietor/owner name, phone, address) and single-entry **`Receipt`** button on every history card.
> 5. Add a live search bar (name, phone, address) in **Select Customer Measurements**, replace Android contact scanning with `global_owners_directory` search, apply the exact **Modern Bespoke Atelier** light/dark palette (`Playfair Display` + `Plus Jakarta Sans`), ultra-compact buttons/inputs, `24px` chat filter pills, slim `Supplied / Paid / Balance` cards, narrow history cards, minimal spacing under Control Center, and responsive desktop sidebar / mobile bottom navigation.
> 6. Configure PWA manifest/service worker scoped to `/app` so users can install it on PC, tablets, and Android. Do not modify any existing website marketing/support routes.

---

## 9. Cross-Platform Verification Checklist (Before Launching)
- [ ] Sign in with the **same Google account** used on Android → existing customers, templates, inventory, staff, chats, and B2B partners load immediately.
- [ ] Create/edit/soft-delete a customer on Web → updates live on Android (and vice versa).
- [ ] Add a B2B Order using an **Inventory Stock item** → stock deducts accurately; Profit/Loss updates **only** on Inventory page; zero P&L appears in B2B UI or receipts.
- [ ] Edit/delete that B2B Order → stock restores accurately.
- [ ] Rapidly double-click/triple-click Save on B2B Order, Payment, Customer, Inventory, Template, Staff, and Chat send → only **1** document is created.
- [ ] Open Chat with an active Helper → B2B Request button is disabled. Open Chat with an active B2B Partner → Helper Request button is disabled.
- [ ] Test **Weekly / Monthly / Date Range** statement receipt AND single-entry **`Receipt`** button → shows buyer & seller shop name, address, phone, proprietor/owner name, zero `$` signs, K/M/B totals.
- [ ] Search customers by name, phone, and address inside **Select Customer Measurements** modal.
- [ ] Verify existing public website routes (`/`, `/support`, `/privacy`, etc.) still render normally and `/app` is installable as a PWA.
