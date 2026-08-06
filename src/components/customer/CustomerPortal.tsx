import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useApp, formatDate, formatChatTime } from '../../context/AppContext';
import { GameOrder, OrderStatus, GameItem, ChatMessage, resolveChatRoomId, CartEntry } from '../../types';
import { collection, query, orderBy, onSnapshot, limit, where, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { 
  LogOut, ShoppingBag, MessageSquare, Clock, CheckCircle2, AlertCircle, 
  Send, Plus, Gamepad2, ArrowRight, Copy, Check, ShoppingCart, Trash2,
  QrCode, CreditCard, Upload, Eye, X, RefreshCw, FileText, Paperclip, Video, Image, Bell, User,
  Star, ThumbsUp, ShieldCheck
} from 'lucide-react';
import { compressImage, compressVideo } from '../../lib/mediaUtils';
import { CustomerChat } from './CustomerChat';
import { Catalog } from './Catalog';
import { ReviewsSection } from './ReviewsSection';
import { CheckoutModal } from '../checkout/CheckoutModal';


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
      img.onerror = () => resolve(e.target?.result as string);
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
};

const renderMessageText = (text: string) => {
  if (!text) return null;
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const tokens = text.split(urlRegex);
  return tokens.map((token, idx) => {
    if (token.match(urlRegex)) {
      return (
        <a
          key={idx}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className="text-cyan-300 underline hover:text-cyan-200 break-all font-medium inline-flex items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {token}
        </a>
      );
    }
    return <span key={idx}>{token}</span>;
  });
};

