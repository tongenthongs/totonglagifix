import React, { useState, useEffect } from 'react';
import { db } from '../../lib/firebase';
import { collection, onSnapshot, getDocs, doc, setDoc } from 'firebase/firestore';
import { GameCatalog, PricelistItem } from '../../types';
import { useApp } from '../../context/AppContext';
import { 
  Gamepad2, Sparkles, ShoppingBag, ShoppingCart, Plus, Minus, CheckCircle, 
  ChevronRight, ArrowRight, X, Clock, HelpCircle, RefreshCw
} from 'lucide-react';

interface CatalogProps {
  onAddToCart: (item: any) => void;
  cart: { item: any; qty: number }[];
  onViewCart: () => void;
}

const DEFAULT_CATALOGS: GameCatalog[] = [
  {
    id: 'cat-mlbb-gift',
    title: 'Mobile Legends - Skin & Diamond Gift',
    category: 'gift',
    imageUrl: 'https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=400&q=80',
    isPopular: true,
    discountTag: 'Diskon 10%',
    totalSold: 1240,
    pricelists: [
      { id: 'ml-p1', code: 'ML-G1', name: 'Skin Normal Gift (269💎)', description: 'Kirim skin MLBB langsung via ID game. Estimasi 1-3 jam.', price: 59000, originalPrice: 65000, estimatedTime: '1-3 Jam' },
      { id: 'ml-p2', code: 'ML-G2', name: 'Skin Elite Gift (599💎)', description: 'Kirim skin Elite MLBB langsung via ID game.', price: 119000, originalPrice: 135000, estimatedTime: '1-3 Jam' },
      { id: 'ml-p3', code: 'ML-G3', name: 'Weekly Diamond Pass (WDP)', description: 'WDP mlbb murah resmi via ID + Server.', price: 27500, originalPrice: 32000, estimatedTime: '10 Menit' }
    ]
  },
  {
    id: 'cat-mlbb-joki',
    title: 'Mobile Legends Joki Rank',
    category: 'joki',
    imageUrl: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=400&q=80',
    isPopular: true,
    discountTag: 'Super Hemat',
    totalSold: 850,
    pricelists: [
      { id: 'ml-j1', code: 'ML-JK1', name: 'Grandmaster ➡️ Epic', description: 'Joki rank per bintang untuk tier Grandmaster.', price: 5000, originalPrice: 7000, estimatedTime: '12 Jam' },
      { id: 'ml-j2', code: 'ML-JK2', name: 'Epic ➡️ Legend', description: 'Joki rank per bintang untuk tier Epic.', price: 8000, originalPrice: 10000, estimatedTime: '24 Jam' },
      { id: 'ml-j3', code: 'ML-JK3', name: 'Legend ➡️ Mythic', description: 'Joki rank per bintang untuk tier Legend.', price: 12000, originalPrice: 15000, estimatedTime: '24 Jam' }
    ]
  },
  {
    id: 'cat-ff-gift',
    title: 'Free Fire - Gift Item & Diamond',
    category: 'gift',
    imageUrl: 'https://images.unsplash.com/photo-1553481187-be93c21490a9?auto=format&fit=crop&w=400&q=80',
    isPopular: false,
    discountTag: 'Murah Banget',
    totalSold: 420,
    pricelists: [
      { id: 'ff-p1', code: 'FF-D1', name: '140 Diamonds Gift', description: 'Top up Diamond Free Fire via ID.', price: 19000, originalPrice: 22000, estimatedTime: '5-15 Menit' },
      { id: 'ff-p2', code: 'FF-D2', name: '355 Diamonds Gift', description: 'Top up Diamond Free Fire via ID.', price: 47000, originalPrice: 55000, estimatedTime: '5-15 Menit' }
    ]
  },
  {
    id: 'cat-ff-joki',
    title: 'Free Fire Joki Rank',
    category: 'joki',
    imageUrl: 'https://images.unsplash.com/photo-1560253023-3ec5d502959f?auto=format&fit=crop&w=400&q=80',
    isPopular: false,
    discountTag: 'Fast Selesai',
    totalSold: 310,
    pricelists: [
      { id: 'ff-j1', code: 'FF-JK1', name: 'Gold ➡️ Platinum', description: 'Joki rank Free Fire tier Gold ke Platinum.', price: 25000, originalPrice: 35000, estimatedTime: '6 Jam' },
      { id: 'ff-j2', code: 'FF-JK2', name: 'Platinum ➡️ Diamond', description: 'Joki rank Free Fire tier Platinum ke Diamond.', price: 45000, originalPrice: 60000, estimatedTime: '12 Jam' }
    ]
  }
];

