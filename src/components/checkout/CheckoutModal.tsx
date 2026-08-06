import React, { useState } from 'react';
import { 
  ShoppingCart, Trash2, ShieldCheck, QrCode, 
  CreditCard, Eye, EyeOff, Copy, Check, Upload, AlertCircle 
} from 'lucide-react';
import { CartEntry } from '../../types';

interface CheckoutModalProps {
  onClose: () => void;
  cart: CartEntry[];
  cartTotalPrice: number;
  updateCartQty: (itemId: string, diff: number) => void;
  removeFromCart: (itemId: string) => void;
  gameUsername: string;
  setGameUsername: (val: string) => void;
  gamePassword?: string;
  setGamePassword?: (val: string) => void;
  initialGameMoney?: string;
  setInitialGameMoney?: (val: string) => void;
  orderNote?: string;
  setOrderNote?: (val: string) => void;
  paymentMethod: string;
  setPaymentMethod: (val: string) => void;
  qrisImageUrl: string;
  danaNumber: string;
  danaName: string;
  paymentProof: string;
  setPaymentProof: (val: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
  setShowQrisExpand: (val: boolean) => void;
}

const compressImageFile = (file: File): Promise<string> => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDim = 600;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.6));
        } else {
          resolve(e.target?.result as string);
        }
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
};

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  onClose,
  cart,
  cartTotalPrice,
  updateCartQty,
  removeFromCart,
  gameUsername,
  setGameUsername,
  gamePassword = '',
  setGamePassword = () => {},
  initialGameMoney = '',
  setInitialGameMoney = () => {},
  orderNote = '',
  setOrderNote = () => {},
  paymentMethod,
  setPaymentMethod,
  qrisImageUrl,
  danaNumber,
  danaName,
  paymentProof,
  setPaymentProof,
  onSubmit,
  isSubmitting,
  setShowQrisExpand
}) => {
  const [copiedDana, setCopiedDana] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleCopyDana = () => {
    navigator.clipboard.writeText(danaNumber);
    setCopiedDana(true);
    setTimeout(() => setCopiedDana(false), 2000);
  };

  const hasJoki = cart.some(c => c.item.category?.toLowerCase() === 'joki');
  const formTitle = hasJoki ? "Formulir Data Akun Target Joki" : "Formulir Target Roblox Penerima Gift";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-[#111b21] border border-[#00E676]/40 rounded-2xl shadow-2xl overflow-hidden text-slate-100 my-8">
        
        {/* Modal Header */}
        <div className="bg-[#202c33] p-4 border-b border-slate-700 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-[#00E676]" />
            Keranjang Belanja & Checkout Entong Store
          </h3>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-100 text-sm font-bold px-2">✕</button>
        </div>

        <form onSubmit={onSubmit} className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          
          {/* CART ITEMS LIST */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-300">Rincian Paket Game Dalam Keranjang</label>
            {cart.length === 0 ? (
              <p className="text-xs text-slate-500 italic p-3 bg-[#202c33] rounded-xl text-center">Keranjang Anda masih kosong.</p>
            ) : (
              <div className="space-y-2">
                {cart.map(entry => (
                  <div key={entry.item.id} className="p-3 bg-[#202c33] rounded-xl border border-slate-700 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold text-[#00E676]">{entry.item.game_name}</div>
                      <div className="text-slate-200">{entry.item.package_name}</div>
                      <div className="text-emerald-400 font-semibold">Rp {(entry?.item?.price ?? 0)?.toLocaleString?.('id-ID')} / unit</div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center border border-slate-600 rounded-lg overflow-hidden bg-[#111b21]">
                        <button
                          type="button"
                          onClick={() => updateCartQty(entry.item.id, -1)}
                          className="px-2 py-1 text-slate-300 hover:bg-slate-700 font-bold"
                        >
                          -
                        </button>
                        <span className="px-2.5 text-xs font-bold text-slate-100">{entry.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(entry.item.id, 1)}
                          className="px-2 py-1 text-slate-300 hover:bg-slate-700 font-bold"
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart(entry.item.id)}
                        className="p-1.5 text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="p-3 bg-[#005C4B]/30 border border-[#00E676]/30 rounded-xl flex items-center justify-between font-bold text-xs">
                  <span>Total Biaya Pesanan:</span>
                  <span className="text-base text-emerald-400 font-mono">Rp {(cartTotalPrice ?? 0)?.toLocaleString?.('id-ID')}</span>
                </div>
              </div>
            )}
          </div>

          {/* GAME ID & ACCOUNT FORM (ROBLOX MANUAL INPUT) */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <div className="flex items-center gap-1.5 mb-1">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <label className="block text-xs font-bold text-slate-300">{formTitle}</label>
            </div>

            {/* Input Manual Username Roblox */}
            <div>
              <label className="block text-[11px] text-slate-400 mb-1 font-bold">
                Username / ID Roblox Target <span className="text-rose-400">*Wajib</span>
              </label>
              <input
                type="text"
                required
                value={gameUsername}
                onChange={e => setGameUsername(e.target.value)}
                placeholder="Contoh: Username_Roblox"
                className="w-full px-3.5 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
              />
            </div>

            {hasJoki ? (
              /* FORM KHUSUS KATEGORI JOKI */
              <>
                {/* Password Roblox with Eye Toggle */}
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 font-bold">
                    Password Roblox Target <span className="text-rose-400">*Wajib</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={gamePassword}
                      onChange={e => setGamePassword(e.target.value)}
                      placeholder="Masukkan Password Roblox Target"
                      className="w-full pl-3.5 pr-10 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      title={showPassword ? 'Sembunyikan Password' : 'Lihat Password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Uang Game Sebelum Joki */}
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 font-bold">
                    Uang Game Sebelum Joki (Awal)
                  </label>
                  <input
                    type="text"
                    value={initialGameMoney}
                    onChange={e => setInitialGameMoney(e.target.value)}
                    placeholder="Contoh: 1,500,000 Money / $500k"
                    className="w-full px-3.5 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                  />
                </div>

                {/* Peringatan Wajib Matikan Passkey / 2FA */}
                <div className="p-3 bg-amber-950/40 border border-amber-500/40 rounded-xl text-amber-300 text-[11px] space-y-1">
                  <div className="font-black flex items-center gap-1.5 text-amber-200">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>PERINGATAN WAJIB SEBELUM ORDER JOKI:</span>
                  </div>
                  <p className="leading-snug text-[10px] text-amber-300/90">
                    Mohon <strong>MATIKAN PASSKEY & 2-STEP VERIFICATION (2FA)</strong> pada akun Roblox Anda agar worker kami dapat login tanpa kendala!
                  </p>
                </div>

                {/* Catatan Worker */}
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1 font-bold">
                    Catatan Worker (Opsional)
                  </label>
                  <input
                    type="text"
                    value={orderNote}
                    onChange={e => setOrderNote(e.target.value)}
                    placeholder="Contoh: Minta simpan item / stats khusus"
                    className="w-full px-3.5 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                  />
                </div>
              </>
            ) : (
              /* FORM KHUSUS KATEGORI GIFT IN GAME */
              <div className="p-3 bg-[#005C4B]/20 border border-[#00E676]/30 rounded-xl text-[11px] text-slate-300">
                <span className="font-bold text-[#00E676] block mb-1">🎁 Pengiriman Gift In-Game</span>
                <p className="text-[10px] text-slate-400 leading-snug">
                  Item gift akan dikirimkan langsung ke username Roblox di atas via server/friend request tanpa memerlukan password akun Anda.
                </p>
              </div>
            )}
          </div>

          {/* DYNAMIC PAYMENT METHOD SELECTION (QRIS / DANA) */}
          <div className="space-y-3 pt-2 border-t border-slate-800">
            <label className="block text-xs font-bold text-slate-300">Pilih Metode Pembayaran</label>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('QRIS')}
                className={`p-3 rounded-xl border flex items-center justify-center gap-2.5 text-xs font-bold transition-all ${paymentMethod === 'QRIS' ? 'bg-[#005C4B]/40 border-[#00E676] text-white' : 'bg-[#202c33] border-slate-700 text-slate-400'}`}
              >
                <QrCode className="w-4 h-4 text-[#00E676]" />
                <span>QRIS (Barcode)</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('DANA')}
                className={`p-3 rounded-xl border flex items-center justify-center gap-2.5 text-xs font-bold transition-all ${paymentMethod === 'DANA' ? 'bg-[#005C4B]/40 border-[#00E676] text-white' : 'bg-[#202c33] border-slate-700 text-slate-400'}`}
              >
                <CreditCard className="w-4 h-4 text-blue-400" />
                <span>Transfer DANA</span>
              </button>
            </div>

            {/* QRIS PAYMENT DISPLAY */}
            {paymentMethod === 'QRIS' && (
              <div className="bg-[#202c33] p-4 rounded-2xl border border-slate-700 flex flex-col items-center space-y-3 text-center">
                <span className="text-xs font-bold text-slate-200">Scan Barcode QRIS di Bawah Ini:</span>
                <img 
                  src={qrisImageUrl || "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=300&q=80"} 
                  alt="QRIS Barcode" 
                  className="w-44 h-44 object-contain bg-white p-2 rounded-xl border border-slate-600 shadow-lg cursor-pointer"
                  onClick={() => setShowQrisExpand(true)}
                />
                <button
                  type="button"
                  onClick={() => setShowQrisExpand(true)}
                  className="text-[11px] text-[#00E676] hover:underline flex items-center gap-1 font-semibold animate-pulse"
                >
                  <Eye className="w-3.5 h-3.5" /> Perbesar / Simpan Barcode QRIS
                </button>
              </div>
            )}

            {/* DANA PAYMENT DISPLAY */}
            {paymentMethod === 'DANA' && (
              <div className="bg-[#202c33] p-4 rounded-2xl border border-slate-700 space-y-3 text-xs">
                <span className="block font-bold text-slate-200">Rincian Transfer E-Wallet DANA Admin:</span>
                <div className="p-3 bg-[#111b21] rounded-xl border border-slate-700 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Nomor DANA</span>
                    <span className="font-mono font-bold text-[#00E676] text-sm">{danaNumber}</span>
                    <span className="text-[10px] text-slate-300 block mt-0.5">A/N: {danaName}</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyDana}
                    className="px-3 py-1.5 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-bold rounded-lg text-[11px] flex items-center gap-1 shadow-md"
                  >
                    {copiedDana ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedDana ? 'Tersalin' : 'Salin'}
                  </button>
                </div>
              </div>
            )}

            {/* UPLOAD BUKTI TRANSFER */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-bold text-slate-300">
                  Upload Struk / Bukti Transfer Pembayaran <span className="text-rose-400 font-extrabold">*Wajib</span>
                </label>
                {!paymentProof && (
                  <span className="text-[10px] text-amber-400 font-bold animate-pulse">Belum Diupload</span>
                )}
              </div>
              <label className={`block w-full text-center py-3.5 px-4 bg-[#202c33] hover:bg-[#2c3e46] text-slate-200 font-bold rounded-xl text-xs cursor-pointer border ${!paymentProof ? 'border-dashed border-rose-500/80 bg-rose-950/10' : 'border-emerald-500 bg-emerald-950/20'} transition-all`}>
                <Upload className={`w-4 h-4 mx-auto mb-1 ${!paymentProof ? 'text-rose-400' : 'text-[#00E676]'}`} />
                {paymentProof ? '✓ Bukti Transfer Terupload (Klik untuk Ganti)' : 'Pilih Foto Bukti Transfer (WAJIB DILAMPIRKAN)'}
                <input
                  type="file"
                  accept="image/*"
                  required
                  className="hidden"
                  onChange={async e => {
                    const file = e.target.files?.[0];
                    if (file) {
                      try {
                        const compressed = await compressImageFile(file);
                        setPaymentProof(compressed);
                      } catch (err) {
                        console.error('Error compressing image:', err);
                        const reader = new FileReader();
                        reader.onloadend = () => {
                          setPaymentProof(reader.result as string);
                        };
                        reader.readAsDataURL(file);
                      }
                    }
                  }}
                />
              </label>

              {paymentProof && (
                <div className="mt-2 text-center">
                  <img src={paymentProof} alt="Bukti Transfer" className="h-24 mx-auto rounded-lg border border-slate-700 shadow" />
                </div>
              )}
            </div>
          </div>

          {/* ACTION BUTTONS */}
          <div className="flex gap-3 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 bg-[#202c33] hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !gameUsername.trim() || !paymentProof || (hasJoki && !gamePassword.trim())}
              className={`flex-1 py-3 font-black rounded-xl text-xs shadow-lg transition-all flex items-center justify-center gap-1.5 ${
                (isSubmitting || !gameUsername.trim() || !paymentProof || (hasJoki && !gamePassword.trim()))
                  ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50 shadow-none'
                  : 'bg-[#00E676] hover:bg-[#00c853] text-[#111b21] shadow-[#00E676]/20 cursor-pointer active:scale-95'
              }`}
            >
              {isSubmitting 
                ? 'Sedang Memproses...'
                : !gameUsername.trim() 
                  ? '⚠️ Isi Username Roblox Target' 
                  : (hasJoki && !gamePassword.trim())
                    ? '⚠️ Isi Password Roblox'
                    : !paymentProof 
                      ? '⚠️ Upload Bukti Bayar Dulu'
                      : `✓ Konfirmasi & Bayar (Rp ${(cartTotalPrice ?? 0)?.toLocaleString?.('id-ID')})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