export const CustomerPortal: React.FC = () => {
  const { 
    currentUser, logout, orders, items, createOrder, chats, activeMessages, selectedChatId, setSelectedChatId, sendMessage, markChatAsRead,
    customerMainRoomId,
    adminStatus, qrisImageUrl, danaNumber, danaName, storeAvatarUrl,
    isUserMuted, getMuteRemainingSeconds, muteUser,
    isStoreClosed, storeClosedNoticeText, storeOpenHour
  } = useApp();
  
  
  
  const [gameUsername, setGameUsername] = useState('');
  const [gamePassword, setGamePassword] = useState('');
  const [initialGameMoney, setInitialGameMoney] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [paymentProof, setPaymentProof] = useState('');
  const [copiedDana, setCopiedDana] = useState(false);
  const [viewingProofOrder, setViewingProofOrder] = useState<any>(null);
  const [showQrisExpand, setShowQrisExpand] = useState(false);
  const [expandedMediaUrl, setExpandedMediaUrl] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'profile' | 'chat' | 'catalog' | 'tracking' | 'testimoni'>('profile');
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [showCheckoutModal, setShowCheckoutModal] = useState(false);
  const [msgInput, setMsgInput] = useState('');
  
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderSuccessNotice, setOrderSuccessNotice] = useState(false);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);

  // Auto-populate gameUsername with verified Roblox username from cart upon opening checkout
  useEffect(() => {
    if (showCheckoutModal && cart.length > 0) {
      const primaryItem = cart.find(c => c.item.robloxUsername);
      if (primaryItem) {
        setGameUsername(primaryItem.item.robloxUsername || '');
      } else {
        setGameUsername('');
      }
    }
  }, [showCheckoutModal, cart]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // States for submitting a review
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewOrder, setReviewOrder] = useState<GameOrder | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrder || !currentUser) return;
    if (!reviewComment.trim()) {
      alert("Silakan masukkan komentar ulasan Anda!");
      return;
    }

    setIsSubmittingReview(true);
    try {
      const { collection, addDoc } = await import('firebase/firestore');

      // Sensor nama otomatis: Sandi -> S***i
      const censorName = (name: string): string => {
        if (!name) return 'Pelanggan';
        const trimmed = name.trim();
        if (trimmed.length <= 2) {
          return trimmed[0] + '*';
        }
        const first = trimmed[0];
        const last = trimmed[trimmed.length - 1];
        const starsCount = Math.max(3, trimmed.length - 2);
        const stars = '*'.repeat(starsCount);
        return first + stars + last;
      };

      const censored = censorName(currentUser.name);

      const newReview = {
        userId: currentUser.id,
        userName: censored,
        rating: reviewRating,
        comment: reviewComment.trim(),
        productName: reviewOrder.package_name,
        gameTitle: reviewOrder.game_name,
        catalogId: reviewOrder.catalogId || '',
        createdAt: new Date().toISOString(),
        helpfulCount: 0
      };

      await addDoc(collection(db, 'reviews'), newReview);
      
      alert("Terima kasih! Ulasan Anda berhasil dikirim secara realtime.");
      setShowReviewModal(false);
      setReviewOrder(null);
      setReviewComment('');
      setReviewRating(5);
    } catch (err: any) {
      console.error("Gagal mengirim ulasan:", err);
      alert(`Gagal mengirim ulasan: ${err.message || 'Terjadi kesalahan'}`);
    } finally {
      setIsSubmittingReview(false);
    }
  };

  
  const formatCountdown = (seconds: number): string => {
    if (seconds <= 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const scrollToBottom = () => {
    setTimeout(() => {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };
  
  useEffect(() => {
    if (activeTab === 'chat') scrollToBottom();
  }, [activeTab, activeMessages]);

  useEffect(() => {
    if (customerMainRoomId) {
      setSelectedChatId(customerMainRoomId);
    } else {
      setSelectedChatId(null);
    }
  }, [customerMainRoomId, setSelectedChatId]);



  const myOrders = useMemo(() => orders.filter(o => o.customer_id === currentUser?.id), [orders, currentUser?.id]);
  
  const handleAddToCart = (item: GameItem) => {
    setCart(prev => {
      const exist = prev.find(c => c.item.id === item.id && c.item.robloxUsername === item.robloxUsername);
      if (exist) {
        if (item.robloxUsername) {
          alert(`⚠️ Username Roblox @${item.robloxUsername} sudah ada di keranjang untuk paket ini!`);
          return prev;
        }
        return prev.map(c => (c.item.id === item.id && c.item.robloxUsername === item.robloxUsername) ? { ...c, qty: c.qty + 1 } : c);
      }
      return [...prev, { item, qty: 1 }];
    });
  };

  

  
  const [showNotifBanner, setShowNotifBanner] = useState(true);

  const handleEnableNotifications = async () => {
    if (!('Notification' in window)) return;
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        setShowNotifBanner(false);
        console.log('Notifikasi berhasil diaktifkan.');
      } else {
        console.warn('Notifikasi ditolak oleh pengguna.');
      }
    } catch (error) {
      console.warn('Error saat meminta izin notifikasi:', error);
    }
  };

  const customerKey = currentUser?.id || currentUser?.phone || 'customer-session';
  const isMutedCurrently = isUserMuted(customerKey);

  // Anti-spam state
  const [recentSentTimestamps, setRecentSentTimestamps] = useState<number[]>([]);
  const [showSpamWarning, setShowSpamWarning] = useState<boolean>(false);
  const [muteCountdown, setMuteCountdown] = useState<number>(0);

  // Live countdown timer when muted
  

  // Active chat messages for selected order with rigorous deduplication
  
  // PILAR 1: CENTRALIZED STATE - Use activeMessages from AppContext directly
  const currentOrderChats = useMemo(() => {
    return activeMessages || [];
  }, [activeMessages]);


  // Auto mark chats as read & auto scroll to bottom when in chat tab
  useEffect(() => {
    if (activeTab === 'chat' && customerMainRoomId) {
      markChatAsRead(customerMainRoomId, 'CUSTOMER');
      scrollToBottom();
    }
  }, [activeTab, customerMainRoomId, activeMessages.length]);

  const processMediaFile = async (file: File) => {
    if (!file || !customerMainRoomId) return;

    setIsUploadingMedia(true);
    try {
      if (file.type.startsWith('image/')) {
        const compressedUrl = await compressImage(file, 800, 0.7);
        await sendMessage(customerMainRoomId, '', compressedUrl, 'IMAGE');
      } else if (file.type.startsWith('video/')) {
        const compressedUrl = await compressVideo(file);
        await sendMessage(customerMainRoomId, '', compressedUrl, 'VIDEO');
      } else {
        alert('Format file tidak didukung. Harap pilih foto atau video.');
      }
    } catch (err: any) {
      alert(err?.message || 'Gagal memproses file media.');
    } finally {
      setIsUploadingMedia(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processMediaFile(file);
  };

  const handlePasteImage = (e: React.ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          processMediaFile(file);
          break;
        }
      }
    }
  };

  // Cart helper functions
  const addToCart = (item: GameItem) => {
    if (item.is_closed) {
      alert('Produk tidak tersedia, tunggu admin open order lagi');
      return;
    }
    setCart(prev => {
      const existing = prev.find(c => c.item.id === item.id && c.item.robloxUsername === item.robloxUsername);
      if (existing) {
        if (item.robloxUsername) {
          alert(`⚠️ Username Roblox @${item.robloxUsername} sudah ada di keranjang untuk paket ini!`);
          return prev;
        }
        return prev.map(c => (c.item.id === item.id && c.item.robloxUsername === item.robloxUsername) ? { ...c, qty: c.qty + 1 } : c);
      }
      return [...prev, { item, qty: 1 }];
    });
  };

  const updateCartQty = (itemId: string, delta: number) => {
    setCart(prev => prev.map(c => {
      if (c.item.id === itemId) {
        const newQty = c.qty + delta;
        return newQty > 0 ? { ...c, qty: newQty } : null;
      }
      return c;
    }).filter(Boolean) as CartEntry[]);
  };

  const removeFromCart = (itemId: string) => {
    setCart(prev => prev.filter(c => c.item.id !== itemId));
  };

  const cartTotalItems = cart.reduce((acc, c) => acc + c.qty, 0);
  const cartTotalPrice = cart.reduce((acc, c) => acc + (c.item.price * c.qty), 0);

  useEffect(() => {
    if (customerMainRoomId) {
      markChatAsRead(customerMainRoomId, 'CUSTOMER');
    }
  }, [customerMainRoomId, chats.length]);

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (cart.length === 0) {
      alert('Keranjang belanja Anda masih kosong.');
      return;
    }

    if (!paymentProof || !paymentProof.trim()) {
      alert('Wajib mengunggah screenshot / foto bukti transfer pembayaran sebelum melanjutkan!');
      return;
    }

    const activeCustomerId = currentUser ? currentUser.id : (customerMainRoomId || `guest_${Date.now()}`);
    const activeCustomerName = currentUser ? (currentUser.name || currentUser.username || currentUser.email || 'Customer') : `Guest_${activeCustomerId.slice(-6)}`;

    try {
      setIsSubmitting(true);
      
      // Group all items in cart into 1 single order
      let combinedGameName = cart[0].item.game_name;
      const allSameGame = cart.every(c => c.item.game_name === cart[0].item.game_name);
      if (!allSameGame) {
        combinedGameName = 'Grup Multi-Game';
      }

      const combinedPackageName = cart.length === 1
        ? `${cart[0].item.package_name} (x${cart[0].qty})`
        : `Grup Paket (${cart.length} Item: ${cart.map(c => `${c.item.package_name} x${c.qty}`).join(', ')})`;

      const itemBreakdown = cart.map(c => `- ${c.item.game_name} (${c.item.package_name}) x${c.qty} = Rp ${((c.item.price ?? 0) * c.qty)?.toLocaleString?.('id-ID')}`).join('\n');
      const combinedNote = cart.length === 1
        ? orderNote
        : `[Rincian ${cart.length} Item Dalam 1 Order Group]:\n${itemBreakdown}${orderNote ? `\n\nCatatan Tambahan: ${orderNote}` : ''}`;

      const orderCatalogId = cart[0]?.item?.id?.includes('__') ? cart[0].item.id.split('__')[0] : (cart[0]?.item?.id || '');

      // Extract all Roblox usernames and profiles
      const rUsername = gameUsername ? gameUsername.trim() : '';
      const rDisplayName = rUsername || 'User Roblox';
      const rAvatarUrl = 'https://tr.rbxcdn.com/30df8184051d367a8644f8d77a561111/150/150/AvatarHeadshot/Png';

      const robloxUsernames = [rUsername];
      const robloxProfiles = [] as any[];

      const hasJoki = cart.some(c => c.item.category?.toLowerCase() === 'joki');
      const jPassword = hasJoki ? gamePassword : '';
      const wNote = hasJoki ? orderNote : '';

      const generatedOrderId = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
      
      const newOrderId = await createOrder({
        customer_id: activeCustomerId,
        customer_name: activeCustomerName,
        customer_phone: currentUser?.phone || '081234567890',
        game_name: combinedGameName,
        package_name: combinedPackageName,
        price: cartTotalPrice,
        status: 'NEW',
        game_username: rUsername,
        game_password: jPassword,
        login_method: hasJoki ? 'Roblox Login' : 'Direct Gift',
        note: combinedNote,
        payment_method: paymentMethod,
        payment_proof: paymentProof,
        catalogId: orderCatalogId,
        roblox_usernames: robloxUsernames,
        roblox_profiles: robloxProfiles,
        robloxUsername: rUsername,
        robloxDisplayName: rDisplayName,
        robloxAvatarUrl: rAvatarUrl,
        jokiPassword: jPassword,
        workerNote: wNote,
        initialGameMoney: hasJoki ? initialGameMoney : '',
        // New explicit fields requested by user
        customerId: activeCustomerId,
        customerName: activeCustomerName,
        packageName: combinedPackageName,
        totalPrice: cartTotalPrice,
        paymentMethod: paymentMethod,
        proofOfPayment: paymentProof,
        paymentStatus: 'PENDING_VERIFICATION',
        orderStatus: 'NEW',
        orderId: generatedOrderId,
      });

      // DOUBLE WRITE TO FIRESTORE 'orders' AS REQUESTED
      try {
        const { setDoc, doc, collection, serverTimestamp } = await import('firebase/firestore');
        const orderPayload = {
          orderId: generatedOrderId,
          customerId: activeCustomerId,
          customerName: activeCustomerName,
          robloxUsername: rUsername,
          robloxPassword: jPassword || '',
          uangSebelumJoki: hasJoki ? initialGameMoney : '',
          packageName: combinedPackageName,
          gameName: combinedGameName,
          totalPrice: cartTotalPrice,
          paymentMethod: paymentMethod,
          proofOfPayment: paymentProof || '', 
          paymentStatus: 'PENDING_VERIFICATION',
          orderStatus: 'NEW',
          catatanWorker: combinedNote || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };
        await setDoc(doc(db, 'orders', generatedOrderId), orderPayload);
      } catch (err) {
        console.error('Error double write to orders:', err);
      }

      // PILAR 3: AUTOMATED CHECKOUT SYSTEM MESSAGE DISPATCH
      const customerRoomId = activeCustomerId.startsWith('guest_') ? activeCustomerId : `room_${activeCustomerId}`;
      const orderMessageText = `*Form Gamepass / Joki Order*\nPaket: ${combinedPackageName}\nUsername Target: ${rUsername}\nTotal: Rp ${cartTotalPrice.toLocaleString('id-ID')}\nStatus: Menunggu Verifikasi Pembayaran`;
      
      try {
        const { setDoc, doc, collection, serverTimestamp } = await import('firebase/firestore');
        const msgRef = doc(collection(db, 'chats', customerRoomId, 'messages'));
        await setDoc(msgRef, {
          id: msgRef.id,
          text: orderMessageText,
          message: orderMessageText,
          senderRole: 'system',
          sender_role: 'system',
          senderName: 'SYSTEM ORDER',
          sender_name: 'SYSTEM ORDER',
          sender_id: 'system',
          createdAt: serverTimestamp(),
          created: new Date().toISOString(),
          isSystem: true,
          is_system: true,
          orderId: newOrderId,
          order_id: newOrderId
        });

        await setDoc(doc(db, 'chats', customerRoomId), {
          updatedAt: serverTimestamp(),
          lastMessage: { message: `[PESANAN BARU] #${newOrderId}`, created: new Date().toISOString() },
          customerName: activeCustomerName
        }, { merge: true });
      } catch (sysMsgErr) {
        console.error('Error sending automated checkout chat message:', sysMsgErr);
      }

      setCart([]);
      setShowCheckoutModal(false);
      setGameUsername('');
      setGamePassword('');
      setOrderNote('');
      setPaymentProof('');
      setOrderSuccessNotice(true);
      setActiveTab('tracking');

      setTimeout(() => setOrderSuccessNotice(false), 5000);
    } catch (err) {
      console.error('Error creating order:', err);
      alert('Terjadi kendala saat memproses pesanan. Silakan coba beberapa saat lagi.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerMainRoomId || !msgInput.trim()) return;

    if (isMutedCurrently) {
      alert(`Akun Anda sedang di-mute selama 15 menit karena melakukan spam. Tersisa: ${formatCountdown(muteCountdown)}.`);
      return;
    }

    const now = Date.now();
    // Window time: 2 minutes (120,000 ms)
    const windowMs = 120000;
    const filtered = [...recentSentTimestamps, now].filter(t => now - t <= windowMs);
    setRecentSentTimestamps(filtered);

    // Anti-Spam threshold checks
    if (filtered.length >= 12) {
      // Sent >= 12 chats in 2 minutes (7 chats initial + 5 more chats during spam)
      muteUser(customerKey, 15);
      setShowSpamWarning(false);
      setRecentSentTimestamps([]);
      setMsgInput('');
      alert(`⚠️ SPAM TERDETEKSI! Anda mengirim ${filtered.length} pesan dalam kurun waktu kurang dari 2 menit.\n\nAkun Anda OTOMATIS DI-MUTE selama 15 menit.`);
      return;
    } else if (filtered.length >= 7) {
      // 7 chats threshold reached in 2 minutes
      setShowSpamWarning(true);
    }

    try {
      await sendMessage(customerMainRoomId, msgInput.trim());
      setMsgInput('');
    } catch (err: any) {
      alert("Gagal mengirim pesan: " + (err.message || 'Silakan coba lagi.'));
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedDana(true);
    setTimeout(() => setCopiedDana(false), 2000);
  };

  const getStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'BOOKING':
        return <span className="px-2.5 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full text-xs font-semibold flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> Booking / Menunggu</span>;
      case 'ANTRIAN_LOGIN':
        return <span className="px-2.5 py-1 bg-blue-500/20 text-blue-300 border border-blue-500/40 rounded-full text-xs font-semibold flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> Antrian Login</span>;
      case 'PROSES_WORKER':
        return <span className="px-2.5 py-1 bg-emerald-500/20 text-[#00E676] border border-[#00E676]/40 rounded-full text-xs font-semibold flex items-center gap-1.5 animate-pulse"><Gamepad2 className="w-3.5 h-3.5" /> Sedang Dikerjakan</span>;
      case 'BUTUH_LOGIN_ULANG':
        return <span className="px-2.5 py-1 bg-rose-500/20 text-rose-300 border border-rose-500/40 rounded-full text-xs font-semibold flex items-center gap-1.5"><AlertCircle className="w-3.5 h-3.5 text-rose-400" /> Butuh Login Ulang (OTP)</span>;
      case 'SELESAI':
        return <span className="px-2.5 py-1 bg-emerald-600/20 text-emerald-400 border border-emerald-500/40 rounded-full text-xs font-semibold flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5" /> Selesai</span>;
      default:
        return <span className="px-2.5 py-1 bg-slate-700 text-slate-300 rounded-full text-xs">{status}</span>;
    }
  };

  const currentTab = activeTab as string;
  if (currentTab === 'chat') {
    return (
      <CustomerChat 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        cartTotalItems={cartTotalItems} 
      />
    );
  }

  return (
    <div className="h-[100dvh] bg-[#0b141a] text-slate-100 flex flex-col font-sans overflow-hidden">
      
      {/* Web Notification Banner when logged in */}
      {showNotifBanner && currentUser && typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && (
        <>
          {/* Desktop Notification Banner */}
          <div className="hidden md:flex bg-gradient-to-r from-emerald-950 via-[#111b21] to-teal-950 border-b border-[#00E676]/30 px-5 py-3 items-center justify-between gap-4 text-xs z-40 shadow-xl">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#005C4B]/60 border border-[#00E676]/40 flex items-center justify-center text-[#00E676] text-lg shrink-0">
                🔔
              </div>
              <div className="min-w-0">
                <span className="font-extrabold text-slate-100 text-sm block">Aktifkan Notifikasi Web Real-Time</span>
                <span className="text-xs text-slate-400 block truncate">Dapatkan pemberitahuan instan saat status pesanan joki berubah atau admin membalas pesan Anda di browser ini.</span>
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="px-4 py-2 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-black rounded-xl text-xs shadow-md transition-transform active:scale-95"
              >
                Aktifkan Sekarang
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNotifBanner(false);
                  try {
                    sessionStorage.setItem('entong_notif_dismissed_session', 'true');
                  } catch {}
                }}
                className="px-3 py-2 bg-[#202c33] hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs border border-slate-700 transition-all"
              >
                Nanti
              </button>
            </div>
          </div>

          {/* Mobile Notification Banner (Small & Simple) */}
          <div className="flex md:hidden bg-[#182229] border-b border-emerald-500/30 px-3 py-2 items-center justify-between gap-2 text-xs z-45 shadow-md">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-base shrink-0">🔔</span>
              <span className="font-bold text-slate-200 text-xs truncate">Aktifkan Notifikasi Status Order</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleEnableNotifications}
                className="px-2.5 py-1 bg-[#00E676] text-[#111b21] font-black rounded-lg text-[11px]"
              >
                Aktifkan
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNotifBanner(false);
                  try {
                    sessionStorage.setItem('entong_notif_dismissed_session', 'true');
                  } catch {}
                }}
                className="px-2 py-1 bg-[#202c33] text-slate-300 font-bold rounded-lg text-[11px] border border-slate-700"
              >
                Nanti
              </button>
            </div>
          </div>
        </>
      )}
      
      {/* Top Header */}
      <header className="bg-[#111b21] border-b border-slate-800 px-3 py-2 sticky top-0 z-30 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative shrink-0">
            {storeAvatarUrl ? (
              <img src={storeAvatarUrl} alt="Store Profile" className="w-9 h-9 rounded-full object-cover border border-[#00E676]/60 shadow" />
            ) : (
              <div className="w-9 h-9 rounded-full bg-[#005C4B]/80 border border-[#00E676]/60 flex items-center justify-center text-[#00E676] font-black text-xs shadow">
                ES
              </div>
            )}
            <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#111b21] ${adminStatus === 'ONLINE' ? 'bg-[#00E676] animate-pulse' : 'bg-amber-400'}`} />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 leading-tight">
              <h1 className="text-xs font-bold text-slate-100 truncate">
                Entong Store
              </h1>
              <span className={`px-1.5 py-0.2 rounded text-[9px] font-extrabold shrink-0 ${
                adminStatus === 'ONLINE' ? 'bg-[#00E676]/20 text-[#00E676] border border-[#00E676]/40' : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
              }`}>
                {adminStatus === 'ONLINE' ? 'Online' : 'Offline'}
              </span>
            </div>
            <p className="text-[10px] text-emerald-400 font-medium truncate">Ready Melayani</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleEnableNotifications}
            className="p-2 bg-[#202c33] hover:bg-[#005C4B]/40 text-[#00E676] border border-[#00E676]/40 rounded-xl transition-all shadow active:scale-95 shrink-0 flex items-center justify-center relative"
            title="Aktifkan / Tes Notifikasi Web"
            aria-label="Notifikasi"
          >
            <Bell className="w-4 h-4 text-[#00E676]" />
            {typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'granted' && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full animate-ping" />
            )}
          </button>

          {cartTotalItems > 0 && (
            <button
              onClick={() => setShowCheckoutModal(true)}
              className="relative p-2 bg-[#005C4B] hover:bg-[#004d40] text-white rounded-xl text-xs font-bold flex items-center gap-1 border border-[#00E676]/40 shadow transition-all"
              title="Keranjang"
            >
              <ShoppingCart className="w-3.5 h-3.5 text-[#00E676]" />
              <span className="w-4 h-4 rounded-full bg-[#00E676] text-[#111b21] text-[9px] font-black flex items-center justify-center">
                {cartTotalItems}
              </span>
            </button>
          )}

          <button
            onClick={logout}
            className="p-2 bg-[#202c33] hover:bg-red-500/20 text-slate-300 hover:text-red-400 border border-slate-700 hover:border-red-500/40 rounded-xl transition-all shadow active:scale-95 shrink-0 flex items-center justify-center"
            title="Logout / Keluar"
            aria-label="Logout"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Store Status / Pengumuman Banner (Hides automatically when store is OPEN and message is empty) */}
      {(isStoreClosed || Boolean(storeClosedNoticeText && storeClosedNoticeText.trim().length > 0)) && (
        <div className="w-full px-3 py-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 shadow-md relative z-30 transition-all shrink-0 bg-[#032217] border-b border-[#00E676]/40 text-[#00E676]">
          <Clock className="w-4 h-4 shrink-0 text-[#00E676] animate-pulse" />
          <span className="text-center tracking-wide font-medium">
            {storeClosedNoticeText?.trim() || `⏰ Toko sedang tutup. Buka kembali pukul ${String(storeOpenHour || 9).padStart(2, '0')}:00 WIB`}
          </span>
        </div>
      )}

      {/* Navigation Tabs (HIDDEN ON MOBILE, ONLY VISIBLE ON DESKTOP) */}
      <div className="bg-[#111b21] border-b border-slate-800 px-4 hidden md:flex gap-6 text-sm font-semibold">
        <button
          onClick={() => setActiveTab('tracking')}
          className={`py-3 border-b-2 transition-all flex items-center gap-2 ${activeTab === 'tracking' ? 'border-[#00E676] text-[#00E676]' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
        >
          <Clock className="w-4 h-4" /> Live Tracking Pesanan ({myOrders.length})
        </button>
        <button
          onClick={() => setActiveTab('catalog')}
          className={`py-3 border-b-2 transition-all flex items-center gap-2 ${activeTab === 'catalog' ? 'border-[#00E676] text-[#00E676]' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
        >
          <ShoppingBag className="w-4 h-4" /> Katalog
          {cartTotalItems > 0 && (
            <span className="px-1.5 py-0.5 bg-[#00E676] text-[#111b21] text-[10px] font-black rounded-full">
              {cartTotalItems}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('testimoni')}
          className={`py-3 border-b-2 transition-all flex items-center gap-2 ${activeTab === 'testimoni' ? 'border-[#00E676] text-[#00E676]' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
        >
          <Star className="w-4 h-4" /> Testimoni
        </button>
        <button
          onClick={() => {
            
            setActiveTab('chat');
          }}
          className={`py-3 border-b-2 transition-all flex items-center gap-2 ${activeTab === 'chat' ? 'border-[#00E676] text-[#00E676]' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
        >
          <MessageSquare className="w-4 h-4" /> Chat Admin
        </button>
        <button
          onClick={() => setActiveTab('profile')}
          className={`md:hidden py-3 border-b-2 transition-all flex items-center gap-2 ${activeTab === 'profile' ? 'border-[#00E676] text-[#00E676]' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
        >
          <User className="w-4 h-4" /> Profil
        </button>
      </div>

      {/* Main Container */}
      <main className={`flex-1 w-full mx-auto min-h-0 relative ${activeTab === 'chat' ? 'flex flex-col p-0' : 'max-w-4xl p-4 md:p-6 pb-24 overflow-y-auto'}`}>
        
        {/* Success Toast Notice */}
        {orderSuccessNotice && (
          <div className="mb-4 p-4 bg-[#005C4B] border border-[#00E676] rounded-2xl text-white text-xs font-semibold flex items-center justify-between shadow-xl animate-bounce">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#00E676]" />
              <span>Pesanan Joki Anda berhasil dibuat! Tim Admin & Worker Entong Store siap memproses.</span>
            </div>
            <button onClick={() => setOrderSuccessNotice(false)} className="text-white font-bold p-1">✕</button>
          </div>
        )}

        {/* 1. TRACKING & PROFIL TAB */}
        {(activeTab === 'profile' || activeTab === 'tracking') && (
          <div className="space-y-6">
            {/* LAYOUT GRID RESPONSIF: HEADER PROFIL DI KIRI/ATAS, RIWAYAT PESANAN DI KANAN/BAWAH */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              {/* KARTU PROFIL PELANGGAN (HEADER PROFIL) & TOMBOL BANTUAN */}
              <div className="lg:col-span-1 space-y-4">
                <div className="bg-[#111b21] border border-slate-800 rounded-2xl p-5 text-slate-100 space-y-4 shadow-xl">
                  <div className="flex items-center gap-4 border-b border-slate-800 pb-4">
                    <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-[#00E676] to-[#005C4B] flex items-center justify-center text-xl font-black text-[#111b21] shadow-lg shrink-0">
                      {currentUser?.name ? currentUser.name.slice(0, 2).toUpperCase() : 'CU'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h2 className="text-base font-bold text-white truncate">{currentUser?.name || 'Customer Entong'}</h2>
                      <p className="text-xs text-emerald-400 font-medium truncate">{currentUser?.email || 'customer@entongstore.com'}</p>
                      <span className="inline-block mt-1 px-2.5 py-0.5 bg-[#00E676]/20 border border-[#00E676]/40 rounded-md text-[10px] font-extrabold text-[#00E676]">
                        Akun Verified Pelanggan
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2.5 text-xs text-slate-300">
                    <div className="flex justify-between items-center py-1 border-b border-slate-800/60">
                      <span className="text-slate-400">ID Pelanggan</span>
                      <span className="font-mono text-emerald-400 font-bold">#{currentUser?.id || 'CUST-001'}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-800/60">
                      <span className="text-slate-400">No. HP / WhatsApp</span>
                      <span className="font-medium text-slate-200">{currentUser?.phone || '-'}</span>
                    </div>
                    <div className="flex justify-between items-center py-1 border-b border-slate-800/60">
                      <span className="text-slate-400">Total Pesanan</span>
                      <span className="font-bold text-white">{myOrders.length} Order</span>
                    </div>
                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-400">Status Akun</span>
                      <span className="text-[#00E676] font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Aktif
                      </span>
                    </div>
                  </div>

                  {/* PILAR 4: TOMBOL BANTUAN EKSKLUSIF */}
                  <div className="pt-3 border-t border-slate-800/80 flex flex-col items-start gap-2">
                    <span className="text-[11px] font-semibold text-slate-400">Butuh Bantuan Kendala Akun?</span>
                    <a
                      href="https://www.sientong.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full sm:w-fit inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-[#032217] hover:bg-[#005C4B]/40 text-[#00E676] border border-[#00E676]/50 rounded-xl text-xs font-extrabold transition-all shadow-md active:scale-95 group"
                    >
                      <img src="https://upload.wikimedia.org/wikipedia/commons/6/6b/WhatsApp.svg" alt="WA" className="w-4 h-4 group-hover:scale-110 transition-transform" />
                      Hubungi CS Sientong
                    </a>
                  </div>

                  <button
                    onClick={logout}
                    className="w-full mt-2 py-2.5 px-4 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all"
                  >
                    <LogOut className="w-4 h-4" /> Keluar Sesi Akun
                  </button>
                </div>
              </div>

              {/* DAFTAR RIWAYAT PESANAN (KOLOM KANAN / BAWAH) */}
              <div className="lg:col-span-2 space-y-4">
                <div className="bg-[#111b21] p-4 rounded-2xl border border-slate-800 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-100">Status Live Joki Game Anda</h2>
                    <p className="text-xs text-slate-400">Pantau proses pengerjaan akun secara real-time dari worker profesional Entong Store.</p>
                  </div>
                  <button
                    onClick={() => setActiveTab('catalog')}
                    className="px-4 py-2 bg-[#00E676] text-[#111b21] rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md shadow-[#00E676]/20"
                  >
                    <Plus className="w-4 h-4" /> Order Paket
                  </button>
                </div>

              {myOrders.length === 0 ? (
                <div className="text-center py-16 bg-[#111b21] rounded-2xl border border-slate-800 p-8">
                  <Gamepad2 className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                  <h3 className="text-base font-bold text-slate-300">Belum Ada Pesanan Joki</h3>
                  <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">Silakan pilih paket joki game favorit Anda di menu katalog dan mulai order sekarang juga!</p>
                  <button
                    onClick={() => setActiveTab('catalog')}
                    className="mt-5 px-5 py-2.5 bg-[#00E676] text-[#111b21] font-bold rounded-xl text-xs shadow-lg shadow-[#00E676]/20"
                  >
                    Buka Katalog
                  </button>
                </div>
              ) : (
                <div className="grid gap-4">
                  {myOrders.map(order => (
                    <div key={order.id} className="bg-[#111b21] border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-32 h-32 bg-[#00E676]/5 rounded-bl-full pointer-events-none" />
                      
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-800">
                        <div>
                          <span className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">ID: #{order.id}</span>
                          <h3 className="text-lg font-bold text-slate-100 mt-0.5">{order.game_name} - <span className="text-[#00E676]">{order.package_name}</span></h3>
                        </div>
                        <div>{getStatusBadge(order.status)}</div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-4 bg-[#202c33]/40 p-3 rounded-xl border border-slate-800/80">
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase">Harga</span>
                          <span className="font-bold text-emerald-400 text-sm">Rp {(order?.price ?? 0)?.toLocaleString?.('id-ID')}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase">Login Akun</span>
                          <span className="font-semibold text-slate-200">{order?.login_method || 'Password'}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase">Worker Bertugas</span>
                          <span className="font-semibold text-slate-200">{order?.worker_name || 'Menunggu Penugasan'}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 block text-[10px] uppercase">Metode Bayar</span>
                          <span className="text-slate-300 font-semibold uppercase">{order?.payment_method || 'QRIS'}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60">
                        <div className="text-[11px] text-slate-500">
                          Dibuat: {order?.created ? new Date(order.created)?.toLocaleString?.('id-ID') : '-'}
                        </div>

                        <div className="flex items-center gap-2">
                          {/* FITUR BUKTI TRANSFER PADA RIWAYAT ORDERAN */}
                          {order.payment_proof ? (
                            <button
                              onClick={() => setViewingProofOrder(order)}
                              className="px-3 py-1.5 bg-[#202c33] hover:bg-slate-700 text-[#00E676] font-bold rounded-xl text-xs flex items-center gap-1.5 border border-[#00E676]/30 transition-all"
                            >
                              <FileText className="w-3.5 h-3.5" /> Lihat Bukti Transfer
                            </button>
                          ) : (
                            <span className="px-2.5 py-1 bg-slate-800 text-slate-400 rounded-lg text-[11px]">
                              Belum Ada Bukti
                            </span>
                          )}

                          {order.status === 'SELESAI' && (
                            <button
                              onClick={() => {
                                setReviewOrder(order);
                                setReviewRating(5);
                                setReviewComment('');
                                setShowReviewModal(true);
                              }}
                              className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-[#111b21] font-extrabold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md active:scale-95"
                            >
                              <Star className="w-3.5 h-3.5 fill-[#111b21]" /> Beri Ulasan
                            </button>
                          )}

                          <button
                            onClick={() => {
                              setActiveTab('chat');
                            }}
                            className="px-3.5 py-1.5 bg-[#005C4B] hover:bg-[#004d40] text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-md transition-all"
                          >
                            <MessageSquare className="w-3.5 h-3.5" /> Chat Admin
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {/* 2. CATALOG TAB */}
        {activeTab === 'catalog' && (
          <div className="space-y-4 pb-16 overflow-y-auto px-4 py-2">
            <Catalog 
              onAddToCart={addToCart} 
              cart={cart} 
              onViewCart={() => setShowCheckoutModal(true)} 
            />
          </div>
        )}

        {/* TESTIMONI TAB */}
        {activeTab === 'testimoni' && (
          <div className="space-y-4 pb-16 overflow-y-auto px-4 py-2">
            <ReviewsSection />
          </div>
        )}

        {/* 3. CHAT TAB (SEAMLESS FULL-WIDTH OPTIMIZED FOR MOBILE) */}
        {activeTab === 'chat' && customerMainRoomId && (
          <div className="flex-1 flex flex-col bg-[#0b141a] w-full min-h-0">
            {/* CHAT MESSAGES BODY (Full-Height & Seamless) */}
            <div 
              className="flex-1 p-3.5 overflow-y-auto space-y-3 bg-[#0b141a] scroll-smooth relative z-0" 
              style={{ backgroundImage: 'radial-gradient(circle, #202c33 1px, transparent 1px)', backgroundSize: '24px 24px' }}
            >
              <div className="text-center my-1">
                <span className="px-3 py-1 bg-[#182229] text-slate-400 text-[10px] rounded-lg border border-slate-700/60 shadow-sm inline-block">
                  Pesan terenkripsi khusus Admin
                </span>
              </div>

              {currentOrderChats?.map(chat => {
                if (!chat) return null;
                const messageText = chat.message || (chat as any).text || '';
                const isSystemMsg = !!(messageText && (messageText.includes('STATUS UPDATE') || messageText.includes('UPDATE STATUS') || messageText.includes('STATUS ORDER') || messageText.includes('[STATUS')));
                
                const timeStr = formatChatTime(chat.created || new Date());

                if (isSystemMsg) {
                  const cleanMsg = messageText.replace(/^📋\s*STATUS\s*(UPDATE|ORDER)\s*#[^\n]*\n?/gi, '').trim() || messageText;
                  return (
                    <div key={chat.id || Math.random().toString()} className="flex justify-center my-1.5 px-2 w-full">
                      <div className="bg-[#111b21] border border-emerald-500/30 rounded-xl px-3 py-1.5 max-w-xs sm:max-w-sm text-center shadow-sm">
                        <div className="flex items-center justify-center gap-1.5 text-[#00E676] font-bold text-[10px] uppercase tracking-wider mb-0.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#00E676] animate-pulse" />
                          <span>STATUS ORDER</span>
                        </div>
                        <div className="text-slate-200 text-[11px] font-medium leading-snug whitespace-pre-wrap">
                          {renderMessageText(cleanMsg)}
                        </div>
                        <div className="text-[9px] text-emerald-400/60 mt-1">
                          {timeStr}
                        </div>
                      </div>
                    </div>
                  );
                }

                const isMe = chat.sender_id === currentUser?.id;
                const bubbleClass = chat.is_quick_reply
                  ? 'bg-gradient-to-r from-emerald-950 to-teal-950 border border-emerald-500/70 text-emerald-50 shadow-xl'
                  : (isMe ? 'bg-[#005C4B] text-white rounded-br-none' : 'bg-[#202c33] text-slate-100 rounded-bl-none border border-slate-700/60');
                return (
                  <div key={chat.id || Math.random().toString()} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2 shadow-md text-xs relative ${bubbleClass}`}>
                      {!isMe && (() => {
                        const isOwner = chat.sender_role === 'OWNER' || chat.sender_name === 'Ceo Entong' || chat.sender_id === 'u-owner-own';
                        return (
                          <div className={`text-[10px] font-bold mb-0.5 flex items-center gap-1 ${isOwner ? 'text-amber-300 font-extrabold' : 'text-[#00E676]'}`}>
                            {isOwner ? '👑 Ceo Entong (Owner)' : `${chat.sender_name || 'Admin'} (${chat.sender_role || 'ADMIN'})`}
                          </div>
                        );
                      })()}
                      {messageText && <div className="leading-relaxed whitespace-pre-wrap">{renderMessageText(messageText)}</div>}
                      
                      {chat.is_quick_reply && (
                        <div className="text-[9px] font-bold text-emerald-400 mt-1 uppercase tracking-wider flex items-center gap-1 border-t border-emerald-500/30 pt-1">
                          <span>⚡ Sistem • Pesan Otomatis</span>
                        </div>
                      )}
                      
                      {/* MEDIA ATTACHMENTS (IMAGE / VIDEO) */}
                      {chat.media_url && (
                        <div className="my-1.5 max-w-xs">
                          {chat.media_type === 'IMAGE' ? (
                            <img
                              src={chat.media_url}
                              alt="Foto Chat"
                              onClick={() => setExpandedMediaUrl(chat.media_url!)}
                              className="w-full max-h-56 object-cover rounded-xl border border-slate-700/80 cursor-pointer hover:opacity-90 transition-opacity shadow"
                            />
                          ) : (
                            <video
                              src={chat.media_url}
                              controls
                              className="w-full max-h-56 rounded-xl border border-slate-700/80 bg-black shadow"
                            />
                          )}
                        </div>
                      )}

                      {/* READ RECEIPTS CHECKMARKS */}
                      <div className={`text-[9px] mt-1 flex items-center justify-end gap-1 ${isMe ? 'text-emerald-200' : 'text-slate-400'}`}>
                        <span>{timeStr}</span>
                        {isMe && (
                          <span className={`font-bold flex items-center gap-0.5 ${chat.is_read ? 'text-[#00E676]' : 'text-slate-400'}`} title={chat.is_read ? 'Telah dibaca admin' : 'Terkirim (belum dibaca)'}>
                            {chat.is_read ? '✓✓' : '✓'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>

            {/* Anti-Spam Warning Banner */}
            {showSpamWarning && !isMutedCurrently && (
              <div className="bg-amber-950/90 border-t border-amber-500/80 px-4 py-2.5 flex items-center justify-between text-xs text-amber-200 shrink-0 shadow-lg">
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 animate-bounce" />
                  <p className="text-[11px] leading-tight">
                    <strong className="text-amber-300">Peringatan Anti-Spam:</strong> Anda telah mengirim 7+ pesan dalam kurun kurang dari 2 menit. Mohon tidak spam! Jika lanjut mengirim 5 pesan lagi, akun akan <strong className="text-rose-300">DI-MUTE selama 15 menit</strong>.
                  </p>
                </div>
                <button type="button" onClick={() => setShowSpamWarning(false)} className="text-amber-400 font-bold px-2 py-0.5 hover:bg-amber-900/50 rounded transition-colors shrink-0">✕</button>
              </div>
            )}

            {/* Muted Banner or Standard Chat Input */}
            {isMutedCurrently ? (
              <div className="bg-rose-950/95 border-t border-rose-600/80 p-3.5 flex flex-col items-center justify-center text-center space-y-1.5 shrink-0 mb-14 md:mb-0 shadow-2xl">
                <div className="text-rose-300 font-black flex items-center gap-1.5 text-xs">
                  <AlertCircle className="w-4 h-4 text-rose-400 animate-pulse" />
                  AKUN ANDA SEDANG DI-MUTE KARENA SPAM!
                </div>
                <p className="text-slate-300 text-[11px] max-w-md">
                  Anda telah mengirim terlalu banyak pesan dalam waktu singkat. Anda tidak dapat mengirim pesan selama masa cooldown.
                </p>
                <div className="mt-1 px-4 py-1.5 bg-rose-500/20 border border-rose-400/50 rounded-full text-rose-200 font-mono font-extrabold text-xs animate-pulse">
                  Waktu Cooldown Tersisa: {formatCountdown(muteCountdown)}
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendChat} className="bg-[#202c33] p-2.5 border-t border-slate-700 flex items-center gap-2 shrink-0 mb-14 md:mb-0">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleMediaUpload}
                  accept="image/*,video/*"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingMedia}
                  className="p-2.5 bg-[#111b21] hover:bg-slate-700 text-slate-300 hover:text-[#00E676] rounded-xl border border-slate-700 transition-colors shrink-0"
                  title="Kirim Foto / Video (Dikompres)"
                >
                  {isUploadingMedia ? <RefreshCw className="w-4 h-4 animate-spin text-[#00E676]" /> : <Paperclip className="w-4 h-4" />}
                </button>
                <input
                  type="text"
                  value={msgInput}
                  onChange={e => setMsgInput(e.target.value)}
                  onPaste={handlePasteImage}
                  placeholder="Ketik pesan WhatsApp atau Paste (Ctrl+V) Gambar..."
                  className="flex-1 px-3.5 py-2 bg-[#111b21] border border-slate-700 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00E676]"
                />
                <button
                  type="submit"
                  className="p-2.5 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] rounded-xl shadow-lg transition-all font-bold"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            )}
          </div>
        )}
      </main>

      {/* FIXED BOTTOM NAVIGATION BAR (4 ITEMS ONLY - MOBILE ONLY) */}
      <nav className="flex-none z-40 bg-[#111b21] border-t border-slate-800 px-2 py-2 md:hidden grid grid-cols-4 items-center justify-around shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.3)]">
        <button
          onClick={() => {
            
            setActiveTab('chat');
          }}
          className={`flex flex-col items-center gap-1 transition-all ${activeTab === 'chat' ? 'text-[#00E676] font-bold' : 'text-slate-400 hover:text-slate-200'}`}
        >
          <MessageSquare className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Chat</span>
        </button>

        <button
          onClick={() => setActiveTab('profile')}
          className={`flex flex-col items-center gap-1 transition-all ${activeTab === 'profile' || activeTab === 'tracking' ? 'text-[#00E676] font-bold' : 'text-slate-400 hover:text-slate-200'}`}
        >
          <User className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Profil</span>
        </button>

        <button
          onClick={() => setActiveTab('catalog')}
          className={`flex flex-col items-center gap-1 transition-all relative ${activeTab === 'catalog' ? 'text-[#00E676] font-bold' : 'text-slate-400 hover:text-slate-200'}`}
        >
          <div className="relative">
            <ShoppingBag className="w-5 h-5" />
            {cartTotalItems > 0 && (
              <span className="absolute -top-1 -right-2 w-4 h-4 rounded-full bg-[#00E676] text-[#111b21] text-[9px] font-black flex items-center justify-center">
                {cartTotalItems}
              </span>
            )}
          </div>
          <span className="text-[10px] font-semibold">Order</span>
        </button>

        <button
          onClick={() => setActiveTab('testimoni')}
          className={`flex flex-col items-center gap-1 transition-all ${activeTab === 'testimoni' ? 'text-[#00E676] font-bold' : 'text-slate-400 hover:text-slate-200'}`}
        >
          <Star className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Testimoni</span>
        </button>
      </nav>

      {/* SHOPPING CART & DYNAMIC CHECKOUT MODAL */}
      {showCheckoutModal && (
        <CheckoutModal
          onClose={() => setShowCheckoutModal(false)}
          cart={cart}
          cartTotalPrice={cartTotalPrice}
          updateCartQty={updateCartQty}
          removeFromCart={removeFromCart}
          gameUsername={gameUsername}
          setGameUsername={setGameUsername}
          gamePassword={gamePassword}
          setGamePassword={setGamePassword}
          initialGameMoney={initialGameMoney}
          setInitialGameMoney={setInitialGameMoney}
          orderNote={orderNote}
          setOrderNote={setOrderNote}
          paymentMethod={paymentMethod}
          setPaymentMethod={setPaymentMethod}
          qrisImageUrl={qrisImageUrl}
          danaNumber={danaNumber}
          danaName={danaName}
          paymentProof={paymentProof}
          setPaymentProof={setPaymentProof}
          onSubmit={handleCheckoutSubmit}
          isSubmitting={isSubmitting}
          setShowQrisExpand={setShowQrisExpand}
        />
      )}

      {/* LIGHTBOX MODAL BUKTI TRANSFER CUSTOMER */}
      {viewingProofOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4">
          <div className="relative bg-[#111b21] p-5 rounded-2xl border border-slate-700 text-center max-w-md w-full shadow-2xl">
            <button 
              onClick={() => setViewingProofOrder(null)}
              className="absolute top-3 right-3 text-slate-400 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-sm font-bold text-slate-100 mb-1">Bukti Transfer Order #{viewingProofOrder.id}</h3>
            <p className="text-xs text-slate-400 mb-4">{viewingProofOrder.game_name} - {viewingProofOrder.package_name}</p>
            
            {viewingProofOrder.payment_proof ? (
              <img 
                src={viewingProofOrder.payment_proof} 
                alt="Bukti Transfer Customer" 
                className="w-full max-h-96 object-contain bg-slate-900 rounded-xl border border-slate-700 shadow-md p-1 mx-auto" 
              />
            ) : (
              <div className="p-8 bg-slate-900 rounded-xl text-slate-500 text-xs italic">
                Belum ada foto bukti transfer yang diunggah untuk orderan ini.
              </div>
            )}
            
            <div className="mt-4 flex items-center justify-between text-xs text-slate-400 pt-3 border-t border-slate-800">
              <span>Metode: <strong className="text-slate-200">{viewingProofOrder.payment_method || 'QRIS'}</strong></span>
              <span>Total: <strong className="text-emerald-400">Rp {(viewingProofOrder?.price ?? 0)?.toLocaleString?.('id-ID')}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* FULL EXPANDED QRIS MODAL */}
      {showQrisExpand && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setShowQrisExpand(false)}>
          <div className="relative bg-[#111b21] p-4 sm:p-6 rounded-2xl border border-slate-700 text-center max-w-lg w-full max-h-[95vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <button 
              onClick={() => setShowQrisExpand(false)}
              className="absolute top-3 right-3 text-slate-400 hover:text-white p-1 bg-[#202c33] rounded-full"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-sm font-bold text-slate-100 mb-3">Barcode QRIS Resmi Entong Store</h3>
            <img 
              src={qrisImageUrl} 
              alt="QRIS Expanded" 
              className="w-full max-h-[75vh] object-contain mx-auto bg-white p-3 rounded-xl shadow-2xl" 
            />
            <p className="text-xs text-slate-400 mt-3">Scan menggunakan GoPay, OVO, DANA, ShopeePay, BCA Mobile, Mandiri, dll.</p>
          </div>
        </div>
      )}

      {/* LIGHTBOX MODAL CHAT MEDIA (FOTO/VIDEO) */}
      {expandedMediaUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setExpandedMediaUrl(null)}>
          <div className="relative max-w-2xl w-full text-center" onClick={e => e.stopPropagation()}>
            <button 
              onClick={() => setExpandedMediaUrl(null)}
              className="absolute -top-10 right-0 text-slate-300 hover:text-white p-2"
            >
              <X className="w-6 h-6" />
            </button>
            <img 
              src={expandedMediaUrl} 
              alt="Preview Gambar Chat" 
              className="w-full max-h-[85vh] object-contain rounded-2xl border border-slate-700 shadow-2xl mx-auto" 
            />
          </div>
        </div>
      )}

      {/* MODAL BERI ULASAN REALTIME */}
      {showReviewModal && reviewOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="bg-[#111b21] border border-slate-700 p-6 rounded-2xl max-w-md w-full shadow-2xl relative overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Background design */}
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#00E676]/5 rounded-bl-full pointer-events-none" />
            
            <button 
              type="button"
              onClick={() => {
                setShowReviewModal(false);
                setReviewOrder(null);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 bg-slate-800/60 rounded-xl hover:bg-slate-700/80 transition-all"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="mb-4">
              <span className="px-2.5 py-1 bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[10px] font-black rounded-lg uppercase tracking-wider inline-block mb-2">
                ✍️ Berikan Review
              </span>
              <h3 className="text-base font-black text-slate-100">Ulasan Pengerjaan Joki</h3>
              <p className="text-xs text-slate-400 mt-1">
                Berikan ulasan Anda untuk pesanan <strong className="text-white">{reviewOrder.package_name}</strong> pada game <strong className="text-[#00E676]">{reviewOrder.game_name}</strong>.
              </p>
            </div>

            <form onSubmit={handleSubmitReview} className="space-y-4">
              {/* Star rating picker */}
              <div className="bg-[#1e293b]/30 p-4 rounded-xl border border-slate-800/60 text-center space-y-2">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Rating Bintang ({reviewRating} / 5)
                </label>
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      className="p-1 hover:scale-125 transition-all focus:outline-none"
                    >
                      <Star 
                        className={`w-8 h-8 ${
                          star <= reviewRating 
                            ? 'fill-[#FFD700] text-[#FFD700] drop-shadow-[0_0_8px_rgba(255,215,0,0.4)]' 
                            : 'text-slate-600'
                        }`} 
                      />
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-slate-500">
                  {reviewRating === 5 ? '🔥 Sangat Puas / Satset Gacor!' :
                   reviewRating === 4 ? '✨ Puas / Fast Respon!' :
                   reviewRating === 3 ? '👍 Cukup / Standar' :
                   reviewRating === 2 ? '⚠️ Kurang Puas' : '❌ Kecewa'}
                </p>
              </div>

              {/* Comment text input */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  Komentar / Catatan Ulasan
                </label>
                <textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Contoh: fast respon mantap, satset langsung masuk!..."
                  rows={3}
                  required
                  maxLength={200}
                  className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-[#00E676] transition-all resize-none"
                />
                <div className="text-right text-[10px] text-slate-500">
                  {reviewComment.length} / 200 karakter
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowReviewModal(false);
                    setReviewOrder(null);
                  }}
                  className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition-all border border-slate-700/50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReview}
                  className="flex-1 py-3 bg-gradient-to-r from-[#00E676] to-[#00c853] hover:from-[#00c853] hover:to-[#009624] text-[#111b21] font-black rounded-xl text-xs shadow-lg shadow-[#00E676]/20 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {isSubmittingReview ? 'Mengirim...' : 'Kirim Ulasan Realtime'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