export const Catalog: React.FC<CatalogProps> = ({ onAddToCart, cart, onViewCart }) => {
  const [catalogs, setCatalogs] = useState<GameCatalog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedCategory, setSelectedCategory] = useState<'gift' | 'joki'>('gift');
  const [selectedGame, setSelectedGame] = useState<GameCatalog | null>(null);
  
  const { orders } = useApp();

  const calculateTotalSold = (game: GameCatalog) => {
    const completedOrders = orders.filter(
      o => (o.catalogId === game.id || o.game_name === game.title) && 
           (o.status === 'SELESAI' || (o.status as string) === 'SUCCESS' || (o as any).paymentStatus === 'PAID')
    );
    return (game.totalSold || 0) + completedOrders.length;
  };

  // Realtime subscription to Firestore 'catalogs' collection
  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'catalogs'), async (snapshot) => {
      if (snapshot.empty) {
        // If Firestore catalogs collection is completely empty, populate it with DEFAULT_CATALOGS instantly!
        try {
          for (const item of DEFAULT_CATALOGS) {
            await setDoc(doc(db, 'catalogs', item.id), item);
          }
        } catch (err) {
          console.error("Gagal menanamkan katalog default:", err);
        }
        setCatalogs(DEFAULT_CATALOGS);
      } else {
        const fetched: GameCatalog[] = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        } as GameCatalog));
        setCatalogs(fetched);
      }
      setLoading(false);
    }, (err) => {
      console.error("Firestore catalogs subscription error:", err);
      // Fallback on error
      setCatalogs(DEFAULT_CATALOGS);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Filter games based on selected category ('gift' | 'joki')
  const filteredGames = catalogs.filter(game => game.category === selectedCategory);

  // Map package selection to GameItem-compatible schema before adding to cart
  const handlePackageAddToCart = (game: GameCatalog, pkg: PricelistItem, launchDirectly: boolean = false) => {
    const flatCompatibleItem = {
      id: `${game.id}__${pkg.id}`,
      game_name: game.title,
      package_name: pkg.name,
      category: game.category,
      price: pkg.price,
      description: pkg.description || '',
      estimated_time: pkg.estimatedTime || 'Sesuai Deskripsi'
    };

    onAddToCart(flatCompatibleItem);

    if (launchDirectly) {
      setSelectedGame(null);
      onViewCart();
    }
  };

  const getLowestPrice = (game: GameCatalog) => {
    if (!game.pricelists || game.pricelists.length === 0) return 0;
    return Math.min(...game.pricelists.map(p => p.price));
  };

  const getCartQty = (gameId: string, pkgId: string) => {
    const cartEntry = cart.find(c => c.item.id === `${gameId}__${pkgId}`);
    return cartEntry ? cartEntry.qty : 0;
  };

  return (
    <div className="space-y-6">
      
      {/* Category selector (Tabs) */}
      <div className="flex gap-2 p-1.5 bg-[#182229] border border-slate-800 rounded-2xl w-full max-w-sm">
        <button
          onClick={() => setSelectedCategory('gift')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black tracking-wide flex items-center justify-center gap-2 transition-all active:scale-95 ${selectedCategory === 'gift' ? 'bg-[#00E676] text-[#111b21] font-black shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
        >
          <Sparkles className="w-4 h-4" />
          Gift In Game
        </button>
        <button
          onClick={() => setSelectedCategory('joki')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black tracking-wide flex items-center justify-center gap-2 transition-all active:scale-95 ${selectedCategory === 'joki' ? 'bg-[#00E676] text-[#111b21] font-black shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
        >
          <Gamepad2 className="w-4 h-4" />
          Jasa Joki
        </button>
      </div>

      {/* Floating cart indicator */}
      {cart.length > 0 && (
        <div className="flex justify-end animate-fade-in">
          <button
            onClick={onViewCart}
            className="px-4 py-2.5 bg-[#00E676] text-[#111b21] font-black rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-[#00E676]/20 border border-emerald-400 transition-all active:scale-95 hover:bg-[#00c853]"
          >
            <ShoppingCart className="w-4 h-4" />
            Keranjang ({cart.reduce((total, c) => total + c.qty, 0)})
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5 animate-pulse">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-[#111b21] h-60 rounded-2xl border border-slate-800/80 p-4 space-y-4">
              <div className="w-full h-32 bg-slate-800 rounded-xl" />
              <div className="h-4 bg-slate-800 rounded w-2/3" />
              <div className="h-3 bg-slate-800 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filteredGames.length === 0 ? (
        <div className="text-center py-16 bg-[#111b21] rounded-2xl border border-slate-800 p-8 max-w-lg mx-auto">
          <Gamepad2 className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-300">Produk Sedang Kosong</h3>
          <p className="text-xs text-slate-500 mt-1">Admin sedang merancang rincian katalog terbaru. Harap kembali dalam beberapa saat.</p>
        </div>
      ) : (
        /* Card Game Grid Layout */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredGames.map(game => {
            const lowestPrice = getLowestPrice(game);
            return (
              <div 
                key={game.id} 
                onClick={() => setSelectedGame(game)}
                className="group bg-[#111b21] border border-slate-800 hover:border-[#00E676]/40 rounded-2xl overflow-hidden cursor-pointer shadow-lg transition-all hover:shadow-2xl hover:shadow-[#00E676]/5 flex flex-col justify-between"
              >
                {/* Image & Popular Badge */}
                <div className="relative h-36 w-full overflow-hidden flex-none bg-slate-900 border-b border-slate-800">
                  <img 
                    src={game.imageUrl || "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=400&q=80"} 
                    alt={game.title} 
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                    referrerPolicy="no-referrer"
                  />
                   <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-transparent opacity-80" />
                  
                   {/* Closed overlay */}
                   {game.is_closed && (
                     <div className="absolute inset-0 bg-black/75 backdrop-blur-[1px] flex items-center justify-center">
                       <span className="px-3 py-1.5 bg-rose-600 border border-rose-500 text-white font-black text-[10px] rounded-lg shadow-md uppercase tracking-wider">
                         🔴 TOKO DITUTUP
                       </span>
                     </div>
                   )}

                   {/* Popular Indicator */}
                   {game.isPopular && !game.is_closed && (
                     <span className="absolute top-3 left-3 px-2.5 py-0.5 bg-amber-500 text-slate-950 text-[9px] font-black tracking-wide rounded-md uppercase shadow-sm flex items-center gap-1">
                       👑 Populer
                     </span>
                   )}

                   {/* Discount tag */}
                   {game.discountTag && !game.is_closed && (
                     <span className="absolute top-3 right-3 px-2.5 py-0.5 bg-[#00E676] text-slate-950 text-[9px] font-black tracking-wide rounded-md uppercase shadow-sm">
                       {game.discountTag}
                     </span>
                   )}
                </div>

                {/* Card Info Body */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-100 leading-snug group-hover:text-[#00E676] transition-colors line-clamp-1">
                      {game.title}
                    </h3>
                    {game.category === 'gift' && (
                      <p className="text-[10px] text-slate-500 font-bold mt-1 uppercase flex items-center gap-1">
                        <span>• Gift In Game Direct</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
                    <div>
                      <span className="text-[9px] text-slate-500 uppercase block font-semibold">Mulai Rp</span>
                      <span className="text-sm font-black text-emerald-400">
                        {lowestPrice > 0 ? `Rp ${lowestPrice.toLocaleString('id-ID')}` : 'Rp 0'}
                      </span>
                    </div>

                    {calculateTotalSold(game) > 0 && (
                      <span className="px-2 py-0.5 bg-slate-800 border border-slate-700/60 text-slate-400 text-[9px] font-bold rounded-lg uppercase">
                        🔥 {calculateTotalSold(game)}+ Terjual
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal/Drawer Detail Pricelist */}
      {selectedGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#111b21] border border-slate-800 rounded-3xl w-full max-w-lg max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            
            {/* Header Modal */}
            <div className="relative h-28 w-full shrink-0">
              <img 
                src={selectedGame.imageUrl} 
                alt={selectedGame.title} 
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#111b21] to-slate-950/40" />
              <button 
                onClick={() => setSelectedGame(null)}
                className="absolute top-3 right-3 p-1.5 bg-slate-950/80 hover:bg-slate-900 border border-slate-800/80 text-slate-300 hover:text-white rounded-full transition-all"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 left-4 right-4">
                <span className="px-2 py-0.5 bg-[#00E676]/10 text-[#00E676] border border-[#00E676]/30 text-[9px] font-black rounded-md uppercase tracking-wider">
                  {selectedGame.category === 'gift' ? 'Gift Di Game' : 'Pricelist Joki'}
                </span>
                <h2 className="text-base font-black text-slate-100 tracking-wide mt-1 truncate">
                  {selectedGame.title}
                </h2>
              </div>
            </div>

            {/* List Paket Scrollable */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#111b21]">
              {(!selectedGame.pricelists || selectedGame.pricelists.length === 0) ? (
                <p className="text-center py-10 text-xs text-slate-500">Belum ada rincian paket terdaftar.</p>
              ) : (
                selectedGame.pricelists.map(pkg => {
                  const qtyInCart = getCartQty(selectedGame.id, pkg.id);
                  return (
                    <div 
                      key={pkg.id} 
                      className="bg-[#182229] border border-slate-800/80 hover:border-slate-700 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-slate-850 text-slate-400 font-mono text-[9px] font-bold rounded-md border border-slate-800">
                            {pkg.code || 'CODE'}
                          </span>
                          <h4 className="text-xs font-black text-slate-100 leading-snug">
                            {pkg.name}
                          </h4>
                        </div>
                        {pkg.description && (
                          <p className="text-[10px] text-slate-400 leading-relaxed max-w-sm">
                            {pkg.description}
                          </p>
                        )}
                        <div className="flex items-center gap-1 text-[9px] text-slate-500">
                          <Clock className="w-3 h-3 text-slate-600" />
                          <span>Estimasi: {pkg.estimatedTime || 'Cepat'}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between md:flex-col md:items-end gap-3 pt-2.5 md:pt-0 border-t md:border-t-0 border-slate-800/60">
                        <div className="text-right">
                          {pkg.originalPrice !== undefined && pkg.originalPrice > pkg.price && (
                            <span className="text-[10px] text-slate-500 line-through mr-1 block">
                              Rp {pkg.originalPrice.toLocaleString('id-ID')}
                            </span>
                          )}
                          <span className="text-sm font-black text-[#00E676]">
                            Rp {pkg.price.toLocaleString('id-ID')}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {selectedGame.is_closed ? (
                            <span className="px-3 py-2 bg-red-950/40 border border-red-800/40 text-red-400 rounded-xl text-[10px] font-black uppercase tracking-wider shadow flex items-center gap-1">
                              🔴 TOKO DITUTUP
                            </span>
                          ) : pkg.is_closed ? (
                            <span className="px-3.5 py-2 bg-rose-950/50 border border-rose-800/40 text-rose-400 rounded-xl text-[10px] font-black uppercase tracking-wider shadow flex items-center gap-1">
                              🚫 STOK KOSONG
                            </span>
                          ) : (
                            <>
                              {/* Add to cart */}
                              <button
                                type="button"
                                onClick={() => handlePackageAddToCart(selectedGame, pkg, false)}
                                className="px-3 py-1.5 bg-slate-950 hover:bg-slate-900 text-[#00E676] border border-[#00E676]/40 rounded-xl text-[10px] font-black transition-all active:scale-95 flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" />
                                Keranjang {qtyInCart > 0 ? `(${qtyInCart})` : ''}
                              </button>

                              {/* Buy instantly */}
                              <button
                                type="button"
                                onClick={() => handlePackageAddToCart(selectedGame, pkg, true)}
                                className="px-3 py-1.5 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] rounded-full text-[10px] font-black transition-all active:scale-95 flex items-center gap-1 shadow-md shadow-[#00E676]/10"
                              >
                                Beli <ArrowRight className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Modal */}
            <div className="p-4 bg-[#182229] border-t border-slate-800 flex justify-between items-center shrink-0">
              <span className="text-[10px] text-slate-500 leading-tight">
                Pencet **Beli** untuk mengisi biodata login akun game & bukti transfer.
              </span>
              <button 
                onClick={() => setSelectedGame(null)}
                className="px-4 py-2 bg-slate-950 hover:bg-slate-900 border border-slate-800 text-slate-300 font-bold rounded-xl text-xs transition-all"
              >
                Tutup
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ROBLOX AVATAR CHECKER MODAL IS REMOVED ENTIRELY */}
    </div>
  );
};
