// SellerContext.jsx
"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { localizedHref } from "@/i18n/routing";
import { signInHref } from "@/lib/auth-forms";

const SellerContext = createContext(null);

// user/seller arrive already resolved by the server (getSellerContextData in
// src/utils/lib/auth.ts, called from the root layout) instead of being
// fetched on mount. SellerContext used to hit
// GET /api/users/user-with-seller/[email] from the client: that route had no
// authentication at all and was an account-enumeration oracle (T-12d).
// setSeller/setDbUser are kept because several screens use them for an
// optimistic update after a PUT, without re-fetching the data.
export const SellerProvider = ({ children, initialUser, initialSeller }) => {
  const [seller, setSeller] = useState(initialSeller);
  const [dbUser, setDbUser] = useState(initialUser);

  // T-125: follow the server when the session changes. Clerk calls
  // router.refresh() after signing in or out, so the root layout re-renders
  // with the new user/seller - but useState only reads its argument on mount,
  // and a root layout is not remounted by a client-side navigation. Without
  // this, signing in through the form kept `dbUser === false`: the sidebar
  // offered "Quiero ser vendedor" and every seller screen bounced to the login.
  //
  // Adjusted during render, not in a useEffect: child effects run before the
  // parent's, so useCheckSeller would still see the stale `dbUser` and redirect
  // before an effect here could correct it. Compared by value because every
  // server render hands over new objects; optimistic updates made with
  // setSeller/setDbUser survive until the server's data actually changes.
  const serverKey = JSON.stringify([initialUser, initialSeller]);
  const [syncedKey, setSyncedKey] = useState(serverKey);
  if (serverKey !== syncedKey) {
    setSyncedKey(serverKey);
    setSeller(initialSeller);
    setDbUser(initialUser);
  }

  return (
    <SellerContext.Provider
      value={{ seller, setSeller, loading: false, dbUser, setDbUser }}
    >
      {children}
    </SellerContext.Provider>
  );
};

// Custom hook for consuming the context
export const useSeller = () => {
  const context = useContext(SellerContext);
  if (context === undefined) {
    throw new Error("useSeller must be used within a SellerProvider");
  }
  return context;
};

/**
 * Hook to check the seller's status and redirect based on their condition.
 *
 * @param {string} sellerAllowed - Specifies the required seller status.
 *    Possible values:
 *      - "sellerApproved": The seller must be approved.
 *      - "sellerNotApproved": The seller must not be approved.
 * @param {string} routeIfNot - The route to redirect to if the seller's status does not meet
 *    the condition specified by sellerAllowed.
 *
 * Behavior:
 * - If there is no user (dbUser is missing), it redirects to the login, set to come back to this page.
 * - Once loading is complete and if no seller information is available, it redirects to "/antojos/sellers/register".
 * - If seller information exists:
 *    - When sellerAllowed is "sellerApproved" and the seller is not approved, it redirects to routeIfNot.
 *    - When sellerAllowed is "sellerNotApproved" and the seller is approved, it redirects to routeIfNot.
 *
 * Usage examples:
 *
 * // Page that should only be accessible to approved sellers.
 * useCheckSeller("sellerApproved", "/antojos/sellers/schedules");
 *
 * // Page that should only be accessible to non-approved sellers.
 * useCheckSeller("sellerNotApproved", "/destination/for/non-approved");
 */
export const useCheckSeller = (sellerAllowed,routeIfNot) => {
  const router = useRouter();
  const locale = useLocale();
  const { seller, loading: sellerLoading, dbUser } = useSeller();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
      // T-81: every redirect goes through localizedHref, so a seller bounced
      // from /en/... lands on the English twin when the destination has one.
      // Callers keep passing bare paths; a destination with no [locale] file
      // yet is left bare by localizedHref instead of prefixed into a 404.
      const go = path => router.push(localizedHref(path, locale));
      if (!dbUser) {
        const { pathname, search } = window.location;
        router.push(signInHref(pathname + search, locale));
        return;
      }
      if (!sellerLoading) {
        if(sellerAllowed!=="userNotSeller"){
          // T-134: `seller` is "None" (a truthy string, not an object) when the
          // user has no seller profile at all. Without this check it fell into
          // the branches below, which read `.approved` off the string
          // (undefined) and either let the user through as "not approved" for
          // a business that does not exist, or sent them to `routeIfNot`
          // instead of to registration.
          if (seller && seller !== "None") {
            if("sellerNotApproved" === sellerAllowed) {
              if (seller.approved) go(routeIfNot);
              // Not derived from `seller`: once let through, a screen stays
              // while it leaves (registering changes the seller), and the
              // server's HTML must be the loading state, not the form.
              // eslint-disable-next-line react-hooks/set-state-in-effect
              else setChecked(true);
            }
            if ("sellerApproved" === sellerAllowed) {
              if (!seller.approved) go(routeIfNot);
              else setChecked(true);
            }
          } else {
            go("/antojos/sellers/register");
          }
        }
        else{
          if (seller!="None") {
            if (seller.approved) {
              go("/antojos/sellers/profile/edit");
            }
            else{
              go("/antojos/sellers/approving");
            }
          }
          else setChecked(true);
        }
      }
  }, [dbUser, seller, sellerLoading, router, locale, sellerAllowed, routeIfNot]);
  return {checkedSeller:checked};
};
