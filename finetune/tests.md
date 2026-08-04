# Tokio Application - Manual Testing Test Cases

This document provides a comprehensive test suite for manual Quality Assurance (QA) and end-to-end user verification of the **Tokio** application (React Native / Expo Web & Mobile).

---

## Document Overview
- **Application Name**: Tokio (AI Fashion Stylist & Discovery App)
- **Target Platforms**: iOS, Android, Web (Desktop & Mobile Browser)
- **Test Categories**: Functional, UI/UX, Edge Cases, Error Handling, Navigation, Performance & Cross-Platform Compatibility

---

## Table of Contents
1. [Module 1: Authentication & Onboarding](#module-1-authentication--onboarding)
2. [Module 2: Home Feed & Product Exploration](#module-2-home-feed--product-exploration)
3. [Module 3: Search & Advanced Filtering](#module-3-search--advanced-filtering)
4. [Module 4: Product Details & Social Interactions](#module-4-product-details--social-interactions)
5. [Module 5: Visual Try-On Studio](#module-5-visual-try-on-studio)
6. [Module 6: Price Tracker & Price History](#module-6-price-tracker--price-history)
7. [Module 7: Spotlight AI Stylist Chat](#module-7-spotlight-ai-stylist-chat)
8. [Module 8: Wardrobe Management](#module-8-wardrobe-management)
9. [Module 9: Profile, Settings & Account Security](#module-9-profile-settings--account-security)
10. [Module 10: Wallet, Credits & Paywall](#module-10-wallet-credits--paywall)
11. [Module 11: Cross-Platform & Resilience / Edge Cases](#module-11-cross-platform--resilience--edge-cases)

---

## Module 1: Authentication & Onboarding

### TC-AUTH-001: Standard User Login (Success)
- **Target File**: [`login.tsx`](file:///home/arch/Projects/tokio/app/src/app/login.tsx)
- **Preconditions**: User has an existing registered account.
- **Steps**:
  1. Open app and navigate to `/login`.
  2. Enter valid registered email in Email input (`testID="email-input"`).
  3. Enter valid password in Password input (`testID="password-input"`).
  4. Tap "Log In" button (`testID="login-button"`).
- **Expected Results**:
  - Button enters pending/loading state.
  - JWT token pair is stored in secure storage.
  - User is authenticated and navigated to `/(tabs)/home`.

### TC-AUTH-002: Login Form Validation & Error Handling
- **Target File**: [`login.tsx`](file:///home/arch/Projects/tokio/app/src/app/login.tsx)
- **Steps**:
  1. Leave email empty or type an invalid email format (e.g. `invalid-email`).
  2. Enter password under 8 characters.
  3. Tap "Log In".
  4. Enter valid email format but incorrect password and tap "Log In".
- **Expected Results**:
  - Validation errors appear under inputs ("Invalid email address", "Password must be at least 8 characters").
  - Server error message (e.g., invalid credentials) displays cleanly in red text above button.

### TC-AUTH-003: Password Visibility Toggle
- **Target File**: [`login.tsx`](file:///home/arch/Projects/tokio/app/src/app/login.tsx) / [`register.tsx`](file:///home/arch/Projects/tokio/app/src/app/register.tsx)
- **Steps**:
  1. Type password in Password input.
  2. Tap "Show" pressable inside input.
  3. Tap "Hide" pressable.
- **Expected Results**:
  - Password text unmasks when "Show" is pressed.
  - Password text masks when "Hide" is pressed.

### TC-AUTH-004: Google OAuth Sign-In & New User Redirect
- **Target File**: [`login.tsx`](file:///home/arch/Projects/tokio/app/src/app/login.tsx) / [`GoogleButton.tsx`](file:///home/arch/Projects/tokio/app/src/components/auth/GoogleButton.tsx)
- **Steps**:
  1. Tap "Continue with Google" button.
  2. Complete Google authentication prompt.
- **Expected Results**:
  - If existing user: token is exchanged and user lands on Home tab (`/(tabs)/home`).
  - If new user (HTTP 422 `registration_required`): app redirects to Register screen step 2 (`/register?googleToken=...`) with account info pre-filled.

### TC-AUTH-005: Multi-Step Registration Wizard
- **Target File**: [`register.tsx`](file:///home/arch/Projects/tokio/app/src/app/register.tsx)
- **Steps**:
  1. Tap "Sign Up" from Login screen.
  2. **Step 1 (Account)**: Enter Name, Email, Password. Tap "Next".
  3. **Step 2 (Profile)**: Enter Age (test invalid age < 13 or > 120), Select Gender (male/female/other card), Select Region (`testID="region-select"`). Tap "Next".
  4. **Step 3 (Photos)**: Tap camera icon to pick photo from gallery or tap "Skip".
- **Expected Results**:
  - Progress bar advances smoothly through 3 segments.
  - Input validations enforce min 2-char name, valid email, >=8 char password, and age between 13 and 120.
  - Tapping "Skip" opens skip confirmation dialog ("Skip your photo?").
  - Upon successful registration, tokens are saved and user lands on `/(tabs)/home`.

### TC-AUTH-006: Forgot & Reset Password Flow
- **Target File**: [`forgot.tsx`](file:///home/arch/Projects/tokio/app/src/app/forgot.tsx), [`reset.tsx`](file:///home/arch/Projects/tokio/app/src/app/reset.tsx)
- **Steps**:
  1. On Login page, tap "Forgot password?".
  2. Enter valid email and tap "Send Reset Code".
  3. Verify success toast and auto-navigation to `/reset?email=...`.
  4. Enter 6-digit OTP code and new password (min 8 chars).
  5. Tap "Reset Password".
- **Expected Results**:
  - "Reset code sent" toast displays upon sending email.
  - OTP field enforces 6-digit length validation.
  - Success toast "Password updated" displays and navigates to Login page.

### TC-AUTH-007: Email Verification Screen
- **Target File**: [`verify/index.tsx`](file:///home/arch/Projects/tokio/app/src/app/verify/index.tsx)
- **Steps**:
  1. Access `/verify` when unverified.
  2. Verify verification email sent indicator and 60-second cooldown timer.
  3. Tap "Resend email" before cooldown ends (should be disabled).
  4. Tap "I've already verified" button when not verified.
- **Expected Results**:
  - Resend button shows countdown (`Resend in 59sec`) and remains disabled during cooldown.
  - Tapping "I've already verified" when email is unverified triggers a playful warning toast (e.g. "No you haven't! 🤥" or "Stop capping 🧢").
  - If token present in URL query (`/verify?token=XYZ`), confirms verification and redirects to `/(tabs)/home`.

---

## Module 2: Home Feed & Product Exploration

### TC-FEED-001: Feed Loading & Tab Switching
- **Target File**: [`(app)/(tabs)/home.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/home.tsx)
- **Steps**:
  1. Open app to Home tab.
  2. Switch between feed filter tabs: "For You", "Sale", "Men/Women", "Tops", "Footwear", "Activewear".
- **Expected Results**:
  - Active tab is highlighted with background pill (`muted` / `border`).
  - Feed queries update URL params (`gender`, `category`, `sale`) and fetch corresponding products.
  - Skeleton grid (`home-skeleton`) displays while loading.

### TC-FEED-002: Infinite Scroll & Masonry Layout
- **Target File**: [`(app)/(tabs)/home.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/home.tsx)
- **Steps**:
  1. Scroll down to the bottom of the feed.
  2. Observe pagination loading indicator.
- **Expected Results**:
  - `onEndReached` triggers `fetchNextPage()`.
  - Next page products append seamlessly to the Masonry FlashList grid.
  - Column count adapts automatically based on screen width (`useLayout()` responsive cols).

### TC-FEED-003: Double-Tap Gesture Product Like
- **Target File**: [`(app)/(tabs)/home.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/home.tsx)
- **Steps**:
  1. Double-tap rapidly on any product card in the feed.
- **Expected Results**:
  - Double-tap gesture handler fires `/event` action `like`.
  - Toast confirms product liked, or handles error gracefully.

### TC-FEED-004: Pull-to-Refresh & Empty Feed State
- **Target File**: [`(app)/(tabs)/home.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/home.tsx)
- **Steps**:
  1. Pull down from top of feed to trigger refresh.
  2. Apply a filter combination with 0 matching products.
- **Expected Results**:
  - Refresh spinner appears and refetches feed data.
  - When empty, `VoidSvg` graphic displays with "No results" and a "Clear filters" button.
  - Tapping "Clear filters" resets gender/category/sale filters back to user defaults.

---

## Module 3: Search & Advanced Filtering

### TC-SRCH-001: Keyword Search Execution & Clear Draft
- **Target File**: [`(app)/(tabs)/search.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/search.tsx)
- **Steps**:
  1. Tap Search tab.
  2. Type query in search bar (`testID="search-input"`), e.g., "denim jacket".
  3. Submit search via keyboard.
  4. Tap the clear cancel icon ("X").
- **Expected Results**:
  - Search query executes `/search?q=denim+jacket`.
  - Clear cancel icon ("X") appears when typing draft.
  - Tapping "X" clears input text, resets query params, and refocuses input.

### TC-SRCH-002: Bottom Sheet Filter Modal & Multi-Filter Application
- **Target File**: [`(app)/(tabs)/search.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/search.tsx)
- **Steps**:
  1. Tap filter button (`testID="filter-btn"`).
  2. Master view displays options: Sale toggle, Sort By, Gender, Category, Price Range, Brand, Color, Fabric, Currency.
  3. Select Sort: "Price: Low to High".
  4. Select Gender: "Female".
  5. Select Category: "Outerwear".
  6. Enter Price Range: Min = 20, Max = 150.
  7. Tap "Show Results" (`testID="sheet-apply-filters"`).
- **Expected Results**:
  - Active filter dot indicator appears on filter button when active filters exist.
  - Filter bottom sheet dismisses and feed updates with applied filter parameters.

### TC-SRCH-003: Facet Filtering & Clear All Filters
- **Target File**: [`(app)/(tabs)/search.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/search.tsx)
- **Steps**:
  1. Open filter modal.
  2. Select dynamic Brand/Color/Fabric facets fetched from search response.
  3. Tap "Clear all" (`testID="sheet-clear-filters"`).
- **Expected Results**:
  - Facets match returned facets from API.
  - "Clear all" resets all draft filter state and query parameters back to default.

---

## Module 4: Product Details & Social Interactions

### TC-PROD-001: Product Detail Page Rendering & Carousel
- **Target File**: [`(app)/product/[id]/index.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/index.tsx)
- **Steps**:
  1. Tap any product card from Home or Search.
  2. Swipe through product images in the `ProductCarousel`.
  3. View product title, price, brand, store info banner, and description.
- **Expected Results**:
  - Product detail query fetches product metadata and record view event.
  - Image carousel supports swipe gestures and pagination dots.
  - HTML description renders cleanly via `RenderHtml`.

### TC-PROD-002: Like, Dislike & Social Actions with Optimistic UI
- **Target File**: [`(app)/product/[id]/index.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/index.tsx)
- **Steps**:
  1. Tap Heart button to Like product.
  2. Tap Thumb-down button to Dislike product.
  3. Tap Heart again to Unlike.
- **Expected Results**:
  - Buttons immediately reflect active state optimistically (`user_action` state).
  - API event call `/event` is dispatched in background. Reverts state if API fails.

### TC-PROD-003: Product Comments Bottom Sheet Modal
- **Target File**: [`(app)/product/[id]/index.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/index.tsx)
- **Steps**:
  1. Tap Comment icon button.
  2. Type a comment in the input field.
  3. Press Enter key or tap Send arrow button.
  4. Delete user's own comment by tapping delete icon.
- **Expected Results**:
  - Comments bottom sheet opens.
  - Comment is added optimistically to top of list with negative temporary ID.
  - Replaced by server comment object upon response; badge counter increments.
  - Deleting comment removes it optimistically and updates comment total count.

### TC-PROD-004: External Store Navigation & Native Share
- **Target File**: [`(app)/product/[id]/index.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/index.tsx)
- **Steps**:
  1. Tap "Shop Now" button.
  2. Tap Share icon button.
- **Expected Results**:
  - "Shop Now" opens external product URL in-app browser (`WebBrowser.openBrowserAsync`).
  - Share button opens native system share sheet (or copies to clipboard on web).

---

## Module 5: Visual Try-On Studio

### TC-TRY-001: Photo Selection & Image Upload
- **Target File**: [`(app)/product/[id]/try-on.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/try-on.tsx)
- **Steps**:
  1. From Product Details screen, tap "Try On".
  2. On Visual Try-On screen, tap "Choose your photo" (`testID="choose-photo-btn"`).
  3. Select a photo from device media library.
  4. Attempt uploading an image over 10MB.
- **Expected Results**:
  - Selected photo displays in the try-on canvas preview with product thumbnail reference card at bottom left.
  - Images > 10MB trigger error toast: "Image too large (max 10MB)".

### TC-TRY-002: AI Virtual Try-On Generation & Loading Overlay
- **Target File**: [`(app)/product/[id]/try-on.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/try-on.tsx)
- **Steps**:
  1. With user photo selected, tap "GENERATE LOOK".
  2. Observe loading screen overlay.
- **Expected Results**:
  - `GeneratingOverlay` activates with pulsing halo animation (`Reanimated`) and "Creating your look" text.
  - `/api/tryon` request sends multipart form data with user photo & product ID.
  - Haptic feedback fires upon successful generation.
  - Canvas updates with generated try-on image result.

### TC-TRY-003: Download & Share Try-On Result
- **Target File**: [`(app)/product/[id]/try-on.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/try-on.tsx)
- **Steps**:
  1. Tap Download icon button on canvas.
  2. Tap Share icon button on canvas.
- **Expected Results**:
  - Download saves generated image to native photo gallery (`MediaLibrary.saveToLibraryAsync`) with success toast.
  - Share opens native system share sheet (`Sharing.shareAsync`).

### TC-TRY-004: Insufficient Credits Paywall Modal Trigger
- **Target File**: [`(app)/product/[id]/try-on.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/try-on.tsx), [`paywall.tsx`](file:///home/arch/Projects/tokio/app/src/ctx/paywall.tsx)
- **Steps**:
  1. Attempt generating try-on with 0 credit balance (HTTP 402 returned by API).
- **Expected Results**:
  - API 402 response is caught; error message is suppressed.
  - `PaywallProvider` bottom sheet modal automatically pops up, prompting user to purchase credit packs.

---

## Module 6: Price Tracker & Price History

### TC-PRICE-001: SVG Price History Chart & Statistics Grid
- **Target File**: [`(app)/product/[id]/history.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/history.tsx)
- **Steps**:
  1. From Product Details screen, tap Price History or Price drop badge.
  2. View price history chart (`react-native-svg`), statistics grid, and Tokio AI Insights card.
- **Expected Results**:
  - Smooth curved line & area gradient chart renders with grid lines and data points.
  - Stat items calculate Lowest, Highest, Average, and Price Swing % accurately.
  - If current price is near all-time low, "ALL-TIME LOW" badge displays.

### TC-PRICE-002: Create, Edit & Delete Price Alert
- **Target File**: [`(app)/product/[id]/history.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/product/%5Bid%5D/history.tsx), [`alerts.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/alerts.tsx)
- **Steps**:
  1. Tap "Track This Price" card or edit icon.
  2. Enter target price in dialog input. Tap "Start Tracking".
  3. Edit existing tracker price.
  4. Delete price tracker.
- **Expected Results**:
  - Alert created via `POST /product/{id}/alert`. Card updates to "Price Tracker Active".
  - Edit updates target price; Delete removes tracker with optimistic UI update.

### TC-PRICE-003: Alerts Screen & Track New Product from Likes
- **Target File**: [`(app)/(tabs)/alerts.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/alerts.tsx)
- **Steps**:
  1. Tap Alerts tab (`/alerts`).
  2. Tap "+" button or "Track New Product" (`testID="track-new-btn"`).
  3. Select a product from "From your likes" list or search bar (`testID="alert-search-input"`).
  4. Set target price and tap "Start Tracking" (`testID="start-tracking-btn"`).
- **Expected Results**:
  - Active trackers list with "PRICE DROP" / "Tracking" badges.
  - Product selection from liked items pre-fills target price to 90% of current price.

---

## Module 7: Spotlight AI Stylist Chat

### TC-CHAT-001: Real-Time SSE Streaming Chat
- **Target File**: [`(app)/(tabs)/spotlight.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/spotlight.tsx)
- **Steps**:
  1. Navigate to Spotlight tab (`/spotlight`).
  2. Tap a suggestion prompt pill or type custom prompt (e.g. "Find me casual summer outfits").
  3. Tap Send.
- **Expected Results**:
  - User message bubble appears immediately.
  - Streaming typing dots indicator (`TypingDots`) displays.
  - Server-Sent Events stream (`EventSource`) streams response tokens real-time into assistant message bubble.
  - Markdown styling (bold, headings, lists, code blocks) renders dynamically.

### TC-CHAT-002: Image & Product Attachment in Chat
- **Target File**: [`(app)/(tabs)/spotlight.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/spotlight.tsx)
- **Steps**:
  1. Tap camera/attachment icon in input bar to attach image.
  2. Or navigate from Product Details via "Ask AI" button.
  3. Send message with attached image or shared product preview.
- **Expected Results**:
  - Image thumbnail or shared product preview card attaches above input bar.
  - Message bubble displays attached image/product preview correctly.

### TC-CHAT-003: Chat History & Thread Management
- **Target File**: [`(app)/spotlight/history.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/spotlight/history.tsx)
- **Steps**:
  1. Tap Chat History icon in Spotlight header.
  2. View list of past conversations (`/api/chat/threads`).
  3. Tap a thread to open it.
  4. Tap "X" delete button on a thread item.
- **Expected Results**:
  - Threads display with title and formatted date/time.
  - Tapping thread loads historic messages.
  - Tapping delete button deletes thread optimistically without triggering navigation.

---

## Module 8: Wardrobe Management

### TC-WARD-001: Add New Wardrobe Item
- **Target File**: [`(app)/spotlight/wardrobe.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/spotlight/wardrobe.tsx)
- **Steps**:
  1. Navigate to Wardrobe page.
  2. Tap "+" button (`testID="add-wardrobe-btn"`).
  3. Upload image, enter Title (e.g., "Vintage Denim Jacket"), select Category tag (e.g. "Outerwear").
  4. Tap "Add to Wardrobe".
- **Expected Results**:
  - Image is uploaded to `/auth/upload`, then wardrobe item created via `/wardrobe`.
  - Item appears in Wardrobe FlashList grid.

### TC-WARD-002: Delete Wardrobe Item
- **Target File**: [`(app)/spotlight/wardrobe.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/spotlight/wardrobe.tsx)
- **Steps**:
  1. Tap trash icon overlay on any wardrobe item card (`testID="delete-wardrobe-item-ID"`).
- **Expected Results**:
  - Item is deleted optimistically from UI grid and API request `/wardrobe/{id}` sent.

---

## Module 9: Profile, Settings & Account Security

### TC-PROF-001: Edit Personal Profile Details & Avatar
- **Target File**: [`(app)/profile/personal.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/profile/personal.tsx)
- **Steps**:
  1. Tap Profile tab -> tap "Edit Profile".
  2. Change Display Name, Age, Gender, Region/Currency.
  3. Change profile Avatar and Reference Style Photo.
  4. Tap "UPDATE PROFILE".
- **Expected Results**:
  - Validation checks enforce valid age/gender/name.
  - Updated user data saved to `/auth/me` and cached query updated.
  - Email field is read-only with a lock icon.

### TC-PROF-002: Dark Mode & Notification Toggles
- **Target File**: [`(app)/(tabs)/profile.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/profile.tsx)
- **Steps**:
  1. Toggle "Dark Mode" switch.
  2. Toggle "Notifications" switch (`testID="menu-notifications"`).
- **Expected Results**:
  - Dark Mode switches restyle theme context instantly (`lightTheme` <-> `darkTheme`). On Android, updates system navigation bar background color.
  - Notifications switch sends `PUT /auth/me` with `{ notify: boolean }` and handles optimistic update.

### TC-PROF-003: Account Deletion Double Confirmation Flow
- **Target File**: [`(app)/(tabs)/profile.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/%28tabs%29/profile.tsx)
- **Steps**:
  1. Tap "Delete My Account" (`testID="menu-delete-account"`).
  2. Type incorrect confirmation text into input (e.g. "delete").
  3. Observe "Delete account" button state (`testID="delete-account-confirm-btn"`).
  4. Type exact string: "delete my account".
  5. Tap "Delete account".
- **Expected Results**:
  - Confirmation dialog opens with explicit data loss warning.
  - "Delete account" button remains disabled until exact case-insensitive string `"delete my account"` is entered.
  - Upon confirmation, dispatches `DELETE /auth/me` and triggers logout emitter.

---

## Module 10: Wallet, Credits & Paywall

### TC-WALL-001: Credit Balance Display & Transaction History
- **Target File**: [`(app)/wallet.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/wallet.tsx)
- **Steps**:
  1. Open Wallet page from Profile (`/wallet`).
  2. Observe Available Credits, Spent Credits, and Energy Used stats.
  3. Tap "View Transaction History".
- **Expected Results**:
  - Balance card displays accurate credit total.
  - Transaction history bottom sheet lists past credit purchases (`+`) and AI compute spends (`-`) with infinite scroll pagination.

### TC-WALL-002: In-App Purchase Credit Packs & Web Warning
- **Target File**: [`(app)/wallet.tsx`](file:///home/arch/Projects/tokio/app/src/app/%28app%29/wallet.tsx), [`paywall.tsx`](file:///home/arch/Projects/tokio/app/src/ctx/paywall.tsx)
- **Steps**:
  1. View Credit Packs list ("Starter Pack", "Pro Pack", etc.).
  2. Tap Buy on mobile device (iOS/Android).
  3. Access Wallet / Paywall on Web browser.
- **Expected Results**:
  - On mobile: In-App Purchase flow initializes SKU purchase request (`useIAP`) and verifies transaction with backend.
  - On Web: Informational banner displays stating "In-App Purchases are Mobile Only. Upgrades are only available on the Tokio mobile app." and buy buttons are disabled.

---

## Module 11: Cross-Platform & Resilience / Edge Cases

### TC-EDGE-001: Network Disconnection & Reconnection
- **Target File**: [`_layout.tsx`](file:///home/arch/Projects/tokio/app/src/app/_layout.tsx)
- **Steps**:
  1. Disable Wi-Fi and Cellular data (or enable Airplane Mode).
  2. Attempt performing API actions (Login, Feed fetch, Search, Chat).
  3. Re-enable network connection.
- **Expected Results**:
  - TanStack Query `onlineManager` detects network state change via `NetInfo`.
  - Toast error notifications state "No internet connection. Check your connection."
  - Reconnecting network automatically triggers query retries and restores app functionality.

### TC-EDGE-002: Session Expiration & 401 Interceptor Logout
- **Target File**: [`http.ts`](file:///home/arch/Projects/tokio/app/src/libs/http.ts), [`auth.tsx`](file:///home/arch/Projects/tokio/app/src/ctx/auth.tsx)
- **Steps**:
  1. Simulate refresh token expiration or invalid session.
  2. Perform an authenticated action.
- **Expected Results**:
  - Axios interceptor attempts token refresh (`/auth/refresh`).
  - If refresh fails, `logoutEmitter` fires, clears secure storage & React Query cache, and redirects user to `/login`.

### TC-EDGE-003: Desktop Web Responsive Layout Boundaries
- **Target File**: [`use-layout.ts`](file:///home/arch/Projects/tokio/app/src/hooks/use-layout.ts), [`DesktopContainer.tsx`](file:///home/arch/Projects/tokio/app/src/components/ui/container.tsx)
- **Steps**:
  1. Resize browser window to desktop width (> 768px).
  2. Observe screen layouts (Home, Product Detail, Search, Spotlight, Profile).
- **Expected Results**:
  - Grid columns adapt (`cols` increases from 2 to 3, 4, or 5).
  - Content containers are centered with `maxWidth` constraints (e.g. 600px, 800px, 1200px) preventing UI stretch.
  - Bottom sheet modals render in detached desktop mode centered horizontally.

---

## Summary Matrix

| Module | Total Test Cases | Automation Status | Recommended QA Priority |
| :--- | :---: | :---: | :---: |
| **Authentication & Onboarding** | 7 | Playwright E2E (`e2e/auth.setup.ts`, `register.spec.ts`) | High |
| **Home Feed & Exploration** | 4 | Playwright E2E (`e2e/browse.spec.ts`) | High |
| **Search & Filtering** | 3 | Manual / E2E | High |
| **Product Details & Social** | 4 | Manual / E2E | Medium |
| **Visual Try-On Studio** | 4 | Manual | High |
| **Price Tracker & History** | 3 | Manual | Medium |
| **Spotlight AI Stylist Chat** | 3 | Manual | High |
| **Wardrobe Management** | 2 | Manual | Low |
| **Profile, Settings & Security** | 3 | Playwright E2E (`e2e/profile.spec.ts`) | Medium |
| **Wallet, Credits & Paywall** | 2 | Manual | High |
| **Cross-Platform & Resilience** | 3 | Manual | High |
| **TOTAL** | **38** | — | — |
