import { useSession } from '@clerk/nextjs';
import { useSeller } from '@/context/SellerContext';

/**
 * The first name to greet the visitor with, or undefined when there is none.
 *
 * T-163: Clerk's client only knows the name once its script has loaded. Until
 * then, use the name the server already resolved, so a signed-in visitor does
 * not see the greeting change under them.
 */
export const useGreetingName = () => {
  const { isLoaded, session } = useSession();
  const { dbUser } = useSeller();

  if (isLoaded) return session?.publicUserData?.firstName || undefined;
  if (!dbUser) return undefined;

  // createUser() saves the part of the email before the @ when Clerk has no
  // first name. That is not a name to greet anybody with.
  const isEmailFallback = dbUser.name === dbUser.email?.split('@')[0];
  return isEmailFallback ? undefined : dbUser.name;
};
