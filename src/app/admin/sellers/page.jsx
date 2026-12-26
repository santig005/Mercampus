'use client';
import { signInHref } from '@/lib/auth-forms';
import { logger } from '@/lib/logger';
import React, { useEffect, useRef, useState } from 'react';
import { useSession } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import SellerCard from '@/components/seller/index/SellerCard';
import { TONES } from '@/components/availability/AvailabilityBadge';
import ToggleSwitch from '@/components/availability/ToggleSwitch';
import RejectSellerDialog from '@/components/admin/RejectSellerDialog';
import SellerHistoryDialog from '@/components/admin/SellerHistoryDialog';
import { approveSeller, getSellerHistory } from '@/services/sellerService';
import { useAutoAnimate } from '@formkit/auto-animate/react';

export default function AdminSellersPage() {
  const { session, isLoaded } = useSession();
  const router = useRouter();
  const [sellers, setSellers] = useState([]);
  // Each press of "Actualizar" is a new request, and so is a new session. Until
  // the current one has settled, the list is loading.
  const [refreshes, setRefreshes] = useState(0);
  const [settled, setSettled] = useState({});
  const loading = settled.session !== session || settled.refreshes !== refreshes;
  const error = loading ? null : settled.error;
  // A failed approval or rejection: { sellerId, message }, shown on that
  // seller's card. `error` is only for the list itself.
  const [actionError, setActionError] = useState(null);
  const [pendingId, setPendingId] = useState(null);
  const [parent] = useAutoAnimate();
  // T-155: the seller being rejected (reason dialog open) and the one whose
  // audit history is being shown. null = closed.
  const [rejecting, setRejecting] = useState(null);
  const [rejectSubmitting, setRejectSubmitting] = useState(false);
  const [historyFor, setHistoryFor] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);
  // Which history request is current, so a slow answer for a seller whose
  // dialog was already closed (or swapped) cannot overwrite the open one.
  const historyRequest = useRef(0);

  useEffect(() => {
    if (isLoaded && !session) {
      router.push(signInHref(window.location.pathname + window.location.search));
      return;
    }

    if (!session) return;

    let current = true;
    const fetchSellers = async () => {
      let failure = null;
      try {
        const response = await fetch('/api/sellers/admin');
        const data = await response.json();
        if (!current) return;

        if (!response.ok) {
          throw new Error(data.message || 'Error al cargar vendedores');
        }

        setSellers(data.sellers || []);
      } catch (error) {
        if (!current) return;
        logger.error('Error fetching sellers:', error);
        failure = error.message;
      }
      setSettled({ session, refreshes, error: failure });
    };

    fetchSellers();
    return () => {
      current = false;
    };
  }, [session, isLoaded, router, refreshes]);

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getApprovalStatus = (seller) => {
    if (seller.approved) {
      return { text: 'Aprobado', color: TONES.available };
    } else {
      return { text: 'Pendiente', color: TONES.closed };
    }
  };

  const nameOf = sellerId => sellers.find(seller => seller._id === sellerId)?.businessName;

  const handleSellerApproval = async (isOn, sellerId) => {
    setActionError(null);
    // T-155: rejecting needs a reason (the API refuses one without it), so
    // turning an approved seller off opens the reason dialog instead of
    // writing straight away. Approving keeps the optimistic one-click path.
    if (isOn) {
      setRejecting(sellers.find(seller => seller._id === sellerId) ?? null);
      return;
    }

    setPendingId(sellerId);
    try {
      // Update local state first, for immediate feedback
      setSellers(prevSellers =>
        prevSellers.map(seller =>
          seller._id === sellerId ? { ...seller, approved: !isOn } : seller
        )
      );
      
      // Call the API. T-105: the admin-only approval endpoint, which is
      // the only thing that actually writes `approved` - this used to
      // send it to PUT /sellers/:id, where Zod dropped the field and the
      // write never happened. A failure throws, so the catch below is
      // what rolls the optimistic flip back.
      await approveSeller(sellerId, !isOn);
    } catch (error) {
      logger.error('Error updating seller:', error);
      // Roll the change back on error
      setSellers(prevSellers =>
        prevSellers.map(seller =>
          seller._id === sellerId ? { ...seller, approved: isOn } : seller
        )
      );
      setActionError({
        sellerId,
        message: `No se pudo aprobar a ${nameOf(sellerId)}. Sigue pendiente. Inténtalo de nuevo.`,
      });
    } finally {
      setPendingId(null);
    }
  };

  const handleRejectConfirm = async (reason) => {
    const sellerId = rejecting._id;
    setRejectSubmitting(true);
    try {
      await approveSeller(sellerId, false, reason);
      setSellers(prevSellers =>
        prevSellers.map(seller =>
          seller._id === sellerId ? { ...seller, approved: false } : seller
        )
      );
    } catch (error) {
      logger.error('Error rejecting seller:', error);
      setActionError({
        sellerId,
        message: `No se pudo rechazar a ${nameOf(sellerId)}. Sigue aprobado. Inténtalo de nuevo.`,
      });
    } finally {
      setRejectSubmitting(false);
      setRejecting(null);
    }
  };

  const openHistory = async (seller) => {
    setHistoryFor(seller);
    setHistory([]);
    setHistoryError(null);
    setHistoryLoading(true);
    const request = ++historyRequest.current;
    try {
      const entries = await getSellerHistory(seller._id);
      if (request === historyRequest.current) setHistory(entries);
    } catch (error) {
      logger.error('Error fetching seller history:', error);
      if (request === historyRequest.current) setHistoryError('No se pudo cargar el historial');
    } finally {
      if (request === historyRequest.current) setHistoryLoading(false);
    }
  };

  const handleSellerClick = (sellerId) => {
    router.push(`/antojos/sellers/${sellerId}`);
  };

  // The card's real control is the link with the seller's name. A click on the
  // rest of the card is only a shortcut, and the link has its own handler.
  const handleSurfaceClick = (event, sellerId) => {
    if (!event.target.closest('a')) handleSellerClick(sellerId);
  };

  if (!isLoaded) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <span className="loading loading-infinity loading-lg bg-primary-orange"></span>
      </div>
    );
  }

  if (!session) {
    return null; // The redirect happens on its own
  }

  return (
    <div className="container mx-auto px-4 py-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 dark:text-base-content mb-2">
          Panel de Administración - Vendedores
        </h1>
        <p className="text-gray-600 dark:text-base-content/70">
          Gestiona todos los vendedores registrados. Ordenados del más nuevo al más antiguo.
        </p>
        <div className="mt-4 flex items-center gap-4">
          <div className="text-sm text-gray-500 dark:text-base-content/70">
            Total de vendedores: <span className="font-semibold">{sellers.length}</span>
          </div>
          <button 
            onClick={() => setRefreshes(count => count + 1)}
            className="btn btn-sm btn-outline"
            disabled={loading}
          >
            {loading ? 'Cargando...' : 'Actualizar'}
          </button>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div role="alert" className="alert alert-error mb-6">
          <svg xmlns="http://www.w3.org/2000/svg" className="stroke-current shrink-0 h-6 w-6" fill="none" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="flex justify-center py-12">
          <span className="loading loading-infinity loading-lg bg-primary-orange"></span>
        </div>
      )}

      {/* Sellers Grid */}
      {!loading && (!error || sellers.length > 0) && (
        <>
          {sellers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="text-gray-400 dark:text-base-content/70 mb-4">
                <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d='M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' />
                </svg>
              </div>
              <h3 className="text-lg font-semibold text-gray-600 dark:text-base-content/70 mb-2">
                No hay vendedores registrados
              </h3>
              <p className="text-gray-500 dark:text-base-content/70 max-w-md">
                No hay vendedores registrados en el sistema en este momento.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" ref={parent}>
              {sellers.map((seller) => {
            const approvalStatus = getApprovalStatus(seller);
            return (
              <div key={seller._id} className="bg-base-100 shadow-md rounded-lg hover:shadow-lg transition-shadow cursor-pointer">
                {/* Header con fecha y estado - clickeable */}
                <div 
                  className="flex justify-between items-center p-3 border-b border-base-300 hover:bg-base-200 transition-colors"
                  onClick={(event) => handleSurfaceClick(event, seller._id)}
                >
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-gray-500 dark:text-base-content/70">Registrado:</span>
                    <span className="text-sm font-medium text-gray-700 dark:text-base-content">
                      {formatDate(seller.createdAt)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-500 dark:text-base-content/70">Estado:</span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${approvalStatus.color}`}>
                      {approvalStatus.text}
                    </span>
                  </div>
                </div>

                {/* Seller Card - clickeable */}
                <div 
                  className="p-3 hover:bg-base-200 transition-colors"
                  onClick={(event) => handleSurfaceClick(event, seller._id)}
                >
                  <SellerCard seller={seller} onOpen={() => handleSellerClick(seller._id)} />
                </div>

                {/* Footer con universidad y toggle - NO clickeable */}
                <div 
                  className="flex justify-between items-center p-3 border-t border-base-300 bg-base-200"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex flex-col gap-1">
                    <span className="text-xs text-gray-600 dark:text-base-content/70">Universidad:</span>
                    <span className="text-sm font-medium text-gray-700 dark:text-base-content">{seller.university || 'No especificada'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="btn btn-xs btn-ghost"
                      onClick={() => openHistory(seller)}
                    >
                      Historial
                    </button>
                    <ToggleSwitch
                      label={`Aprobación de ${seller.businessName}`}
                      disabled={pendingId !== null}
                      isOn={seller.approved || false}
                      onToggle={() => handleSellerApproval(seller.approved, seller._id)}
                    />
                  </div>
                </div>
                {actionError?.sellerId === seller._id && (
                  <p role="alert" className="alert alert-error rounded-t-none text-sm">
                    {actionError.message}
                  </p>
                )}
              </div>
            );
          })}
            </div>
          )}
        </>
      )}

      <RejectSellerDialog
        seller={rejecting}
        submitting={rejectSubmitting}
        onConfirm={handleRejectConfirm}
        onCancel={() => setRejecting(null)}
      />
      <SellerHistoryDialog
        seller={historyFor}
        history={history}
        loading={historyLoading}
        error={historyError}
        currentUserId={session?.user?.id}
        onClose={() => setHistoryFor(null)}
      />
    </div>
  );
}
