import { auth } from '@clerk/nextjs/server';
import Layout from '@/components/layout/Layout';
import SideBar from '@/components/seller/SideBar';

// T-168: only the app's chrome, the same as src/app/antojos/layout.jsx. Who may
// see /admin is decided in src/middleware.js, before this renders.
export default async function AdminLayout({ children }) {
  const { userId } = await auth();
  return (
    <div className='drawer z-40'>
      <input id='my-dibujador' type='checkbox' className='drawer-toggle hidden' />
      <div className='drawer-content'>
        <Layout>{children}</Layout>
      </div>
      <SideBar userId={userId} />
    </div>
  );
}
