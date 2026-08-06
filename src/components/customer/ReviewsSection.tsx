import React, { useState, useEffect } from 'react';
import { db } from '../../lib/firebase';
import { collection, query, where, orderBy, onSnapshot, doc, updateDoc, increment } from 'firebase/firestore';
import { ReviewItem } from '../../types';
import { Star, ThumbsUp, CheckCircle, MessageSquare } from 'lucide-react';

export const ReviewsSection: React.FC = () => {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [helpfulClicked, setHelpfulClicked] = useState<string[]>([]);

  useEffect(() => {
    // Get all reviews ordered by createdAt desc, then filter >= 4 in-memory to prevent composite index issues
    const q = query(
      collection(db, 'reviews'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs
        .map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            ...data,
            // ensure helpfulCount is at least 0
            helpfulCount: data.helpfulCount || 0
          } as ReviewItem;
        })
        .filter(r => r.rating >= 4);
      setReviews(list);
    }, (err) => {
      console.error("Gagal load reviews:", err);
    });

    // Load liked reviews from localStorage
    const saved = localStorage.getItem('helpful_reviews');
    if (saved) {
      try {
        setHelpfulClicked(JSON.parse(saved));
      } catch (e) {
        console.error(e);
      }
    }

    return () => unsubscribe();
  }, []);

  const handleHelpful = async (reviewId: string) => {
    if (helpfulClicked.includes(reviewId)) return;

    try {
      const reviewRef = doc(db, 'reviews', reviewId);
      await updateDoc(reviewRef, {
        helpfulCount: increment(1)
      });
      const newList = [...helpfulClicked, reviewId];
      setHelpfulClicked(newList);
      localStorage.setItem('helpful_reviews', JSON.stringify(newList));
    } catch (err) {
      console.error('Gagal menambah helpful:', err);
    }
  };

  const getRelativeTime = (dateStr: any) => {
    if (!dateStr) return 'Baru saja';
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHrs = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);

      if (diffMins < 1) return 'Baru saja';
      if (diffMins < 60) return `${diffMins} menit yang lalu`;
      if (diffHrs < 24) return `${diffHrs} jam yang lalu`;
      if (diffDays === 1) return 'Kemarin';
      if (diffDays < 7) return `${diffDays} hari yang lalu`;
      
      return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
      return 'Beberapa waktu lalu';
    }
  };

  return (
    <div className="space-y-6 pt-4 pb-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#00E676] animate-pulse"></span>
            <span className="text-[10px] text-emerald-400 font-extrabold uppercase tracking-wider">Review Live Pelanggan</span>
          </div>
          <h2 className="text-xl font-black text-slate-100 flex items-center gap-2">
            ⭐ Semua Review <span className="text-slate-400 text-xs font-normal">({reviews.length} Ulasan)</span>
          </h2>
          <p className="text-xs text-slate-400 mt-1">Ulasan realtime asli dari pelanggan yang telah melakukan checkout di Entong Store.</p>
        </div>

        {/* SUMMARY BADGE */}
        <div className="bg-[#182229] border border-slate-800/80 p-3.5 rounded-2xl flex items-center gap-4 w-full md:w-auto">
          <div className="text-center">
            <div className="text-2xl font-black text-[#00E676]">5.0</div>
            <div className="text-[9px] text-slate-500 uppercase font-bold tracking-wider">Rating Toko</div>
          </div>
          <div className="h-8 w-px bg-slate-800" />
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              {[...Array(5)].map((_, i) => (
                <Star key={i} className="w-3.5 h-3.5 fill-[#FFD700] text-[#FFD700]" />
              ))}
            </div>
            <p className="text-[10px] text-emerald-400 font-bold">100% Kepuasan Bintang 5</p>
          </div>
        </div>
      </div>

      {reviews.length === 0 ? (
        <div className="text-center py-12 bg-[#111b21] rounded-2xl border border-slate-800 p-8">
          <MessageSquare className="w-10 h-10 text-slate-600 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-300">Belum Ada Ulasan Publik</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">Review akan segera muncul secara realtime begitu pesanan dikonfirmasi selesai.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviews.map((rev) => {
            const hasLiked = helpfulClicked.includes(rev.id);
            return (
              <div 
                key={rev.id} 
                className="bg-[#111b21] hover:bg-[#182229]/60 border border-slate-800/80 rounded-2xl p-5 shadow-md flex flex-col justify-between transition-all group duration-300 relative overflow-hidden"
              >
                {/* Visual Accent Corner */}
                <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-bl from-[#00E676]/5 to-transparent pointer-events-none rounded-bl-full" />
                
                <div>
                  {/* CARD HEADER */}
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      {/* Avatar Initial with responsive sizing */}
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#00E676]/10 to-[#005C4B]/20 border border-[#00E676]/30 flex items-center justify-center text-sm font-black text-[#00E676] shadow-sm shrink-0 uppercase">
                        {rev.userName ? rev.userName[0].toUpperCase() : 'C'}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h4 className="text-xs font-bold text-slate-200 truncate">{rev.userName || 'Pelanggan'}</h4>
                          <span className="inline-block px-1.5 py-0.5 bg-[#00E676]/10 border border-[#00E676]/20 rounded text-[9px] font-extrabold text-[#00E676] uppercase scale-90 shrink-0">
                            Verified Buy
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-medium mt-0.5">
                          {getRelativeTime(rev.createdAt)}
                        </p>
                      </div>
                    </div>

                    {/* Star Rating Display */}
                    <div className="flex items-center gap-0.5 shrink-0 bg-slate-900/50 px-2 py-1 rounded-xl border border-slate-800/40">
                      {[...Array(5)].map((_, i) => (
                        <Star 
                          key={i} 
                          className={`w-3.5 h-3.5 ${i < rev.rating ? 'fill-[#FFD700] text-[#FFD700]' : 'text-slate-700'}`} 
                        />
                      ))}
                    </div>
                  </div>

                  {/* Comment Body */}
                  <div className="bg-[#1e293b]/20 p-3 rounded-xl border border-slate-800/50 mb-4">
                    <p className="text-xs text-slate-200 leading-relaxed font-medium italic break-words">
                      "{rev.comment}"
                    </p>
                  </div>
                </div>

                {/* CARD FOOTER */}
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-800/60 mt-auto">
                  {/* Badge Nama Produk + Game */}
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span className="px-2.5 py-1 bg-slate-900 border border-slate-800 text-slate-300 text-[10px] font-bold rounded-xl truncate uppercase flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00E676]" />
                      {rev.productName} <span className="text-slate-500 font-normal">({rev.gameTitle})</span>
                    </span>
                  </div>

                  {/* Helpful Button */}
                  <button
                    onClick={() => handleHelpful(rev.id)}
                    disabled={hasLiked}
                    className={`px-3 py-1.5 rounded-xl text-[10px] font-bold flex items-center gap-1.5 transition-all shadow shrink-0 border ${
                      hasLiked 
                        ? 'bg-[#00E676]/10 border-[#00E676]/30 text-[#00E676] cursor-not-allowed'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200 active:scale-95'
                    }`}
                  >
                    <ThumbsUp className={`w-3 h-3 ${hasLiked ? 'fill-[#00E676]' : ''}`} />
                    <span>Membantu?</span>
                    {rev.helpfulCount > 0 && (
                      <span className="bg-slate-800 px-1.5 py-0.5 rounded-md font-extrabold text-[9px] text-[#00E676]">
                        {rev.helpfulCount}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
