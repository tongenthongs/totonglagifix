import React, { useState, useEffect } from 'react';
import { db } from '../../lib/firebase';
import { 
  collection, onSnapshot, doc, setDoc, addDoc, deleteDoc, query, orderBy
} from 'firebase/firestore';
import { GameCatalog, ReviewItem } from '../../types';
import { 
  Star, Trash2, Edit2, Plus, MessageSquare, Check, X, RefreshCw, User, Gamepad2, Tag, AlertCircle, Sparkles
} from 'lucide-react';

export const AdminReviewsManager: React.FC = () => {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [catalogs, setCatalogs] = useState<GameCatalog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  
  // Tab filter: 'dummy' (default) or 'all'
  const [filterTab, setFilterTab] = useState<'dummy' | 'all'>('dummy');

  // Form states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingReview, setEditingReview] = useState<ReviewItem | null>(null);
  
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [selectedProductName, setSelectedProductName] = useState('');
  const [customProductName, setCustomProductName] = useState('');
  const [useCustomProduct, setUseCustomProduct] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // Realtime catalogs reader
  useEffect(() => {
    const unsubCatalogs = onSnapshot(collection(db, 'catalogs'), (snapshot) => {
      const fetched: GameCatalog[] = snapshot.docs.map(d => ({
        id: d.id,
        ...d.data()
      } as GameCatalog));
      setCatalogs(fetched);
    }, (err) => {
      console.error("Error loading catalogs:", err);
    });

    // Realtime reviews reader
    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), orderBy('createdAt', 'desc')),
      (snapshot) => {
        const fetched: ReviewItem[] = snapshot.docs.map(d => ({
          id: d.id,
          ...d.data()
        } as ReviewItem));
        setReviews(fetched);
        setLoading(false);
      },
      (err) => {
        console.error("Error loading reviews:", err);
        setLoading(false);
      }
    );

    return () => {
      unsubCatalogs();
      unsubReviews();
    };
  }, []);

  // Selected catalog object
  const activeCatalog = catalogs.find(c => c.id === selectedCatalogId);

  // Automatically update product name dropdown option when catalog changes
  useEffect(() => {
    if (activeCatalog && activeCatalog.pricelists && activeCatalog.pricelists.length > 0) {
      setSelectedProductName(activeCatalog.pricelists[0].name);
      setUseCustomProduct(false);
    } else {
      setSelectedProductName('');
      setUseCustomProduct(true);
    }
  }, [selectedCatalogId]);

  const handleOpenForm = (review: ReviewItem | null = null) => {
    if (review) {
      setEditingReview(review);
      setSelectedCatalogId(review.catalogId || '');
      
      // Determine if product name matches catalog items or is custom
      const matchedCatalog = catalogs.find(c => c.id === review.catalogId);
      const isPkgMatch = matchedCatalog?.pricelists?.some(p => p.name === review.productName);
      
      if (isPkgMatch) {
        setSelectedProductName(review.productName);
        setCustomProductName('');
        setUseCustomProduct(false);
      } else {
        setSelectedProductName('');
        setCustomProductName(review.productName);
        setUseCustomProduct(true);
      }
      
      setCustomerName(review.userName);
      setRating(review.rating);
      setComment(review.comment);
    } else {
      setEditingReview(null);
      setSelectedCatalogId(catalogs[0]?.id || '');
      setSelectedProductName('');
      setCustomProductName('');
      setUseCustomProduct(false);
      setCustomerName('');
      setRating(5);
      setComment('');
    }
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCatalogId) {
      showToast("Silakan pilih Game terlebih dahulu!", "error");
      return;
    }

    const finalProductName = useCustomProduct ? customProductName.trim() : selectedProductName;
    if (!finalProductName || finalProductName.trim().length === 0) {
      showToast("Nama Produk / Paket tidak boleh kosong!", "error");
      return;
    }

    if (!customerName.trim()) {
      showToast("Nama Customer tidak boleh kosong!", "error");
      return;
    }

    if (!comment.trim()) {
      showToast("Komentar ulasan tidak boleh kosong!", "error");
      return;
    }

    setIsSubmitting(true);
    try {
      const selectedGameObj = catalogs.find(c => c.id === selectedCatalogId);
      const gameTitle = selectedGameObj ? selectedGameObj.title : 'Game';

      const payload: Omit<ReviewItem, 'id'> = {
        userName: customerName.trim(),
        rating: rating,
        comment: comment.trim(),
        catalogId: selectedCatalogId,
        gameTitle: gameTitle,
        productName: finalProductName.trim(),
        createdAt: editingReview ? editingReview.createdAt : new Date().toISOString(),
        isDummy: true, // Mark as fiktif/custom review
        helpfulCount: editingReview?.helpfulCount || 0
      };

      if (editingReview) {
        // Edit existing review
        await setDoc(doc(db, 'reviews', editingReview.id), payload, { merge: true });
        showToast("Ulasan fiktif berhasil diperbarui!", "success");
      } else {
        // Add new dummy review
        await addDoc(collection(db, 'reviews'), payload);
        showToast("Ulasan fiktif baru berhasil ditambahkan!", "success");
      }

      setIsFormOpen(false);
    } catch (err: any) {
      console.error("Gagal menyimpan ulasan:", err);
      showToast(`Gagal menyimpan ulasan: ${err.message}`, "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    if (!confirm("Apakah Anda yakin ingin menghapus ulasan ini? Tindakan ini permanen.")) return;

    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      showToast("Ulasan berhasil dihapus secara realtime!", "success");
    } catch (err: any) {
      console.error("Gagal menghapus ulasan:", err);
      showToast(`Gagal menghapus ulasan: ${err.message}`, "error");
    }
  };

  // Filter list
  const filteredReviews = reviews.filter(rev => {
    if (filterTab === 'dummy') {
      return rev.isDummy === true;
    }
    return true; // show all
  });

  return (
    <div className="space-y-6">
      {/* Toast Notice */}
      {toast && (
        <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-2xl border text-xs font-semibold animate-in fade-in slide-in-from-top-4 duration-200 ${
          toast.type === 'success' 
            ? 'bg-[#005C4B] text-[#00E676] border-[#00E676]/30' 
            : 'bg-red-950 text-red-400 border-red-500/30'
        }`}>
          {toast.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header Panel */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse"></span>
            <span className="text-[10px] text-amber-400 font-extrabold uppercase tracking-wider">Testimoni & Ulasan Manager</span>
          </div>
          <h2 className="text-xl font-black text-slate-100 flex items-center gap-2">
            ⭐ Kelola Ulasan Fiktif & Asli
          </h2>
          <p className="text-xs text-slate-400 mt-1">Tambahkan ulasan fiktif untuk meningkatkan branding toko Anda secara realtime.</p>
        </div>

        <button
          onClick={() => handleOpenForm(null)}
          className="px-4 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-[#111b21] font-black rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-lg active:scale-95 shrink-0"
        >
          <Plus className="w-4 h-4" /> Tambah Ulasan Fiktif
        </button>
      </div>

      {/* Main Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-800/60 pb-3">
        <button
          onClick={() => setFilterTab('dummy')}
          className={`px-4 py-2 text-xs font-black rounded-xl transition-all ${
            filterTab === 'dummy'
              ? 'bg-amber-500/20 border border-amber-500/40 text-amber-400'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
          }`}
        >
          ✨ Hanya Ulasan Fiktif ({reviews.filter(r => r.isDummy).length})
        </button>
        <button
          onClick={() => setFilterTab('all')}
          className={`px-4 py-2 text-xs font-black rounded-xl transition-all ${
            filterTab === 'all'
              ? 'bg-[#00E676]/20 border border-[#00E676]/40 text-[#00E676]'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
          }`}
        >
          📂 Semua Ulasan ({reviews.length})
        </button>
      </div>

      {/* Form Dialog Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-[#111b21] border border-slate-700/80 p-6 rounded-2xl max-w-lg w-full shadow-2xl relative overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Design accents */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-bl-full pointer-events-none" />

            <button 
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 bg-slate-800/60 rounded-xl hover:bg-slate-700/80 transition-all"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-4">
              <span className="px-2.5 py-1 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[10px] font-black rounded-lg uppercase tracking-wider inline-block mb-2">
                ✍️ {editingReview ? 'Edit Ulasan Fiktif' : 'Tambah Ulasan Fiktif'}
              </span>
              <h3 className="text-base font-black text-slate-100">Ulasan / Testimoni Custom</h3>
              <p className="text-xs text-slate-400 mt-1">
                Isi form di bawah untuk membuat ulasan instan yang langsung sinkron ke katalog.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1. Game Catalog Dropdown */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Pilih Game Katalog *
                  </label>
                  <select
                    value={selectedCatalogId}
                    onChange={(e) => setSelectedCatalogId(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-amber-500 transition-all"
                  >
                    <option value="" disabled>-- Pilih Game --</option>
                    {catalogs.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {cat.title} ({cat.category === 'joki' ? 'Joki' : 'Gift Item'})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Customer Name input */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Nama Customer Custom *
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Contoh: Sultan FF, King Joki"
                    required
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-amber-500 transition-all"
                  />
                </div>
              </div>

              {/* 3. Package Pricelist Selection */}
              <div className="space-y-2 bg-[#1e293b]/20 p-4 rounded-xl border border-slate-800/40">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Paket / Layanan Game *
                  </label>
                  {activeCatalog && activeCatalog.pricelists && activeCatalog.pricelists.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setUseCustomProduct(!useCustomProduct)}
                      className="text-[10px] text-amber-400 hover:underline font-bold"
                    >
                      {useCustomProduct ? 'Pilih dari Pricelist' : 'Tulis Custom Manual'}
                    </button>
                  )}
                </div>

                {useCustomProduct || !activeCatalog || !activeCatalog.pricelists || activeCatalog.pricelists.length === 0 ? (
                  <input
                    type="text"
                    value={customProductName}
                    onChange={(e) => setCustomProductName(e.target.value)}
                    placeholder="Masukkan nama paket (misal: 100 Diamond + Bonus)"
                    required
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-amber-500 transition-all"
                  />
                ) : (
                  <select
                    value={selectedProductName}
                    onChange={(e) => setSelectedProductName(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-200 focus:outline-none focus:border-amber-500 transition-all"
                  >
                    {activeCatalog.pricelists.map((pkg, idx) => (
                      <option key={idx} value={pkg.name}>
                        {pkg.name} - Rp {pkg.price.toLocaleString('id-ID')}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* 4. Rating Picker (4-5 Stars only) */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Rating Bintang (4-5 Bintang Saja) *
                </label>
                <div className="flex gap-4">
                  {[4, 5].map((stars) => (
                    <button
                      key={stars}
                      type="button"
                      onClick={() => setRating(stars)}
                      className={`flex-1 py-2.5 rounded-xl border text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                        rating === stars
                          ? 'bg-amber-500/20 border-amber-500 text-amber-400 shadow-md shadow-amber-500/10'
                          : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${rating === stars ? 'fill-amber-400' : ''}`} />
                      {stars} Bintang {stars === 5 ? '🔥 (Sangat Puas)' : '✨ (Puas)'}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Comment Content */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Isi Komentar Ulasan *
                </label>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Masukkan ulasan bebas. Contoh: Proses sangat cepat, seller ramah bintang 5!"
                  required
                  rows={3}
                  maxLength={200}
                  className="w-full px-3.5 py-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500 transition-all resize-none"
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="flex-1 py-3 bg-slate-850 hover:bg-slate-800 text-slate-300 font-bold rounded-xl text-xs transition-all border border-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-3 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-[#111b21] font-black rounded-xl text-xs shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isSubmitting ? 'Mengirim...' : (editingReview ? 'Perbarui Ulasan' : 'Simpan Ulasan')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Grid List view of reviews */}
      {loading ? (
        <div className="text-center py-12 bg-[#111b21] rounded-2xl border border-slate-800 p-8">
          <RefreshCw className="w-8 h-8 text-amber-500 animate-spin mx-auto mb-2" />
          <p className="text-xs text-slate-400">Memuat data ulasan secara realtime...</p>
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="text-center py-12 bg-[#111b21] rounded-2xl border border-slate-800 p-8">
          <MessageSquare className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-300">Belum ada Ulasan yang Cocok</h3>
          <p className="text-xs text-slate-500 mt-1">Mulai tambahkan ulasan fiktif dengan mengklik tombol "Tambah Ulasan Fiktif" di atas.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredReviews.map((rev) => (
            <div 
              key={rev.id}
              className="bg-[#111b21] border border-slate-800/80 rounded-2xl p-4 flex flex-col justify-between transition-all hover:bg-slate-800/20 shadow-md relative group"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-xs font-bold text-amber-400 uppercase shrink-0">
                      {rev.userName ? rev.userName[0].toUpperCase() : 'C'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="text-xs font-bold text-slate-200 truncate">{rev.userName}</h4>
                        {rev.isDummy ? (
                          <span className="px-1.5 py-0.5 bg-amber-500/10 border border-amber-500/20 rounded text-[8px] font-extrabold text-amber-400 uppercase shrink-0">
                            Fiktif
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 bg-[#00E676]/10 border border-[#00E676]/20 rounded text-[8px] font-extrabold text-[#00E676] uppercase shrink-0">
                            Asli
                          </span>
                        )}
                      </div>
                      <p className="text-[9px] text-slate-500 mt-0.5 font-mono">
                        {rev.createdAt ? new Date(rev.createdAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0 bg-slate-950 px-1.5 py-0.5 rounded-lg border border-slate-800">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    <span className="text-[10px] font-black text-amber-400">{rev.rating}</span>
                  </div>
                </div>

                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800/40 mb-3">
                  <p className="text-xs text-slate-300 italic break-words">
                    "{rev.comment}"
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-800/60">
                <div className="min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-900 border border-slate-800 text-slate-400 text-[9px] font-bold rounded-lg truncate uppercase max-w-full">
                    <Gamepad2 className="w-2.5 h-2.5 text-amber-500 shrink-0" />
                    {rev.productName} <span className="text-slate-600 font-normal">({rev.gameTitle})</span>
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleOpenForm(rev)}
                    title="Edit Ulasan"
                    className="p-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 text-slate-300 rounded-lg hover:text-amber-400 transition-all"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(rev.id)}
                    title="Hapus Ulasan"
                    className="p-1.5 bg-red-950/20 hover:bg-red-950/60 border border-red-900/30 hover:border-red-500/40 text-red-400 rounded-lg transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
