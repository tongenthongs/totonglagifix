import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useApp, formatDate, formatChatTime } from '../../context/AppContext';
import { GameOrder, OrderStatus, ChatMessage, GameItem, QuickReplyTemplate, UserProfile, UserRole, resolveChatRoomId } from '../../types';
import { collection, query, orderBy, onSnapshot, limit, getDocs } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { 
  MessageSquare, ShoppingBag, Users, Settings, LogOut, Send, Plus, Search, Zap, 
  DollarSign, Calendar, Bell, UserCheck, FileText, Lock, ShieldCheck, CheckCircle2, 
  Clock, AlertCircle, Gamepad2, Smartphone, Laptop, Eye, EyeOff, Check, Edit2, Trash2, History,
  Filter, CheckCheck, ShoppingCart, User, Paperclip, RefreshCw, X, ChevronLeft, ChevronRight,
  Database, CreditCard, Star, Copy
} from 'lucide-react';
import { compressImage, compressVideo } from '../../lib/mediaUtils';
import { AdminCatalogManager } from './AdminCatalogManager';
import { AdminReviewsManager } from './AdminReviewsManager';

const renderMessageText = (text: string) => {
  if (!text) return null;

  // 1. Detect Roblox Private Server links or Roblox links
  const robloxLinkRegex = /https?:\/\/(www\.)?roblox\.com\/[^\s]+/gi;
  const links = text.match(robloxLinkRegex);

  // Helper to parse bold formatting: *text* or **text**
  const formatBold = (txt: string): React.ReactNode[] => {
    const parts = txt.split(/(\*\*|\*)/g);
    let isBold = false;
    let currentMarker = '';

    const nodes: React.ReactNode[] = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part === '**' || part === '*') {
        if (isBold && part === currentMarker) {
          isBold = false;
          currentMarker = '';
        } else if (!isBold) {
          isBold = true;
          currentMarker = part;
        }
      } else {
        if (isBold) {
          nodes.push(<strong key={i} className="font-extrabold text-[#00E676]">{part}</strong>);
        } else {
          // Standard URL rendering fallback for other links
          const urlRegex = /(https?:\/\/[^\s]+)/g;
          const urlTokens = part.split(urlRegex);
          urlTokens.forEach((tok, sIdx) => {
            if (tok.match(urlRegex)) {
              nodes.push(
                <a
                  key={`url-${i}-${sIdx}`}
                  href={tok}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#00E676] underline hover:text-emerald-400 break-all font-medium inline-flex items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {tok}
                </a>
              );
            } else {
              nodes.push(tok);
            }
          });
        }
      }
    }
    return nodes;
  };

  // Strip Roblox links from the text so we can display them as a gorgeous card instead
  let textWithoutRobloxLinks = text;
  if (links && links.length > 0) {
    links.forEach(link => {
      textWithoutRobloxLinks = textWithoutRobloxLinks.replace(link, '');
    });
  }

  return (
    <div className="space-y-1.5 text-left">
      {textWithoutRobloxLinks.trim() && (
        <div className="whitespace-pre-wrap break-words leading-relaxed space-y-1 font-sans text-xs md:text-sm">
          {textWithoutRobloxLinks.split('\n').map((line, idx) => (
            <div key={idx} className="min-h-[1.2em]">
              {line.trim() ? formatBold(line) : '\u00A0'}
            </div>
          ))}
        </div>
      )}
      
      {links && links.map((link, idx) => {
        return (
          <a
            key={idx}
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="block mt-2 p-3 bg-emerald-950/40 hover:bg-emerald-900/40 border border-[#00E676]/30 rounded-xl transition-all shadow-md group active:scale-[0.98] text-left"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-[#00E676]/20 text-[#00E676] rounded-lg border border-[#00E676]/30 shrink-0">
                <Gamepad2 className="w-5 h-5 group-hover:rotate-12 transition-transform" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-xs font-black text-white flex items-center gap-1">
                  <span>Roblox Private Server</span>
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                </h4>
                <p className="text-[10px] text-slate-400 truncate mt-0.5">{link}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-[#00E676] group-hover:translate-x-1 transition-transform shrink-0" />
            </div>
          </a>
        );
      })}
    </div>
  );
};

export const AdminPortal: React.FC = () => {
  const { 
    currentUser, logout, orders, chats, activeMessages, selectedChatId, setSelectedChatId, items, quickReplies, users, attendance, finance,
    updateOrderStatus, sendMessage, clearOrderChats, markChatAsRead, saveItem, deleteItem, saveQuickReply, deleteQuickReply,
    saveUser, deleteUser, updateOrder, deleteOrder,
    checkInStaff, checkOutStaff, addFinanceRecord, createOrder,
    adminStatus, qrisImageUrl, danaNumber, danaName, updatePaymentSettings, storeAvatarUrl,
    storeOpenHour, storeCloseHour, storeAutoHours, storeForceStatus, storeClosedNoticeText, isStoreClosed, updateStoreSettings,
    custCounter, getNextCustCode, isUserMuted, getMuteRemainingSeconds, muteUser, unmuteUser,
    optimizeDatabase, resetQuotaExceeded, chatNotes, saveChatNote, purgeEmptyChats
  } = useApp();

  const isAdmin = currentUser?.role === 'ADMIN' || currentUser?.role === 'OWNER';
  const isOwner = currentUser?.role === 'OWNER';

  // Live timer tick for mute countdowns
  const [nowTick, setNowTick] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatCountdown = (seconds: number): string => {
    if (seconds <= 0) return '0s';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  };

  const [activeMenu, setActiveMenu] = useState<'chat' | 'pos' | 'orders' | 'history' | 'customers' | 'staff' | 'items' | 'reviews' | 'qrs' | 'attendance' | 'finance' | 'settings' | 'database-quota'>('chat');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isItemLoading, setIsItemLoading] = useState(false);
  const [isJokiLoading, setIsJokiLoading] = useState(false);
  const [isPosLoading, setIsPosLoading] = useState(false);
  
  // USER REQUESTED REALTIME LISTENER TABEL DATABASE ORDERAN
  const [adminLiveOrders, setAdminLiveOrders] = useState<any[]>(orders);
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);

  useEffect(() => {
    setIsLoadingOrders(true);
    
    // 1. Baca Koleksi 'orders' secara Murni (Tanpa orderBy Firestore agar tidak crash!)
    const ordersRef = collection(db, 'orders');
    
    const unsubscribeOrders = onSnapshot(ordersRef, (snapshot) => {
      const orderMap = new Map();
      
      snapshot.forEach((doc) => {
        const data = doc.data();
        orderMap.set(doc.id, {
          id: doc.id,
          source: 'orders_collection',
          orderId: data.orderId || `#ORD-${doc.id.slice(-6).toUpperCase()}`,
          customer_id: data.customerId || data.customer_id || '',
          customerName: data.customerName || data.customer_name || data.robloxUsername || 'Customer',
          customer_name: data.customerName || data.customer_name || data.robloxUsername || 'Customer',
          customer_phone: data.customer_phone || data.customerPhone || '',
          gameName: data.gameName || data.game_name || data.packageName || 'Gamepass / Joki',
          game_name: data.gameName || data.game_name || data.packageName || 'Gamepass / Joki',
          packageName: data.packageName || data.package_name || '-',
          package_name: data.packageName || data.package_name || '-',
          totalPrice: data.totalPrice || data.price || 0,
          price: data.totalPrice || data.price || 0,
          proofOfPayment: data.proofOfPayment || data.payment_proof || data.proofUrl || '',
          payment_proof: data.proofOfPayment || data.payment_proof || data.proofUrl || '',
          paymentStatus: data.paymentStatus || 'PENDING_VERIFICATION',
          orderStatus: data.orderStatus || data.status || 'NEW',
          status: data.orderStatus || data.status || 'NEW',
          robloxUsername: data.robloxUsername || data.game_username || '-',
          robloxPassword: data.robloxPassword || data.game_password || '',
          game_username: data.robloxUsername || data.game_username || '-',
          game_password: data.robloxPassword || data.game_password || '',
          uangSebelumJoki: data.uangSebelumJoki || data.initialGameMoney || '',
          catatanWorker: data.catatanWorker || data.note || data.workerNote || '',
          createdAtSeconds: data.createdAt ? (data.createdAt.seconds ? data.createdAt.seconds : Date.now() / 1000) : (data.created ? new Date(data.created).getTime()/1000 : Date.now() / 1000),
          created: data.createdAt ? (data.createdAt.seconds ? new Date(data.createdAt.seconds*1000).toISOString() : new Date().toISOString()) : (data.created || new Date().toISOString()),
          cloud_number: data.cloud_number || '',
        });
      });

      // 2. Extrak Fallback Realtime dari State 'chats'
      if (chats && chats.length > 0) {
        chats.forEach((chatItem: any) => {
          if (chatItem.orderId || chatItem.hasOrder || chatItem.packageName) {
            const fallbackKey = chatItem.orderId || chatItem.id || chatItem.chatId;
            if (!orderMap.has(fallbackKey)) {
              orderMap.set(fallbackKey, {
                id: chatItem.id || chatItem.chatId,
                source: 'chats_fallback',
                orderId: chatItem.orderId || `#ORD-${(chatItem.id || '0000').slice(-6).toUpperCase()}`,
                customer_id: chatItem.customerId || chatItem.customer_id || chatItem.uid || chatItem.id || '',
                customerName: chatItem.customerName || chatItem.displayName || 'Customer',
                customer_name: chatItem.customerName || chatItem.displayName || 'Customer',
                customer_phone: chatItem.customerPhone || chatItem.customer_phone || '',
                gameName: chatItem.gameName || chatItem.packageName || 'Jasa Joki',
                game_name: chatItem.gameName || chatItem.packageName || 'Jasa Joki',
                packageName: chatItem.packageName || 'Paket Joki',
                package_name: chatItem.packageName || 'Paket Joki',
                totalPrice: chatItem.totalPrice || 0,
                price: chatItem.totalPrice || 0,
                proofOfPayment: chatItem.proofOfPayment || '',
                payment_proof: chatItem.proofOfPayment || '',
                paymentStatus: chatItem.paymentStatus || 'PENDING_VERIFICATION',
                orderStatus: chatItem.orderStatus || chatItem.status || 'NEW',
                status: chatItem.orderStatus || chatItem.status || 'NEW',
                robloxUsername: chatItem.robloxUsername || '-',
                game_username: chatItem.robloxUsername || '-',
                game_password: '',
                createdAtSeconds: chatItem.updatedAt?.seconds || Date.now() / 1000,
                created: new Date((chatItem.updatedAt?.seconds || Date.now() / 1000) * 1000).toISOString(),
                cloud_number: '',
              });
            }
          }
        });
      }

      const mergedOrders = Array.from(orderMap.values());
      // Sort Client-Side
      mergedOrders.sort((a, b) => b.createdAtSeconds - a.createdAtSeconds);

      setAdminLiveOrders(mergedOrders);
      setIsLoadingOrders(false);
    }, (error) => {
      console.error("Orders listener error:", error);
      setIsLoadingOrders(false);
    });

    return () => unsubscribeOrders();
  }, [chats]);
  
  // Mobile bottom dock tab for small screens (< 768px)
  const [mobileTab, setMobileTab] = useState<'chat' | 'orders' | 'history' | 'pos' | 'manage' | 'customers' | 'items' | 'reviews' | 'qrs' | 'attendance' | 'finance' | 'settings'>('chat');

  // Selected order for chat / detail view
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id || '');
  const [currentChatNoteInput, setCurrentChatNoteInput] = useState('');
  useEffect(() => {
    if (selectedOrderId) {
      setCurrentChatNoteInput(chatNotes[selectedOrderId] || '');
    } else {
      setCurrentChatNoteInput('');
    }
  }, [selectedOrderId, chatNotes]);
  const [chatInput, setChatInput] = useState('');

  // Admin chat media upload
  const fileInputAdminRef = useRef<HTMLInputElement>(null);
  const adminChatEndRef = useRef<HTMLDivElement>(null);
  
  const scrollToBottom = () => {
    setTimeout(() => {
      adminChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  };
  const [isUploadingAdminMedia, setIsUploadingAdminMedia] = useState(false);
  const [expandedMediaUrl, setExpandedMediaUrl] = useState<string | null>(null);

  // Unread chat filter & search
  const [chatFilterTab, setChatFilterTab] = useState<'all' | 'unread'>('all');
  const [chatSearchQuery, setChatSearchQuery] = useState('');

  // Auto mark chat as read when opened and sync selectedChatId with AppContext
  useEffect(() => {
    if (selectedOrderId) {
      markChatAsRead(selectedOrderId, currentUser?.role || 'ADMIN');
      setSelectedChatId(selectedOrderId);
      scrollToBottom();
    } else {
      setSelectedChatId(null);
    }
  }, [selectedOrderId, setSelectedChatId, activeMessages.length]);

  const processAdminMediaFile = async (file: File) => {
    if (!file || !selectedOrderId) return;

    setIsUploadingAdminMedia(true);
    try {
      if (file.type.startsWith('image/')) {
        const compressedUrl = await compressImage(file, 800, 0.7);
        await sendMessage(selectedOrderId, '', compressedUrl, 'IMAGE');
      } else if (file.type.startsWith('video/')) {
        const compressedUrl = await compressVideo(file);
        await sendMessage(selectedOrderId, '', compressedUrl, 'VIDEO');
      } else {
        alert('Format file tidak didukung. Harap pilih foto atau video.');
      }
    } catch (err: any) {
      alert(err?.message || 'Gagal memproses file media.');
    } finally {
      setIsUploadingAdminMedia(false);
      if (fileInputAdminRef.current) fileInputAdminRef.current.value = '';
    }
  };

  const handleAdminMediaUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processAdminMediaFile(file);
  };

  const handleAdminPasteImage = (e: React.ClipboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          processAdminMediaFile(file);
          break;
        }
      }
    }
  };

  const [isPurgingChats, setIsPurgingChats] = useState(false);

  const handlePurgeEmptyChats = async () => {
    if (!window.confirm('Apakah Anda yakin ingin membersihkan semua room chat kosong/ghost ("Chat dimulai") dari database?')) {
      return;
    }
    setIsPurgingChats(true);
    try {
      const count = await purgeEmptyChats();
      alert(`✅ Berhasil membersihkan ${count} room chat kosong/ghost dari database!`);
    } catch (err: any) {
      alert(`Gagal membersihkan chat kosong: ${err.message || 'Error'}`);
    } finally {
      setIsPurgingChats(false);
    }
  };

  // Filter and deduplicate chats based on customer_id / customerId with STRICT ZERO-GHOST POLICY
  const uniqueChats = useMemo(() => {
    const validRooms = chats.filter(room => {
      const cId = room.customer_id || room.customerId || room.id;
      // 1. Exclude if staff or owner
      const isStaffOrOwner = users.some(u => 
        (u.id === cId || u.username === cId || u.email === cId) && 
        (u.role === 'ADMIN' || u.role === 'OWNER' || u.role === 'WORKER' || u.username === 'own' || u.username === 'admin')
      );
      if (isStaffOrOwner) return false;
      if (cId === 'own' || cId === 'admin' || cId === 'owner' || cId?.startsWith('admin_') || cId?.startsWith('owner_')) return false;
      if (room.customer_role === 'ADMIN' || room.customer_role === 'OWNER' || room.customer_role === 'WORKER' || room.role === 'admin' || room.role === 'owner') return false;

      // 2. Check if room has an associated active order
      const hasAssociatedOrder = !!(
        room.order_id || 
        room.orderId || 
        room.hasOrder || 
        room.orderStatus || 
        orders.some(o => o.id === room.id || o.customer_id === cId || o.customer_id === room.customer_id)
      );

      if (hasAssociatedOrder) {
        return true;
      }

      // 3. Absolute purge for rooms without orders:
      const lastMsgRaw = room.last_message || (typeof room.lastMessage === 'string' ? room.lastMessage : room.lastMessage?.message) || '';
      const lastMsgText = lastMsgRaw.toString().trim().toLowerCase();
      const dummyKeywords = ['', 'chat dimulai', 'percakapan dimulai', 'null', 'undefined'];

      if (dummyKeywords.includes(lastMsgText)) {
        return false; // PURGE GHOST CHAT
      }

      return true;
    });

    return validRooms.reduce((acc: any[], current) => {
      const currentCustId = current.customer_id || current.customerId || current.id;
      const currentRoblox = current.robloxUsername;
      const x = acc.find(item => {
        const itemCustId = item.customer_id || item.customerId || item.id;
        const itemRoblox = item.robloxUsername;
        return (currentCustId && itemCustId === currentCustId) || (currentRoblox && itemRoblox && currentRoblox.toLowerCase() === itemRoblox.toLowerCase());
      });
      if (!x) {
        return acc.concat([current]);
      } else {
        return acc;
      }
    }, []);
  }, [chats, users, orders]);

  // Total unread messages from customers across all chats
  const totalUnreadMessages = chats.reduce((acc, c) => acc + (c.is_read_admin === false ? (c.unreadCount || 1) : 0), 0);

  // Build clean list of all chat conversations with strict customer display name resolver
  const allChatConversations = useMemo(() => {
    return uniqueChats.map((room, index) => {
      const orderId = room.id;
      let name = '';
      let phone = '';
      let tag = 'Direct Chat';
      let type: 'direct' | 'order' = 'direct';

      // Find matching order or user
      const ord = orders.find(o => o.id === orderId || o.customer_id === room.customer_id || o.customer_id === room.customerId);
      const uId = (orderId.startsWith('direct-') || orderId.startsWith('room_')) ? orderId.replace('direct-', '').replace('room_', '') : (room.customer_id || room.customerId || '');
      const user = users.find(u => 
        u.id === uId || 
        u.id === room.customer_id || 
        u.id === room.customerId ||
        (u.username && u.username.toLowerCase() === uId.toLowerCase()) ||
        (u.name && u.name.toLowerCase() === uId.toLowerCase())
      );

      // Strict Customer Display Name Resolver
      if (room.robloxDisplayName && room.robloxDisplayName.trim() !== '') {
        name = room.robloxDisplayName;
      } else if (room.robloxUsername && room.robloxUsername.trim() !== '') {
        name = `@${room.robloxUsername.replace(/^@/, '')}`;
      } else if (ord && ord.robloxDisplayName && ord.robloxDisplayName.trim() !== '') {
        name = ord.robloxDisplayName;
      } else if (ord && ord.robloxUsername && ord.robloxUsername.trim() !== '') {
        name = `@${ord.robloxUsername.replace(/^@/, '')}`;
      } else if (room.customerName && !room.customerName.startsWith('Guest_') && room.customerName.trim() !== '') {
        name = room.customerName;
      } else if (room.customer_name && !room.customer_name.startsWith('Guest_') && room.customer_name.trim() !== '') {
        name = room.customer_name;
      } else if (user && user.name && !user.name.startsWith('Guest_') && user.name.trim() !== '') {
        name = user.name;
      } else if (user && user.username && user.username.trim() !== '') {
        name = `@${user.username}`;
      } else if (ord && ord.customer_name && !ord.customer_name.startsWith('Guest_') && ord.customer_name.trim() !== '') {
        name = ord.customer_name;
      } else {
        const safeId = room.customer_id || room.customerId || room.id || `c_${index}`;
        name = `Pelanggan #${safeId.replace(/[^0-9a-zA-Z]/g, '').slice(-4).toUpperCase()}`;
      }

      if (ord) {
        tag = `#${ord.id.slice(-6)} - ${ord.game_name}`;
        type = 'order';
        phone = ord.customer_phone || (user ? user.phone : '');
      } else if (user) {
        phone = user.phone || '';
      }

      const unreadCount = room.is_read_admin === false ? (room.unreadCount || 1) : 0;

      // Adapt room metadata to what the UI expects for `lastChat`
      const lastChat = {
        message: room.last_message || room.lastMessage?.message || '',
        created: room.updatedAt || room.lastMessage?.created || new Date().toISOString(),
        sender_name: room.last_sender_name || ''
      };

      const getSafeTime = (ts: any) => {
        if (!ts) return Date.now();
        if (ts.toDate) return ts.toDate().getTime();
        if (ts.seconds) return ts.seconds * 1000;
        const d = new Date(ts);
        return isNaN(d.getTime()) ? Date.now() : d.getTime();
      };
      return { id: orderId, name, tag, lastChat, unreadCount, type, phone, rawUpdatedTime: getSafeTime(lastChat.created) };

    }).filter(Boolean).sort((a, b) => b.rawUpdatedTime - a.rawUpdatedTime);
  }, [uniqueChats, users, orders]);

  const unreadConversations = allChatConversations.filter(c => c.unreadCount > 0);

  const getConvStatus = (convItem: { id: string; name?: string; phone?: string }) => {
    const customerId = (convItem.id.startsWith('direct-') || convItem.id.startsWith('room_')) ? convItem.id.replace('direct-', '').replace('room_', '') : convItem.id;
    const matchedOrder = orders.find(o => 
      o.id === convItem.id || 
      o.customer_id === customerId || 
      (o.customer_name && convItem.name && o.customer_name.toLowerCase() === convItem.name.toLowerCase()) ||
      (convItem.phone && o.customer_phone === convItem.phone)
    );
    return matchedOrder ? matchedOrder.status : 'NEW';
  };

  const renderWaStatusBadge = (statusStr: string) => {
    const s = (statusStr || 'NEW').toUpperCase();
    let label = 'NEW';
    let colorClass = 'bg-slate-700 text-slate-200 border-slate-600';

    if (s === 'NEW' || s === 'BELUM_ORDER' || s === 'BELUM ORDER') {
      label = 'NEW';
      colorClass = 'bg-slate-700 text-slate-200 border-slate-600';
    } else if (s === 'BOOKING' || s === 'ANTRIAN_LOGIN' || s === 'ANTRIAN') {
      label = 'BOOKING';
      colorClass = 'bg-amber-900/50 text-amber-400 border-amber-700/50';
    } else if (s === 'PROSES PUSH' || s === 'PROSES_PUSH' || s === 'PROSES_WORKER' || s === 'PROSES') {
      label = 'PROSES PUSH';
      colorClass = 'bg-fuchsia-900/50 text-fuchsia-400 border-fuchsia-700/50';
    } else if (s === 'SELESAI') {
      label = 'SELESAI';
      colorClass = 'bg-emerald-900/50 text-emerald-400 border-emerald-700/50';
    } else if (s === 'CANCEL' || s === 'BATAL') {
      label = 'CANCEL';
      colorClass = 'bg-rose-900/50 text-rose-400 border-rose-700/50';
    } else {
      label = s;
      colorClass = 'bg-slate-700 text-slate-200 border-slate-600';
    }

    return (
      <span className={`w-fit inline-flex items-center justify-center px-2 py-0.5 text-[9px] font-bold uppercase rounded mt-1 border ${colorClass}`}>
        {label}
      </span>
    );
  };

  const handleDeleteChat = async (activeChatId: string) => {
    if (!activeChatId) return;
    if (window.confirm('Yakin ingin menghapus semua riwayat chat dan room chat ini? Data customer akan tetap aman di Kelola Customer.')) {
      try {
        await clearOrderChats(activeChatId);
        setSelectedOrderId('');
        setMobileChatView('LIST');
        alert('Chat berhasil dihapus');
      } catch (error) {
        console.error('Gagal menghapus chat:', error);
        alert('Gagal menghapus chat');
      }
    }
  };

  const searchFilteredConversations = allChatConversations.filter(conv => {
    if (!chatSearchQuery.trim()) return true;
    const q = (chatSearchQuery || '')?.toLowerCase?.();
    const note = (chatNotes[conv.id] || '').toLowerCase();
    return (conv.name || '')?.toLowerCase?.().includes(q) || (conv.tag || '')?.toLowerCase?.().includes(q) || (conv.id || '')?.toLowerCase?.().includes(q) || note.includes(q);
  });

  const newCustomerSearchTargets = React.useMemo(() => {
    if (!chatSearchQuery.trim()) return [];
    const q = chatSearchQuery.trim().toLowerCase();
    return users.filter(u => {
      if (u.role === 'ADMIN') return false;
      const nameMatch = (u.name || '').toLowerCase().includes(q);
      const usernameMatch = (u.username || '').toLowerCase().includes(q);
      const phoneMatch = (u.phone || '').includes(q);
      if (!nameMatch && !usernameMatch && !phoneMatch) return false;

      // Exclude if already in allChatConversations
      const alreadyInConv = allChatConversations.some(c => 
        c.id === 'direct-' + u.id || 
        c.id === 'room_' + u.id || 
        (c.phone && u.phone && c.phone === u.phone) ||
        (c.name && (c.name.toLowerCase() === u.name.toLowerCase() || c.name.toLowerCase() === u.username.toLowerCase()))
      );
      return !alreadyInConv;
    }).map(u => ({
      id: 'room_' + u.id,
      name: u.name,
      tag: `Mulai Chat Baru (${u.phone || u.username})`,
      lastChat: null,
      unreadCount: 0,
      type: 'direct' as const,
      phone: u.phone || '',
      isNewCustomerTarget: true,
      userObj: u
    }));
  }, [chatSearchQuery, users, allChatConversations]);

  const displayConversations = React.useMemo(() => {
    const filtered = chatFilterTab === 'unread' 
      ? searchFilteredConversations.filter(c => c.unreadCount > 0) 
      : searchFilteredConversations;
    if (chatSearchQuery.trim() && newCustomerSearchTargets.length > 0) {
      return [...filtered, ...newCustomerSearchTargets];
    }
    return filtered;
  }, [chatFilterTab, searchFilteredConversations, newCustomerSearchTargets, chatSearchQuery]);

  const filteredConversations = displayConversations;

  const handleSelectConversationItem = async (convItem: any) => {
    if (convItem.isNewCustomerTarget && convItem.userObj) {
      const directRoomId = 'room_' + convItem.userObj.id;
      const existingChat = chats.some(c => c.order_id === directRoomId || c.order_id === convItem.userObj.id || c.id === directRoomId || c.order_id === `direct-${convItem.userObj.id}` || c.order_id === `room_${convItem.userObj.id}` || c.id === `room_${convItem.userObj.id}`);
      if (!existingChat) {
        await sendMessage(directRoomId, `Halo ${convItem.userObj.name}! Ada yang bisa kami bantu?`);
      }
      setSelectedOrderId(directRoomId);
    } else {
      const targetRoomId = convItem.id || convItem.chatId || convItem.roomId;
      setSelectedOrderId(targetRoomId);
      markChatAsRead(targetRoomId, currentUser?.role || 'ADMIN');
    }
    setMobileChatView('ROOM');
    setChatSearchQuery('');
  };
  
  // Mobile Chat view mode (LIST or ROOM)
  const [mobileChatView, setMobileChatView] = useState<'LIST' | 'ROOM'>('LIST');
  const [showRightSidebar, setShowRightSidebar] = useState<boolean>(false);

  // POS Order form state
  const [posCustType, setPosCustType] = useState<'NEW' | 'EXISTING'>('NEW');
  const [selectedExistingCustId, setSelectedExistingCustId] = useState<string>('');
  const [posCustSearch, setPosCustSearch] = useState<string>('');
  const [posCustomerName, setPosCustomerName] = useState('');
  const [posCustomerPhone, setPosCustomerPhone] = useState('');
  const [posCreateAccount, setPosCreateAccount] = useState<boolean>(true);
  const [posUsername, setPosUsername] = useState<string>('');
  const [posPassword, setPosPassword] = useState<string>('');
  const [posSelectedItemId, setPosSelectedItemId] = useState(items[0]?.id || '');
  const [posGameUsername, setPosGameUsername] = useState('');
  const [posGamePassword, setPosGamePassword] = useState('');
  const [posNote, setPosNote] = useState('');
  const [posCloudNumber, setPosCloudNumber] = useState('');

  // Multi-catalog item cart state
  const [posCart, setPosCart] = useState<Array<{ id: string; itemId?: string; game_name: string; package_name: string; price: number; qty: number }>>([]);
  const [orderModalCart, setOrderModalCart] = useState<Array<{ id: string; itemId?: string; game_name: string; package_name: string; price: number; qty: number }>>([]);
  const [jokiModalCart, setJokiModalCart] = useState<Array<{ id: string; itemId?: string; game_name: string; package_name: string; price: number; qty: number }>>([]);
  const [selectedModalCatalogId, setSelectedModalCatalogId] = useState<string>('');
  const [selectedJokiCatalogId, setSelectedJokiCatalogId] = useState<string>('');

  // Helper functions for multi-catalog item carts
  const addCatalogToCartHelper = (
    cart: Array<{ id: string; itemId?: string; game_name: string; package_name: string; price: number; qty: number }>,
    item: GameItem
  ) => {
    const idx = cart.findIndex(c => c.itemId === item.id || (c.game_name === item.game_name && c.package_name === item.package_name));
    if (idx >= 0) {
      const next = [...cart];
      next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
      return next;
    }
    return [
      ...cart,
      {
        id: 'ci-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
        itemId: item.id,
        game_name: item.game_name,
        package_name: item.package_name,
        price: item.price,
        qty: 1
      }
    ];
  };

  const updateCartQtyHelper = (
    cart: Array<{ id: string; itemId?: string; game_name: string; package_name: string; price: number; qty: number }>,
    id: string,
    delta: number
  ) => {
    return cart.map(c => c.id === id ? { ...c, qty: Math.max(1, c.qty + delta) } : c);
  };

  const removeCartItemHelper = (
    cart: Array<{ id: string; itemId?: string; game_name: string; package_name: string; price: number; qty: number }>,
    id: string
  ) => {
    return cart.filter(c => c.id !== id);
  };

  const calcCartSummaryHelper = (
    cart: Array<{ id: string; itemId?: string; game_name: string; package_name: string; price: number; qty: number }>,
    fallbackGame = 'Mobile Legends',
    fallbackPkg = 'Paket Joki',
    fallbackPrice = 50000
  ) => {
    if (!cart || cart.length === 0) {
      return {
        game_name: fallbackGame,
        package_name: fallbackPkg,
        price: fallbackPrice,
        totalQty: 1
      };
    }
    const multiGames = Array.from(new Set(cart.map(c => c.game_name))).join(', ');
    const combinedPackage = cart.map(c => `${c.qty > 1 ? `${c.qty}x ` : ''}${c.game_name} - ${c.package_name} (Rp ${(c.price * c.qty).toLocaleString('id-ID')})`).join(' + ');
    const totalPrice = cart.reduce((s, c) => s + (c.price * c.qty), 0);
    const totalQty = cart.reduce((s, c) => s + c.qty, 0);
    return {
      game_name: multiGames || fallbackGame,
      package_name: combinedPackage,
      price: totalPrice,
      totalQty
    };
  };

  // Item modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<GameItem | null>(null);

  // Quick Reply modal (Admin only)
  const [showQrModal, setShowQrModal] = useState(false);
  const [editingQr, setEditingQr] = useState<QuickReplyTemplate | null>(null);

  // Customer modal
  const [showCustModal, setShowCustModal] = useState(false);
  const [editingCust, setEditingCust] = useState<UserProfile | null>(null);

  // Edit Paket Joki Modal (Kelola Customer)
  const [showEditJokiModal, setShowEditJokiModal] = useState(false);
  const [editingJokiOrder, setEditingJokiOrder] = useState<GameOrder | null>(null);

  // Staff modal (Admin only)
  const [showStaffModal, setShowStaffModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<UserProfile | null>(null);

  // Order modal (Edit order)
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [editingOrder, setEditingOrder] = useState<GameOrder | null>(null);

  // Lightbox view for payment proof
  const [viewingProofOrder, setViewingProofOrder] = useState<GameOrder | null>(null);

  // Account details overlay modal state
  const [selectedOrderForAccount, setSelectedOrderForAccount] = useState<GameOrder | null>(null);
  const [showPasswordMap, setShowPasswordMap] = useState<Record<string, boolean>>({});

  // Customer search query in admin panel
  const [customerSearchQuery, setCustomerSearchQuery] = useState<string>('');

  // Finance Filter & Add Modal state
  const [financeFilterMode, setFinanceFilterMode] = useState<'ALL' | 'DAILY' | 'MONTHLY' | 'CUSTOM_DATE'>('ALL');
  const [financeCustomDate, setFinanceCustomDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [showFinanceModal, setShowFinanceModal] = useState<boolean>(false);
  const [finType, setFinType] = useState<'INCOME' | 'EXPENSE'>('INCOME');
  const [finCategory, setFinCategory] = useState<string>('Joki Game');
  const [finAmount, setFinAmount] = useState<string>('');
  const [finDesc, setFinDesc] = useState<string>('');
  const [finDate, setFinDate] = useState<string>(new Date().toISOString().split('T')[0]);

  // History Filter states
  const [historyFilterMode, setHistoryFilterMode] = useState<'ALL' | 'DAILY' | 'CUSTOM_DATE'>('ALL');
  const [historyCustomDate, setHistoryCustomDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [historyStatusFilter, setHistoryStatusFilter] = useState<'ALL' | 'SELESAI' | 'PROSES' | 'BATAL'>('ALL');

  // Auto-fill Customer Name in POS form according to sequence code
  useEffect(() => {
    if (posCustType === 'NEW' && !posCustomerName) {
      setPosCustomerName(getNextCustCode());
    }
  }, [posCustType, custCounter]);

  // Sync orderModalCart when editingOrder opens
  useEffect(() => {
    if (showOrderModal && editingOrder) {
      if (orderModalCart.length === 0) {
        setOrderModalCart([{
          id: 'ci-exist-' + Date.now(),
          itemId: '',
          game_name: editingOrder.game_name || 'Mobile Legends',
          package_name: editingOrder.package_name || 'Paket Joki',
          price: editingOrder.price || 0,
          qty: 1
        }]);
      }
    } else if (!showOrderModal) {
      setOrderModalCart([]);
    }
  }, [showOrderModal, editingOrder?.id]);

  // Sync jokiModalCart when editingJokiOrder opens
  useEffect(() => {
    if (showEditJokiModal && editingJokiOrder) {
      if (jokiModalCart.length === 0) {
        setJokiModalCart([{
          id: 'ci-joki-exist-' + Date.now(),
          itemId: '',
          game_name: editingJokiOrder.game_name || 'Mobile Legends',
          package_name: editingJokiOrder.package_name || 'Paket Joki',
          price: editingJokiOrder.price || 0,
          qty: 1
        }]);
      }
    } else if (!showEditJokiModal) {
      setJokiModalCart([]);
    }
  }, [showEditJokiModal, editingJokiOrder?.id]);

  const todayStr = new Date().toISOString().split('T')[0];

  const extractCustCode = (name?: string) => {
    if (!name) return '';
    const match = name.match(/Cust-\d+/i);
    return match ? match[0].toUpperCase() : '';
  };

  const filteredHistoryOrders = adminLiveOrders.filter(o => {
    if (o.status === 'BELUM_ORDER') return false;

    // Date filter
    const oDate = (o.created || o.updated || todayStr).split('T')[0];
    if (historyFilterMode === 'DAILY') {
      if (oDate !== todayStr) return false;
    } else if (historyFilterMode === 'CUSTOM_DATE') {
      if (oDate !== historyCustomDate) return false;
    }

    // Status filter
    if (historyStatusFilter === 'SELESAI' && o.status !== 'SELESAI') return false;
    if (historyStatusFilter === 'BATAL' && o.status !== 'BATAL') return false;
    if (historyStatusFilter === 'PROSES' && (o.status === 'SELESAI' || o.status === 'BATAL')) return false;

    return true;
  });

  const directCustId = (selectedOrderId?.startsWith('direct-') || selectedOrderId?.startsWith('room_')) ? selectedOrderId.replace('direct-', '').replace('room_', '') : null;
  const directCust = directCustId ? users.find(u => u.id === directCustId) : null;
  const foundOrder = orders.find(o => o.id === selectedOrderId || o.customer_id === selectedOrderId || o.id === selectedOrderId.replace(/^room_/, ''));
  const foundConv = allChatConversations.find(c => c.id === selectedOrderId || c.id === `room_${selectedOrderId}` || c.id === selectedOrderId.replace(/^room_/, ''));

  let fallbackOrderFromUser: GameOrder | null = null;
  if (!foundOrder && foundConv) {
    const activeRoom = chats.find(c => c.id === selectedOrderId || c.order_id === selectedOrderId || c.customer_id === selectedOrderId || c.id === `room_${selectedOrderId}`);
    const targetUserId = activeRoom?.customer_id || activeRoom?.customerId;
    if (targetUserId) {
      fallbackOrderFromUser = orders.find(o => o.customer_id === targetUserId) || null;
    } else {
      const matchedUser = users.find(u => u.name?.toLowerCase() === foundConv.name?.toLowerCase() || (foundConv.phone && u.phone === foundConv.phone));
      if (matchedUser) {
        fallbackOrderFromUser = orders.find(o => o.customer_id === matchedUser.id || o.customer_phone === matchedUser.phone) || null;
      }
    }
  }

  const activeOrder = foundOrder || fallbackOrderFromUser || (directCust ? {
    id: 'room_' + directCust.id,
    customer_id: directCust.id,
    customer_name: directCust.name,
    customer_phone: directCust.phone || '',
    game_name: 'Chat Langsung',
    package_name: 'Tanpa Order',
    price: 0,
    status: 'BELUM_ORDER',
    created: directCust.created,
    game_username: '',
    updated: Date.now()
  } as unknown as GameOrder : (foundConv ? {
    id: foundConv.id,
    customer_id: '',
    customer_name: foundConv.name,
    customer_phone: foundConv.phone || '',
    game_name: foundConv.type === 'order' ? (foundConv.tag.includes(' - ') ? foundConv.tag.split(' - ').slice(1).join(' - ') : 'Order Joki') : 'Chat Langsung',
    package_name: 'Proses Admin',
    price: 0,
    status: 'BOOKING',
    created: Date.now(),
    game_username: '',
    updated: Date.now()
  } as unknown as GameOrder : null));
  const targetCustId = activeOrder?.customer_id || ((selectedOrderId.startsWith('direct-') || selectedOrderId.startsWith('room_')) ? selectedOrderId.replace('direct-', '').replace('room_', '') : '');
  const targetCustPhone = activeOrder?.customer_phone || '';
  const targetCustName = activeOrder?.customer_name || '';

  // Pilar 3: Idle disconnect listener for Admin (5 minutes = 300,000 ms)
  const [isAdminIdle, setIsAdminIdle] = useState(false);
  const adminIdleTimerRef = useRef<NodeJS.Timeout | null>(null);
  

  useEffect(() => {
    const resetAdminIdle = () => {
      setIsAdminIdle(false);
      if (adminIdleTimerRef.current) clearTimeout(adminIdleTimerRef.current);
      adminIdleTimerRef.current = setTimeout(() => {
        setIsAdminIdle(true);
      }, 5 * 60 * 1000);
    };

    const events = ['mousemove', 'keydown', 'touchstart', 'click'];
    events.forEach(e => window.addEventListener(e, resetAdminIdle));
    resetAdminIdle();

    return () => {
      if (adminIdleTimerRef.current) clearTimeout(adminIdleTimerRef.current);
      events.forEach(e => window.removeEventListener(e, resetAdminIdle));
    };
  }, []);

  // Compute target room IDs associated with selected conversation using canonical room resolver
  

  // Subcollection real-time room chat listener across all customer room aliases for Admin
  

  
  // PILAR 1: CENTRALIZED STATE - Use activeMessages from AppContext directly
  const orderChats = useMemo(() => {
    return activeMessages || [];
  }, [activeMessages]);


  // Auto scroll to bottom when room messages update
  useEffect(() => {
    if (selectedOrderId && orderChats.length > 0) {
      scrollToBottom();
    }
  }, [selectedOrderId, orderChats.length]);

  const renderStatusBadge = (status: OrderStatus) => {
    switch (status) {
      case 'BELUM_ORDER':
        return <span className="px-2.5 py-1 bg-slate-500/20 text-slate-300 border border-slate-500/40 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">⏳ Belum Order</span>;
      case 'BOOKING':
        return <span className="px-2.5 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">⏳ Booking</span>;
      case 'ANTRIAN_LOGIN':
        return <span className="px-2.5 py-1 bg-blue-500/20 text-blue-300 border border-blue-500/40 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">🕒 Antrian Login</span>;
      case 'PROSES_WORKER':
        return <span className="px-2.5 py-1 bg-emerald-500/20 text-[#00E676] border border-[#00E676]/40 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">⚡ Proses Worker</span>;
      case 'BUTUH_LOGIN_ULANG':
        return <span className="px-2.5 py-1 bg-rose-500/20 text-rose-300 border border-rose-500/40 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">⚠️ Butuh Login Ulang</span>;
      case 'SELESAI':
        return <span className="px-2.5 py-1 bg-emerald-600/20 text-emerald-400 border border-emerald-500/40 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">✓ Selesai</span>;
      case 'BATAL':
        return <span className="px-2.5 py-1 bg-red-500/20 text-red-300 border border-red-500/40 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shadow-sm">✕ Batal / Tolak</span>;
      default:
        return <span className="px-2.5 py-1 bg-slate-700 text-slate-300 rounded-full text-[11px] font-bold">{status}</span>;
    }
  };

  const activeCustId = activeOrder?.customer_id || ((selectedOrderId.startsWith('direct-') || selectedOrderId.startsWith('room_')) ? selectedOrderId.replace('direct-', '').replace('room_', '') : '');
  const activeCustPhone = activeOrder?.customer_phone || '';
  const isMutedActive = isUserMuted(activeCustId) || (activeCustPhone ? isUserMuted(activeCustPhone) : false);
  const muteSecsActive = Math.max(getMuteRemainingSeconds(activeCustId), activeCustPhone ? getMuteRemainingSeconds(activeCustPhone) : 0);

  const selectedChatRoom = chats.find(c => c.id === selectedOrderId || c.order_id === selectedOrderId || c.customer_id === selectedOrderId || c.id === `room_${selectedOrderId}`);

  const activeUser = users.find(u => 
    u.id === activeCustId || 
    (activeCustPhone && u.phone === activeCustPhone) || 
    (u.name && activeOrder?.customer_name && u.name.toLowerCase() === activeOrder.customer_name.toLowerCase())
  );

  const activeCustomerName = selectedChatRoom?.robloxDisplayName || selectedChatRoom?.customer_name || activeUser?.name || activeOrder?.customer_name || 'Customer';
  const rawUsername = selectedChatRoom?.robloxUsername || activeUser?.username || '';
  const isAutoUsername = !rawUsername || /^cust[_\-0-9]/i.test(rawUsername);
  const activeUsername = (!isAutoUsername && rawUsername) ? `@${rawUsername.replace(/^@/, '')}` : '';
  const displayHeaderUsername = activeUsername ? `${activeCustomerName} (${activeUsername})` : activeCustomerName;

  const handleStatusChange = async (chatOrOrderId: string, newStatus: string) => {
    try {
      const { doc, updateDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../../lib/firebase');
      
      // 1. Update Chat Document
      try {
        await updateDoc(doc(db, 'chats', chatOrOrderId), { 
          orderStatus: newStatus, 
          status: newStatus, 
          updatedAt: serverTimestamp() 
        });
      } catch (err) {
        console.warn('Chat doc update failed', err);
      }

      // 2. Update Order Document (If applicable, fallback for direct orders)
      try {
        let orderId = chatOrOrderId;
        if (chatOrOrderId.startsWith('room_')) {
          orderId = chatOrOrderId.replace('room_', '');
        }
        await updateDoc(doc(db, 'orders', orderId), { 
          status: newStatus,
          updated: new Date().toISOString()
        });
      } catch (err) {
        console.warn('Order doc update failed', err);
      }

      // 3. Send Status Notification
      const statusMsg = `📌 [STATUS UPDATE] Status pesanan Anda telah diperbarui menjadi: ${newStatus}`;
      await sendMessage(chatOrOrderId, statusMsg, undefined, undefined, true);

      // 4. If SELESAI, send Review Prompt
      if (newStatus === 'SELESAI') {
        await sendMessage(chatOrOrderId, 'Mohon tinggalkan ulasan untuk pelayanan kami!', undefined, undefined, true, 'review_prompt');
      }
    } catch (error: any) {
      alert("Gagal mengupdate status: " + error.message);
    }
  };

  const handleRequestReview = async () => {
    if (!selectedOrderId) return;
    try {
      await sendMessage(selectedOrderId, 'Mohon tinggalkan ulasan untuk pelayanan kami!', undefined, undefined, true, 'review_prompt');
      alert('Permintaan ulasan telah dikirim ke customer.');
    } catch (err: any) {
      alert("Gagal meminta ulasan: " + (err.message || 'Silakan coba lagi.'));
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId || !chatInput.trim()) return;
    const trimmed = chatInput.trim();
    const matchedQr = quickReplies.find(qr => 
      qr.shortcut.toLowerCase() === trimmed.toLowerCase() || 
      `/${qr.shortcut.toLowerCase()}` === trimmed.toLowerCase()
    );
    if (matchedQr) {
      handleApplyQuickReply(matchedQr.message);
    } else {
      try {
        await sendMessage(selectedOrderId, trimmed);
        setChatInput('');
      } catch (err: any) {
        alert("Gagal mengirim pesan: " + (err.message || 'Silakan coba lagi.'));
      }
    }
  };

  const handleApplyQuickReply = async (qrMessage: string) => {
    if (!isAdmin) {
      alert('Akses Quick Reply hanya untuk Admin.');
      return;
    }
    if (!selectedOrderId) return;
    try {
      await sendMessage(selectedOrderId, qrMessage, undefined, undefined, true);
      setChatInput('');
    } catch (err: any) {
      alert("Gagal mengirim pesan: " + (err.message || 'Silakan coba lagi.'));
    }
  };

  const handlePosSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPosLoading) return;
    
    let effectiveCart = [...posCart];
    if (effectiveCart.length === 0) {
      const selected = items.find(i => i.id === posSelectedItemId) || items[0];
      if (selected) {
        effectiveCart = [{
          id: 'pos-' + Date.now(),
          itemId: selected.id,
          game_name: selected.game_name,
          package_name: selected.package_name,
          price: selected.price,
          qty: 1
        }];
      }
    }

    if (effectiveCart.length === 0) {
      alert('Silakan pilih minimal 1 item katalog joki!');
      return;
    }

    const summary = calcCartSummaryHelper(effectiveCart);

    setIsPosLoading(true);
    try {
      let custUserId = 'cust-manual-' + Date.now();
      let finalCustName = posCustomerName;
      let finalCustPhone = posCustomerPhone;
      let newUserObj: any = null;

      if (posCustType === 'EXISTING') {
        const existingUser = users.find(u => u.id === selectedExistingCustId);
        if (existingUser) {
          custUserId = existingUser.id;
          finalCustName = existingUser.name;
          finalCustPhone = existingUser.phone || posCustomerPhone || '081234567890';
        } else {
          alert('Silakan pilih customer terdaftar terlebih dahulu!');
          setIsPosLoading(false);
          return;
        }
      } else {
        const rawName = posCustomerName.trim() || 'Pelanggan Baru';
        if (posCreateAccount) {
          const custCode = getNextCustCode();
          finalCustName = rawName.startsWith('Cust-') ? rawName : `${custCode} - ${rawName}`;
          const cleanUsername = posUsername.trim().toLowerCase().replace(/[^a-z0-9_]/g, '') || `cust_${custCode.replace('Cust-', '')}`;
          const finalPassword = posPassword.trim() || '123456';
          finalCustPhone = posCustomerPhone.trim() || '081234567890';
          
          newUserObj = {
            id: 'u-cust-' + Date.now(),
            username: cleanUsername,
            password: finalPassword,
            name: finalCustName,
            email: `${cleanUsername}@entongchat.local`,
            phone: finalCustPhone,
            role: 'CUSTOMER',
            created: new Date().toISOString()
          };
          custUserId = newUserObj.id;

          // Save new customer account into Context and Firestore database
          await saveUser(newUserObj);
        } else {
          const custCode = getNextCustCode();
          finalCustName = rawName.startsWith('Cust-') ? rawName : `${custCode} - ${rawName}`;
        }
      }

      // Create new order using AppContext createOrder handler (Grouped under 1 Order ID)
      await createOrder({
        customer_id: custUserId,
        customer_name: finalCustName || 'Pelanggan POS',
        customer_phone: finalCustPhone || '081234567890',
        game_name: summary.game_name,
        package_name: summary.package_name,
        price: summary.price,
        status: 'PROSES_WORKER',
        game_username: posGameUsername || '',
        game_password: posGamePassword || '',
        login_method: 'Moonton',
        note: posNote || '',
        cloud_number: posCloudNumber.trim() || '',
        worker_id: currentUser?.id || '',
        worker_name: currentUser?.name || 'Admin'
      });

      // Record income entry in finance log
      await addFinanceRecord({
        type: 'INCOME',
        category: `Joki ${summary.game_name}`,
        amount: summary.price,
        description: `POS Order (${summary.totalQty} item) oleh ${currentUser?.name || 'Admin'} untuk ${finalCustName}`,
        date: new Date().toISOString().split('T')[0],
        created_by: currentUser?.name || 'Admin'
      });

      alert(`✓ Order POS Berhasil Disimpan!\nCustomer: ${finalCustName}\nTotal Katalog: ${summary.totalQty} item\nTotal Harga: Rp ${summary.price.toLocaleString('id-ID')}\n${posCustType === 'NEW' && posCreateAccount && newUserObj ? `\n🔑 INFORMASI AKUN LOGIN CUSTOMER:\n• Username: ${newUserObj.username}\n• Password: ${newUserObj.password}\n(Silakan berikan informasi ini kepada customer agar bisa login)` : ''}`);

      setPosCart([]);
      setPosCustomerName(getNextCustCode());
      setPosCustomerPhone('');
      setPosCreateAccount(false);
      setPosUsername('');
      setPosPassword('');
      setPosGameUsername('');
      setPosGamePassword('');
      setPosNote('');
      setPosCloudNumber('');
      setActiveMenu('chat');
    } catch (err) {
      console.error('POS Submit Error:', err);
      alert('Gagal memproses order POS. Coba lagi.');
    } finally {
      setIsPosLoading(false);
    }
  };

  return (
    <div className="h-[100dvh] bg-[#0b141a] text-slate-100 flex flex-col md:flex-row font-sans selection:bg-[#00E676] selection:text-[#111b21] overflow-hidden">
      
      {/* ========================================================= */}
      {/* DESKTOP LEFT SIDEBAR (Screen >= 768px)                     */}
      {/* ========================================================= */}
      <aside className={`hidden md:flex ${isSidebarCollapsed ? 'w-20' : 'w-64'} bg-[#111b21] border-r border-slate-800 flex-col shrink-0 transition-all duration-300 relative`}>
        
        {/* Brand Header */}
        <div className={`p-4 border-b border-slate-800 flex items-center ${isSidebarCollapsed ? 'justify-center' : 'justify-between'} bg-[#00E676]/10`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#00E676] text-[#111b21] font-black flex items-center justify-center text-lg shadow shrink-0">
              EC
            </div>
            {!isSidebarCollapsed && (
              <div className="min-w-0">
                <h1 className="text-sm font-black tracking-wider text-[#00E676] truncate">ENTONG STORE</h1>
                <p className="text-[10px] text-slate-400 font-medium truncate">Standard Android Portal</p>
              </div>
            )}
          </div>
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className="p-1.5 bg-[#202c33] hover:bg-slate-700 text-slate-300 hover:text-[#00E676] rounded-lg transition-colors shadow shrink-0"
            title={isSidebarCollapsed ? "Luaskan Sidebar" : "Kecilkan Sidebar"}
          >
            {isSidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto text-xs font-semibold">
          <button
            onClick={() => setActiveMenu('chat')}
            title="Chat"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'justify-between px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'chat' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <div className="flex items-center gap-3">
              <MessageSquare className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>Chat</span>}
            </div>
            {!isSidebarCollapsed && totalUnreadMessages > 0 && (
              <span className="px-2 py-0.5 bg-rose-500 text-white font-black text-[10px] rounded-full shadow-md animate-pulse">
                {totalUnreadMessages}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveMenu('pos')}
            title="Tambah Order"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'pos' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Tambah Order</span>}
          </button>

          <button
            onClick={() => setActiveMenu('orders')}
            title="Database Orderan"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'orders' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Database Orderan</span>}
          </button>

          <button
            onClick={() => setActiveMenu('history')}
            title="Riwayat Orderan"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'history' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <History className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Riwayat Orderan</span>}
          </button>

          <button
            onClick={() => setActiveMenu('customers')}
            title="Kelola Customer"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'customers' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <Users className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Kelola Customer</span>}
          </button>

          <button
            onClick={() => setActiveMenu('staff')}
            title="Kelola Staf"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'staff' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <UserCheck className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Kelola Staf</span>}
          </button>

          <button
            onClick={() => setActiveMenu('items')}
            title="Kelola Paket Joki"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'items' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <Gamepad2 className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Kelola Paket Joki</span>}
          </button>

          <button
            onClick={() => setActiveMenu('reviews')}
            title="Kelola Ulasan Fiktif"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'reviews' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <Star className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Kelola Ulasan</span>}
          </button>

          {isAdmin && (
            <button
              onClick={() => setActiveMenu('qrs')}
              title="Quick Reply"
              className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'qrs' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
            >
              <Zap className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>Quick Reply</span>}
            </button>
          )}

          <button
            onClick={() => setActiveMenu('attendance')}
            title="Absensi Staf"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'attendance' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <Calendar className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Absensi Staf</span>}
          </button>

          <button
            onClick={() => setActiveMenu('finance')}
            title="Keuangan Toko"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'justify-between px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'finance' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <div className="flex items-center gap-3">
              <DollarSign className="w-4 h-4 shrink-0" />
              {!isSidebarCollapsed && <span>Keuangan Toko</span>}
            </div>
            {!isSidebarCollapsed && currentUser?.role !== 'OWNER' && (
              <span className="text-[9px] bg-rose-950/80 text-rose-300 px-1.5 py-0.5 rounded border border-rose-800 font-semibold">Owner</span>
            )}
          </button>

          <button
            onClick={() => setActiveMenu('settings')}
            title="Pengaturan QRIS & Status"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'settings' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Pengaturan QRIS & Status</span>}
          </button>

          <button
            onClick={() => setActiveMenu('database-quota')}
            title="Monitor Kuota DB"
            className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-0 py-3' : 'gap-3 px-3.5 py-2.5'} rounded-xl transition-all ${activeMenu === 'database-quota' ? 'bg-[#00E676] text-[#111b21] font-bold shadow-lg shadow-[#00E676]/20' : 'text-slate-300 hover:bg-[#202c33]'}`}
          >
            <Database className="w-4 h-4 shrink-0" />
            {!isSidebarCollapsed && <span>Monitor Kuota DB</span>}
          </button>
        </nav>

        {/* User Info & Logout */}
        <div className={`p-3.5 border-t border-slate-800 bg-[#0b141a] flex items-center ${isSidebarCollapsed ? 'justify-center' : 'justify-between'}`}>
          {!isSidebarCollapsed && (
            <div className="truncate">
              <span className="text-xs font-bold text-slate-100 block truncate">{currentUser?.name}</span>
              <span className="text-[10px] text-[#00E676] font-semibold uppercase">{currentUser?.role}</span>
            </div>
          )}
          <button
            onClick={logout}
            className="p-2 bg-[#202c33] hover:bg-red-950/60 hover:text-red-400 text-slate-300 rounded-xl transition-colors"
            title="Keluar"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* ========================================================= */}
      {/* MOBILE VIEW (Standard Android / iOS Layout - No Sidebars)   */}
      {/* ========================================================= */}
      <div className="md:hidden flex flex-col h-[100dvh] overflow-hidden shrink-0 w-full">
        
        {/* Mobile Header */}
        <header className="bg-[#111b21] border-b border-slate-800 px-4 py-3 flex items-center justify-between shrink-0 z-30 shadow-md">
          <div className="flex items-center gap-2.5">
            <div className="relative shrink-0">
              {storeAvatarUrl ? (
                <img src={storeAvatarUrl} alt="Store Avatar" className="w-8 h-8 rounded-full object-cover border border-[#00E676]/60 shadow" />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-[#00E676] text-[#111b21] font-extrabold flex items-center justify-center text-xs shadow">
                  EC
                </div>
              )}
              <span className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#111b21] ${adminStatus === 'ONLINE' ? 'bg-[#00E676] animate-pulse' : 'bg-amber-400'}`} />
            </div>
            <div>
              <h1 className="text-xs font-bold text-slate-100">Entong Store Admin</h1>
              <p className="text-[10px] text-[#00E676]">{currentUser?.name} ({currentUser?.role})</p>
            </div>
          </div>
          <button onClick={logout} className="p-1.5 bg-[#202c33] text-slate-300 rounded-lg">
            <LogOut className="w-4 h-4" />
          </button>
        </header>

        {/* Mobile Content Area */}
        <div className={`flex-1 overflow-hidden min-h-0 flex flex-col ${mobileTab === 'chat' && mobileChatView === 'ROOM' ? 'p-0 bg-[#0b141a]' : 'p-3 overflow-y-auto'}`}>
          
          {/* Back button for Manage Sub-views */}
          {['customers', 'items', 'qrs', 'attendance', 'finance', 'settings'].includes(mobileTab) && (
            <button
              onClick={() => setMobileTab('manage')}
              className="mb-3 px-3 py-1.5 bg-[#202c33] hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-xl flex items-center gap-1.5 border border-slate-700 w-fit shadow"
            >
              ← Kembali ke Menu Manage
            </button>
          )}

          {mobileTab === 'chat' && (
            <div className={mobileChatView === 'ROOM' ? "flex flex-col flex-1 min-h-0 w-full bg-[#0b141a] overflow-hidden" : "flex flex-col flex-1 min-h-0 w-full overflow-hidden"}>
              {mobileChatView === 'LIST' || !activeOrder ? (
                /* LIST CHAT VIEW (WHATSAPP STYLE FOR MOBILE) */
                <div className="flex-1 flex flex-col bg-[#111b21] rounded-2xl border border-slate-800 overflow-hidden">
                  {/* Top Search & Filter Bar */}
                  <div className="p-3 border-b border-slate-800 space-y-2">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        value={chatSearchQuery}
                        onChange={e => setChatSearchQuery(e.target.value)}
                        placeholder="Cari chat atau customer..."
                        className="w-full pl-9 pr-3 py-2 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00E676]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#202c33] rounded-xl border border-slate-700 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setChatFilterTab('all')}
                        className={`py-1.5 px-2 rounded-lg transition-all text-center ${
                          chatFilterTab === 'all'
                            ? 'bg-[#00E676] text-[#111b21] font-extrabold shadow'
                            : 'text-slate-300 hover:text-slate-100'
                        }`}
                      >
                        Semua ({allChatConversations.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setChatFilterTab('unread')}
                        className={`py-1.5 px-2 rounded-lg transition-all text-center flex items-center justify-center gap-1.5 ${
                          chatFilterTab === 'unread'
                            ? 'bg-rose-500 text-white font-extrabold shadow'
                            : 'text-slate-300 hover:text-rose-400'
                        }`}
                      >
                        <span>Belum Dibaca</span>
                        {unreadConversations.length > 0 && (
                          <span className="px-1.5 py-0.2 bg-white text-rose-600 font-extrabold text-[10px] rounded-full">
                            {unreadConversations.length}
                          </span>
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={handlePurgeEmptyChats}
                      disabled={isPurgingChats}
                      className="w-full py-1.5 px-2 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95"
                    >
                      {isPurgingChats ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-rose-400" />
                      ) : (
                        <span>🧹 Bersihkan Chat Kosong ("Chat dimulai")</span>
                      )}
                    </button>
                  </div>

                  {/* Conversation List */}
                  <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
                    {filteredConversations.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        {chatFilterTab === 'unread' ? 'Semua pesan sudah dibaca Admin ✨' : 'Belum ada obrolan chat.'}
                      </div>
                    ) : (
                      filteredConversations.map(conv => {
                        const isSelected = conv.id === selectedOrderId;

                        return (
                          <div
                            key={conv.id}
                            onClick={() => handleSelectConversationItem(conv)}
                            className={`p-3.5 cursor-pointer transition-all flex items-center gap-3 relative border-l-4 ${
                              isSelected
                                ? 'bg-[#202c33] border-[#00E676]'
                                : conv.unreadCount > 0
                                ? 'bg-emerald-950/20 border-emerald-500/60 hover:bg-emerald-900/30'
                                : 'border-transparent hover:bg-[#202c33]/50'
                            }`}
                          >
                            <div className="w-10 h-10 rounded-full bg-[#005C4B] text-white font-bold flex items-center justify-center shrink-0 relative">
                              {String(conv?.name || 'A')?.charAt?.(0)?.toUpperCase?.()}
                              {conv.unreadCount > 0 && (
                                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-emerald-500 rounded-full border-2 border-[#111b21]" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between mb-0.5 gap-1">
                                <div className="flex flex-col truncate">
                                  <h4 className={`text-xs truncate ${conv.unreadCount > 0 ? 'font-black text-emerald-300' : 'font-bold text-slate-100'}`}>
                                    {conv.name}
                                  </h4>
                                  {renderWaStatusBadge(getConvStatus(conv))}
                                </div>
                                <span className="text-[10px] text-slate-400 shrink-0">
                                  {conv.lastChat ? formatChatTime(conv.lastChat.created) : ''}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-1 mt-0.5">
                                <p className={`text-[11px] truncate ${conv.unreadCount > 0 ? 'font-bold text-slate-200' : 'text-slate-400'}`}>
                                  {conv.lastChat ? conv.lastChat.message : (conv.type === 'direct' ? 'Chat langsung' : conv.tag)}
                                </p>
                                {conv.unreadCount > 0 && (
                                  <span className="px-2 py-0.5 bg-emerald-500 text-slate-950 font-black text-[10px] rounded-full shrink-0 shadow-lg">
                                    {conv.unreadCount}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col bg-[#0b141a] w-full h-[calc(100vh-130px)] md:h-full overflow-hidden pb-12 md:pb-0">
                  {/* Header with Back Button (3 Baris Compact untuk Mobile) */}
                  <div className="bg-[#111b21] p-2.5 border-b border-slate-800 text-xs flex flex-col gap-1.5 shadow-md shrink-0 z-10 flex-none">
                    {/* Baris 1: Tombol Navigasi & Aksi / Badge */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setMobileChatView('LIST')}
                        className="px-2.5 py-1 bg-[#202c33] hover:bg-slate-700 text-slate-200 font-extrabold rounded-lg text-xs shrink-0 border border-slate-700"
                      >
                        ← Kembali ke List
                      </button>
                      {isOwner ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDeleteChat(activeOrder.id)}
                            className="p-1 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white rounded-lg border border-red-500/35 transition-colors text-[10px] font-bold"
                            title="Hapus Semua Chat"
                          >
                            <Trash2 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={handleRequestReview}
                            className="px-2 py-1 bg-amber-500/20 hover:bg-amber-500 text-amber-400 hover:text-white rounded-lg border border-amber-500/30 transition-colors text-[10px] font-bold shadow flex items-center gap-1"
                            title="Minta Ulasan dari Customer"
                          >
                            ⭐ Minta Ulasan
                          </button>
                          <select
                            value={
                              activeOrder.status === 'BELUM_ORDER' ? 'NEW' :
                              activeOrder.status === 'PROSES_WORKER' ? 'PROSES PUSH' :
                              activeOrder.status === 'BATAL' ? 'CANCEL' :
                              (activeOrder.status || 'NEW')
                            }
                            onChange={e => handleStatusChange(activeOrder.id, e.target.value)}
                            className="bg-[#202c33] border border-slate-700 text-[10px] text-[#00E676] rounded-md px-1.5 py-0.5 font-bold shadow cursor-pointer max-w-[100px] truncate"
                          >
                            <option value="NEW">NEW</option>
                            <option value="BOOKING">BOOKING</option>
                            <option value="PROSES PUSH">PROSES PUSH</option>
                            <option value="SELESAI">SELESAI</option>
                            <option value="CANCEL">CANCEL</option>
                          </select>
                        </div>
                      ) : (
                        renderStatusBadge(activeOrder.status)
                      )}
                    </div>
                    {/* Baris 2: Data Customer */}
                    <div className="min-w-0 block truncate text-xs font-bold text-slate-100">
                      <span className="text-slate-400 font-normal">Customer:</span>{' '}
                      <span className="text-[#00E676] font-extrabold">{displayHeaderUsername}</span>
                    </div>
                    {/* Baris 3: Detail Paket */}
                    <div className="min-w-0 block truncate text-[10px] text-emerald-400">
                      🎮 {activeOrder.game_name} — {activeOrder.package_name}
                    </div>
                  </div>

                  {/* Cek Bukti Pembayaran Button in Admin Chat Panel */}
                  {(() => {
                    const matchingOrder = orders.find(o => o.id === selectedOrderId || o.customer_id === activeCustId);
                    const proofUrl = activeOrder.proofOfPayment || activeOrder.payment_proof || matchingOrder?.proofOfPayment || matchingOrder?.payment_proof;
                    const targetOrderForProof = foundOrder || matchingOrder || activeOrder;
                    return (
                      <div className="bg-[#202c33] px-3 py-1.5 border-b border-slate-800 flex items-center justify-between text-xs shrink-0 z-10 flex-none">
                        <div className="flex items-center gap-1.5 text-slate-300">
                          <CreditCard className="w-3.5 h-3.5 text-[#00E676]" />
                          {targetOrderForProof.status === 'BATAL' || targetOrderForProof.status === 'CANCEL' || (targetOrderForProof as any).orderStatus === 'CANCEL' ? (
                            <span className="text-red-400 font-extrabold">🔴 DIBATALKAN</span>
                          ) : (targetOrderForProof as any).paymentStatus === 'PAID' || ['BOOKING', 'PROSES PUSH', 'PROSES_WORKER', 'SELESAI'].includes(targetOrderForProof.status) ? (
                            <span className="text-emerald-400 font-extrabold">✓ LUNAS</span>
                          ) : (
                            <span className="text-amber-400 font-extrabold animate-pulse">⏳ Menunggu Verifikasi</span>
                          )}
                        </div>
                        {proofUrl ? (
                          <button
                            type="button"
                            onClick={() => setViewingProofOrder(targetOrderForProof as GameOrder)}
                            className="px-2.5 py-1 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-black rounded-lg text-xs flex items-center gap-1 shadow transition-transform active:scale-95 animate-pulse"
                          >
                            <FileText className="w-3.5 h-3.5" /> 💳 Cek Bukti
                          </button>
                        ) : (
                          <span className="text-[10px] text-amber-400 italic">Belum ada bukti</span>
                        )}
                      </div>
                    );
                  })()}

                  {/* Customer Notes Feature (Searchable) */}
                  <div className="bg-[#1f2c34] px-3 py-2 border-b border-slate-700/80 flex flex-col gap-1.5 text-xs shrink-0 z-10 flex-none">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-amber-400 flex items-center gap-1.5 text-[11px]">
                        📝 Catatan Pelanggan (Searchable)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          saveChatNote(selectedOrderId, currentChatNoteInput);
                          alert('Catatan pelanggan berhasil disimpan!');
                        }}
                        className="px-2.5 py-1 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-bold text-[10px] rounded-lg shadow transition-all"
                      >
                        Simpan Catatan
                      </button>
                    </div>
                    <input
                      type="text"
                      value={currentChatNoteInput}
                      onChange={e => setCurrentChatNoteInput(e.target.value)}
                      placeholder="Tulis catatan khusus (cth: VIP, suka diskon, request khusus)..."
                      className="w-full px-2.5 py-1.5 bg-[#2a3942] border border-slate-600 rounded-lg text-slate-100 text-xs focus:outline-none focus:border-[#00E676]"
                    />
                  </div>

                  {/* Chat Bubbles */}
                  <div className="flex-1 p-3 overflow-y-auto space-y-2 bg-[#0b141a]" style={{ backgroundImage: 'radial-gradient(circle, #202c33 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
                    {activeOrder.status === 'SELESAI' && (
                      <div className="bg-emerald-950/90 border border-emerald-500/50 p-2.5 rounded-xl text-center text-xs text-emerald-200 font-bold mb-2 shadow-lg flex items-center justify-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#00E676] animate-pulse shrink-0" />
                        <span>✅ ORDER SELESAI — Seluruh riwayat chat ini akan dibersihkan otomatis dari database setelah 1 jam.</span>
                      </div>
                    )}
                    {orderChats.map(c => {
                      const isSystemMsg = !!(c.message && (c.message.includes('STATUS UPDATE') || c.message.includes('UPDATE STATUS') || c.message.includes('STATUS ORDER') || c.message.includes('[STATUS')));
                      if (isSystemMsg) {
                        const cleanMsg = c.message.replace(/^📋\s*STATUS\s*(UPDATE|ORDER)\s*#[^\n]*\n?/gi, '').trim() || c.message;
                        return (
                          <div key={c.id} className="flex justify-center my-1.5 px-2 w-full">
                            <div className="bg-[#111b21] border border-emerald-500/30 rounded-xl px-3 py-1.5 max-w-xs sm:max-w-sm text-center shadow-sm">
                              <div className="flex items-center justify-center gap-1.5 text-[#00E676] font-bold text-[10px] uppercase tracking-wider mb-0.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#00E676] animate-pulse" />
                                <span>STATUS ORDER</span>
                              </div>
                              <div className="text-slate-200 text-[11px] font-medium leading-snug whitespace-pre-wrap">
                                {renderMessageText(cleanMsg)}
                              </div>
                              <div className="text-[9px] text-emerald-400/60 mt-1">
                                {formatChatTime(c.created)}
                              </div>
                            </div>
                          </div>
                        );
                      }

                      const isMe = c.sender_role !== 'CUSTOMER';
                      const bubbleBg = c.is_quick_reply
                        ? 'bg-gradient-to-r from-emerald-950 to-teal-950 border border-emerald-500/70 text-emerald-50 shadow-xl'
                        : (isMe ? 'bg-[#005C4B] text-white rounded-br-none' : 'bg-[#202c33] text-slate-100 rounded-bl-none border border-slate-700');
                      return (
                        <div key={c.id} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                          <div className={`relative group max-w-[85%] rounded-2xl px-3.5 py-2 text-xs shadow-md ${bubbleBg}`}>
                            {(() => {
                              const isOwner = c.sender_role === 'OWNER' || c.sender_name === 'Ceo Entong' || c.sender_id === 'u-owner-own';
                              let senderDisplay = c.sender_name;
                              if (c.sender_role === 'CUSTOMER') {
                                const matched = users.find(u => 
                                  u.id === c.sender_id || 
                                  (u.username && c.sender_name && u.username.toLowerCase() === c.sender_name.toLowerCase()) ||
                                  (u.name && c.sender_name && u.name.toLowerCase() === c.sender_name.toLowerCase())
                                );
                                if (matched) {
                                  senderDisplay = matched.name;
                                }
                              }
                              return (
                                <div className={`text-[9px] font-bold mb-0.5 flex items-center gap-1 ${isOwner ? 'text-amber-400 font-extrabold' : 'text-emerald-300'}`}>
                                  {isOwner ? '👑 Ceo Entong (Owner)' : `${senderDisplay} (${c.sender_role})`}
                                </div>
                              );
                            })()}

                            {c.message && <div>{renderMessageText(c.message)}</div>}

                            {c.is_quick_reply && (
                              <div className="text-[9px] font-bold text-emerald-400 mt-1 uppercase tracking-wider flex items-center gap-1 border-t border-emerald-500/30 pt-1">
                                <span>⚡ Sistem • Pesan Otomatis</span>
                              </div>
                            )}
                            
                            {/* Media Attachments */}
                            {c.media_url && (
                              <div className="my-1.5 max-w-xs">
                                {c.media_type === 'IMAGE' ? (
                                  <img
                                    src={c.media_url}
                                    alt="Foto Chat"
                                    onClick={() => setExpandedMediaUrl(c.media_url!)}
                                    className="w-full max-h-52 object-cover rounded-xl border border-slate-700/80 cursor-pointer hover:opacity-90 transition-opacity shadow"
                                  />
                                ) : (
                                  <video
                                    src={c.media_url}
                                    controls
                                    className="w-full max-h-52 rounded-xl border border-slate-700/80 bg-black shadow"
                                  />
                                )}
                              </div>
                            )}

                            <div className="text-[9px] text-right mt-1 flex items-center justify-end gap-1">
                              <span className={isMe ? 'text-emerald-200' : 'text-slate-400'}>
                                {formatChatTime(c.created)}
                              </span>
                              {isMe && (
                                <span className={`font-bold ${c.is_read ? 'text-[#00E676]' : 'text-emerald-200/60'}`} title={c.is_read ? 'Pesan telah dibaca' : 'Pesan belum dibaca'}>
                                  {c.is_read ? '✓✓' : '✓'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                    <div ref={adminChatEndRef} />
                  </div>

                  {/* Quick Reply (Admin only) */}
                  {isAdmin && quickReplies.length > 0 && (
                    <div className="bg-[#111b21] px-2 py-1.5 border-t border-slate-800 flex gap-1.5 overflow-x-auto shrink-0 z-10 flex-none">
                      {quickReplies.map(qr => (
                        <button
                          key={qr.id}
                          onClick={() => handleApplyQuickReply(qr.message)}
                          className="px-2.5 py-1 bg-[#202c33] hover:bg-slate-700 text-[#00E676] rounded-lg text-[10px] whitespace-nowrap border border-slate-700 shrink-0 font-medium"
                        >
                          ⚡ {qr.title}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Chat Input */}
                  <form onSubmit={handleSendMessage} className="bg-[#111b21] p-2 flex items-center gap-2 border-t border-slate-800 shrink-0 z-10 flex-none">
                    <input
                      type="file"
                      ref={fileInputAdminRef}
                      onChange={handleAdminMediaUpload}
                      accept="image/*,video/*"
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputAdminRef.current?.click()}
                      disabled={isUploadingAdminMedia}
                      className="p-2 bg-[#202c33] hover:bg-slate-700 text-slate-300 hover:text-[#00E676] rounded-xl border border-slate-700 transition-colors shrink-0"
                      title="Kirim Foto / Video"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>

                    <input
                      type="text"
                      value={chatInput}
                      onChange={e => setChatInput(e.target.value)}
                      placeholder="Balas WhatsApp..."
                      className="flex-1 px-3 py-2 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                    />
                    <button type="submit" className="p-2 bg-[#00E676] text-[#111b21] rounded-xl font-bold shadow shrink-0">
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {mobileTab === 'orders' && (
            <div className="space-y-3 pb-20">
              <h2 className="text-sm font-bold text-slate-100">Database Orderan Joki</h2>
              {adminLiveOrders.filter(o => o.status !== 'BELUM_ORDER').map(o => (
                <div key={o.id} className="bg-[#111b21] border border-slate-800 p-3.5 rounded-xl space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-[#00E676]">#{o.id}</span>
                    <div>{renderStatusBadge(o.status)}</div>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-100">{o.customer_name}</span> ({o.customer_phone})
                    <p className="text-slate-400">{o.game_name} - {o.package_name}</p>
                    <p className="text-emerald-400 font-bold mt-1">Rp {(o?.price ?? 0)?.toLocaleString?.('id-ID')}</p>
                  </div>
                  {isOwner && (
                    <div className="flex gap-2 pt-1">
                      <select
                        value={o.status}
                        onChange={e => updateOrderStatus(o.id, e.target.value as OrderStatus)}
                        className="flex-1 bg-[#202c33] border border-slate-700 text-xs rounded-xl p-2 text-emerald-400 font-bold shadow"
                      >
                        <option value="BOOKING">⏳ BOOKING</option>
                        <option value="ANTRIAN_LOGIN">🕒 ANTRIAN LOGIN</option>
                        <option value="PROSES_WORKER">⚡ PROSES WORKER</option>
                        <option value="BUTUH_LOGIN_ULANG">⚠️ BUTUH LOGIN ULANG</option>
                        <option value="SELESAI">✓ SELESAI</option>
                        <option value="BATAL">✕ BATAL</option>
                      </select>
                      <button
                        onClick={() => {
                          setEditingOrder(o);
                          setShowOrderModal(true);
                        }}
                        className="px-3 py-1.5 bg-[#202c33] text-amber-400 rounded-lg font-bold"
                      >
                        Edit
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {mobileTab === 'history' && (
            <div className="space-y-3 pb-20">
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <History className="w-4 h-4 text-[#00E676]" /> Riwayat Orderan Masuk Toko
              </h2>

              {/* Mobile History Filters */}
              <div className="bg-[#111b21] border border-slate-800 p-3 rounded-xl space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-1 bg-[#202c33] p-1 rounded-lg font-bold text-[11px]">
                  <button
                    onClick={() => setHistoryFilterMode('ALL')}
                    className={`py-1 rounded text-center ${historyFilterMode === 'ALL' ? 'bg-[#00E676] text-[#111b21]' : 'text-slate-300'}`}
                  >
                    Semua
                  </button>
                  <button
                    onClick={() => setHistoryFilterMode('DAILY')}
                    className={`py-1 rounded text-center ${historyFilterMode === 'DAILY' ? 'bg-[#00E676] text-[#111b21]' : 'text-slate-300'}`}
                  >
                    Hari Ini
                  </button>
                  <button
                    onClick={() => setHistoryFilterMode('CUSTOM_DATE')}
                    className={`py-1 rounded text-center ${historyFilterMode === 'CUSTOM_DATE' ? 'bg-[#00E676] text-[#111b21]' : 'text-slate-300'}`}
                  >
                    Tanggal
                  </button>
                </div>

                {historyFilterMode === 'CUSTOM_DATE' && (
                  <input
                    type="date"
                    value={historyCustomDate}
                    onChange={e => setHistoryCustomDate(e.target.value)}
                    className="w-full p-2 bg-[#202c33] border border-slate-700 rounded-lg text-slate-100 text-xs"
                  />
                )}

                <select
                  value={historyStatusFilter}
                  onChange={e => setHistoryStatusFilter(e.target.value as any)}
                  className="w-full p-2 bg-[#202c33] border border-slate-700 rounded-lg text-slate-100 font-bold text-xs"
                >
                  <option value="ALL">Semua Status Order</option>
                  <option value="SELESAI">Selesai</option>
                  <option value="PROSES">Dalam Proses</option>
                  <option value="BATAL">Batal</option>
                </select>
              </div>

              {filteredHistoryOrders.length === 0 ? (
                <div className="p-6 bg-[#111b21] rounded-2xl border border-slate-800 text-center text-slate-400 text-xs italic">
                  Belum ada riwayat orderan untuk filter yang dipilih.
                </div>
              ) : (
                filteredHistoryOrders.map(o => (
                  <div key={o.id} className="bg-[#111b21] border border-slate-800 p-3.5 rounded-xl space-y-2 text-xs shadow-md">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-[#00E676]">#{o.id}</span>
                      <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${o.status === 'SELESAI' ? 'bg-emerald-500/20 text-[#00E676]' : o.status === 'BATAL' ? 'bg-rose-500/20 text-rose-400' : 'bg-amber-500/20 text-amber-300'}`}>
                        {o.status}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-100">{o.customer_name}</span> ({o.customer_phone})
                      <p className="text-slate-400">{o.game_name} - {o.package_name}</p>
                      <p className="text-emerald-400 font-bold mt-1">Rp {(o?.price ?? 0)?.toLocaleString?.('id-ID')}</p>
                      <p className="text-slate-500 text-[10px] mt-0.5">{(o?.created || o?.updated ? new Date(o.created || o.updated)?.toLocaleString?.('id-ID') : '-')}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Manage Hub Screen on Mobile */}
          {mobileTab === 'manage' && (
            <div className="space-y-4 pb-20">
              <div className="bg-[#111b21] border border-slate-800 p-4 rounded-2xl shadow-lg">
                <h2 className="text-base font-black text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#00E676]" /> Kelola Toko & Fitur Staf
                </h2>
                <p className="text-xs text-slate-400 mt-1">Pilih menu manajemen di bawah untuk mengoperasikan toko.</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setMobileTab('customers')}
                  className="bg-[#111b21] hover:bg-[#202c33] border border-slate-800 p-4 rounded-2xl flex flex-col items-center text-center gap-2 transition-all shadow-md active:scale-95"
                >
                  <div className="p-3 bg-[#00E676]/20 text-[#00E676] rounded-xl border border-[#00E676]/30">
                    <Users className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-bold text-slate-100">Database Pelanggan</span>
                  <span className="text-[10px] text-slate-400">{uniqueChats.length} Terdaftar</span>
                </button>

                {isOwner ? (
                  <button
                    onClick={() => setMobileTab('items')}
                    className="bg-[#111b21] hover:bg-[#202c33] border border-slate-800 p-4 rounded-2xl flex flex-col items-center text-center gap-2 transition-all shadow-md active:scale-95"
                  >
                    <div className="p-3 bg-blue-500/20 text-blue-400 rounded-xl border border-blue-500/30">
                      <Gamepad2 className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-bold text-slate-100">Paket Joki</span>
                    <span className="text-[10px] text-slate-400">{items.length} Katalog</span>
                  </button>
                ) : (
                  <button
                    onClick={() => alert('Akses Ditolak: Fitur Kelola Katalog Joki hanya diperuntukkan bagi OWNER (Ceo Entong)!')}
                    className="bg-[#111b21]/40 border border-slate-800/60 p-4 rounded-2xl flex flex-col items-center text-center gap-2 opacity-50 cursor-not-allowed"
                  >
                    <div className="p-3 bg-slate-800 text-slate-400 rounded-xl">
                      <Lock className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-bold text-slate-400">Paket Joki</span>
                    <span className="text-[10px] text-slate-500">Akses Terkunci</span>
                  </button>
                )}

                <button
                  onClick={() => setMobileTab('qrs')}
                  className="bg-[#111b21] hover:bg-[#202c33] border border-slate-800 p-4 rounded-2xl flex flex-col items-center text-center gap-2 transition-all shadow-md active:scale-95"
                >
                  <div className="p-3 bg-amber-500/20 text-amber-400 rounded-xl border border-amber-500/30">
                    <Zap className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-bold text-slate-100">Quick Reply Chat</span>
                  <span className="text-[10px] text-slate-400">{quickReplies.length} Template</span>
                </button>

                <button
                  onClick={() => setMobileTab('attendance')}
                  className="bg-[#111b21] hover:bg-[#202c33] border border-slate-800 p-4 rounded-2xl flex flex-col items-center text-center gap-2 transition-all shadow-md active:scale-95"
                >
                  <div className="p-3 bg-emerald-500/20 text-[#00E676] rounded-xl border border-emerald-500/30">
                    <Calendar className="w-6 h-6" />
                  </div>
                  <span className="text-xs font-bold text-slate-100">Absensi Staff</span>
                  <span className="text-[10px] text-slate-400">Check-In Harian</span>
                </button>

                {isOwner ? (
                  <button
                    onClick={() => setMobileTab('finance')}
                    className="bg-[#111b21] hover:bg-[#202c33] border border-slate-800 p-4 rounded-2xl flex flex-col items-center text-center gap-2 transition-all shadow-md active:scale-95 col-span-2"
                  >
                    <div className="p-3 bg-purple-500/20 text-purple-400 rounded-xl border border-purple-500/30">
                      <DollarSign className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-bold text-slate-100">Keuangan Toko</span>
                    <span className="text-[10px] text-slate-400">Laporan Pemasukan, Pengeluaran & Profit</span>
                  </button>
                ) : (
                  <button
                    onClick={() => alert('Akses Ditolak: Fitur Keuangan Toko hanya diperuntukkan bagi OWNER (Ceo Entong)!')}
                    className="bg-[#111b21]/40 border border-slate-800/60 p-4 rounded-2xl flex flex-col items-center text-center gap-2 opacity-50 cursor-not-allowed col-span-2"
                  >
                    <div className="p-3 bg-slate-800 text-slate-400 rounded-xl">
                      <Lock className="w-6 h-6" />
                    </div>
                    <span className="text-xs font-bold text-slate-400">Keuangan Toko (Akses Terbatas)</span>
                    <span className="text-[10px] text-slate-500">Hanya untuk OWNER</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {mobileTab === 'customers' && (
            <div className="space-y-3 pb-20">
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#00E676]" /> Database Pelanggan Toko
              </h2>
              <div className="space-y-2">
                {users.filter(u => u.role === 'CUSTOMER').map(u => (
                  <div key={u.id} className="bg-[#111b21] p-3.5 rounded-xl border border-slate-800 space-y-1 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-slate-100">{u.name}</span>
                      <span className="text-[10px] bg-[#202c33] text-emerald-400 px-2 py-0.5 rounded-full font-mono">{u.username}</span>
                    </div>
                    <div className="text-slate-400">WhatsApp: {u.phone || '—'}</div>
                    <div className="text-slate-500 text-[10px]">Terdaftar: {formatDate(u.created)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mobileTab === 'items' && (
            <div className="space-y-3 pb-20">
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-[#00E676]" /> Kelola Paket Joki Game
              </h2>
              <div className="space-y-2">
                {items.map(item => (
                  <div key={item.id} className="bg-[#111b21] p-3.5 rounded-xl border border-slate-800 flex justify-between items-center text-xs">
                    <div>
                      <div className="font-bold text-slate-100">{item.game_name}</div>
                      <div className="text-slate-400">{item.package_name}</div>
                      <div className="text-[#00E676] font-bold mt-0.5">Rp {(item?.price ?? 0)?.toLocaleString?.('id-ID')}</div>
                    </div>
                    <span className="px-2 py-1 bg-[#202c33] text-slate-300 rounded text-[10px] font-bold">{item.category}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mobileTab === 'qrs' && (
            <div className="space-y-3 pb-20">
              <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Zap className="w-4 h-4 text-[#00E676]" /> Template Quick Reply
              </h2>
              <div className="space-y-2">
                {quickReplies.map(qr => (
                  <div key={qr.id} className="bg-[#111b21] p-3.5 rounded-xl border border-slate-800 space-y-1 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-slate-100">{qr.title}</span>
                      <span className="text-[10px] bg-[#202c33] text-[#00E676] px-2 py-0.5 rounded font-mono">{qr.shortcut}</span>
                    </div>
                    <p className="text-slate-300 bg-[#202c33]/50 p-2 rounded-lg text-[11px] whitespace-pre-wrap">{qr.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mobileTab === 'attendance' && (() => {
            const todayStr = new Date().toISOString().split('T')[0];
            const todayRecord = attendance.find(a => a.staff_id === currentUser?.id && a.date === todayStr);
            return (
              <div className="space-y-3 pb-20">
                <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#00E676]" /> Absensi Staff Toko
                </h2>
                
                <div className="bg-[#111b21] border border-slate-800 p-4 rounded-xl text-xs space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-400 font-medium">Status Absen Hari Ini:</span>
                    {todayRecord ? (
                      todayRecord.check_out ? (
                        <span className="px-2 py-0.5 bg-emerald-500/20 text-[#00E676] rounded font-bold uppercase text-[10px]">SELESAI KERJA</span>
                      ) : (
                        <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded font-bold uppercase text-[10px]">SEDANG BEKERJA</span>
                      )
                    ) : (
                      <span className="px-2 py-0.5 bg-rose-500/20 text-rose-400 rounded font-bold uppercase text-[10px]">BELUM MASUK</span>
                    )}
                  </div>
                  {todayRecord && (
                    <div className="grid grid-cols-2 gap-2 bg-[#202c33]/50 p-2 rounded-lg text-slate-300">
                      <div>
                        <span className="text-[10px] text-slate-500 block">Jam Masuk</span>
                        <span className="font-bold text-[#00E676]">{todayRecord.check_in}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 block">Jam Pulang</span>
                        <span className="font-bold text-sky-400">{todayRecord.check_out || '—'}</span>
                      </div>
                    </div>
                  )}
                </div>

                {!todayRecord ? (
                  <button
                    onClick={() => currentUser && checkInStaff(currentUser.id, currentUser.name)}
                    className="w-full py-3 bg-[#00E676] text-[#111b21] font-bold rounded-xl text-xs shadow-md flex items-center justify-center gap-2 transition-all active:scale-95"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Absen Masuk (Check-In) Hari Ini
                  </button>
                ) : !todayRecord.check_out ? (
                  <button
                    onClick={() => currentUser && checkOutStaff(currentUser.id)}
                    className="w-full py-3 bg-sky-500 text-white font-bold rounded-xl text-xs shadow-md flex items-center justify-center gap-2 transition-all active:scale-95"
                  >
                    <LogOut className="w-4 h-4" /> Absen Pulang (Check-Out) Hari Ini
                  </button>
                ) : (
                  <div className="w-full py-3 bg-[#202c33] text-slate-400 font-bold rounded-xl text-xs flex items-center justify-center gap-2 border border-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Sudah Selesai Absen Hari Ini
                  </div>
                )}

                <div className="space-y-2 pt-2">
                  <div className="text-xs font-bold text-slate-400">Riwayat Absensi Semua Staff:</div>
                  {attendance.length === 0 ? (
                    <div className="p-4 bg-[#111b21] rounded-xl border border-slate-800 text-center text-slate-500 text-xs italic">
                      Belum ada data absensi.
                    </div>
                  ) : (
                    attendance.map(a => (
                      <div key={a.id} className="bg-[#111b21] p-3 rounded-xl border border-slate-800 text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-100">{a.staff_name}</span>
                          <span className="px-2 py-0.5 bg-emerald-500/20 text-[#00E676] rounded text-[9px] font-bold">{a.status}</span>
                        </div>
                        <div className="text-slate-400 text-[11px] flex justify-between">
                          <span>Tanggal: {a.date}</span>
                          <span>In: <strong className="text-emerald-400">{a.check_in}</strong> | Out: <strong className="text-sky-400">{a.check_out || '—'}</strong></span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })()}

          {mobileTab === 'finance' && (
            currentUser?.role !== 'OWNER' ? (
              <div className="bg-[#111b21] p-6 rounded-2xl border border-rose-500/40 text-center space-y-3 shadow-xl my-4">
                <div className="w-12 h-12 rounded-2xl bg-rose-950 text-rose-400 mx-auto flex items-center justify-center border border-rose-500/50">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-100">Akses Terbatas Keuangan Toko</h3>
                <p className="text-xs text-slate-400">
                  Laporan Keuangan Toko hanya dapat diakses oleh <strong className="text-rose-400">Role OWNER</strong> (Ceo Entong).
                </p>
                <div className="p-2 bg-[#202c33] rounded-xl text-xs text-slate-400">
                  Role Anda: <span className="font-bold text-[#00E676]">{currentUser?.role || 'GUEST'}</span>
                </div>
              </div>
            ) : (
              <div className="space-y-3 pb-20">
                <div className="flex justify-between items-center">
                  <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-[#00E676]" /> Keuangan Toko
                  </h2>
                  <button
                    onClick={() => setShowFinanceModal(true)}
                    className="px-3 py-1.5 bg-[#00E676] text-[#111b21] font-bold text-xs rounded-xl shadow"
                  >
                    + Catat
                  </button>
                </div>

                <div className="bg-[#111b21] p-3 rounded-xl border border-slate-800 space-y-2 text-xs">
                  <div className="text-[#00E676] font-bold">Total Record: {finance.length} Transaksi</div>
                </div>
              </div>
            )
          )}

          {mobileTab === 'pos' && (
            <div className="pb-20">
              <h2 className="text-sm font-bold text-slate-100 mb-3 flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#00E676]" /> Tambah Order (POS)
              </h2>
              <form onSubmit={handlePosSubmit} className="space-y-3 bg-[#111b21] p-4 rounded-2xl border border-slate-800 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Nama Customer</label>
                  <input
                    type="text"
                    required
                    value={posCustomerName}
                    onChange={e => setPosCustomerName(e.target.value)}
                    placeholder="Nama Pelanggan"
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">No WhatsApp</label>
                  <input
                    type="tel"
                    required
                    value={posCustomerPhone}
                    onChange={e => setPosCustomerPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  />
                </div>
                {/* Multi-Catalog Item Cart Mobile */}
                <div className="p-3 bg-[#202c33]/90 border border-[#00E676]/40 rounded-xl space-y-2">
                  <div className="flex justify-between items-center text-[11px] font-extrabold text-[#00E676]">
                    <span className="flex items-center gap-1">
                      <ShoppingCart className="w-3.5 h-3.5" /> Daftar Katalog ({posCart.length})
                    </span>
                    <span className="text-emerald-400 font-mono">
                      Rp {posCart.reduce((s, c) => s + (c.price * c.qty), 0).toLocaleString('id-ID')}
                    </span>
                  </div>

                  {posCart.length > 0 ? (
                    <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                      {posCart.map(item => (
                        <div key={item.id} className="flex justify-between items-center bg-[#111b21] p-1.5 rounded-lg border border-slate-700 text-[11px]">
                          <div className="truncate pr-1">
                            <div className="font-bold text-slate-100">{item.game_name} - {item.package_name}</div>
                            <div className="text-[10px] text-[#00E676]">
                              Rp {item.price.toLocaleString('id-ID')} x {item.qty}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setPosCart(prev => updateCartQtyHelper(prev, item.id, -1))}
                              className="w-4 h-4 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold text-[10px] flex items-center justify-center"
                            >
                              -
                            </button>
                            <span className="text-[11px] font-extrabold px-1 text-slate-100">{item.qty}</span>
                            <button
                              type="button"
                              onClick={() => setPosCart(prev => updateCartQtyHelper(prev, item.id, 1))}
                              className="w-4 h-4 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold text-[10px] flex items-center justify-center"
                            >
                              +
                            </button>
                            <button
                              type="button"
                              onClick={() => setPosCart(prev => removeCartItemHelper(prev, item.id))}
                              className="w-4 h-4 bg-rose-950 hover:bg-rose-900 text-rose-300 rounded font-bold text-[10px] flex items-center justify-center ml-0.5"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="p-2 bg-[#111b21] rounded-lg border border-dashed border-slate-700 text-center text-slate-400 text-[11px]">
                      Belum ada katalog. Pilih di bawah lalu klik <span className="text-[#00E676] font-bold">+ Tambah</span>
                    </div>
                  )}

                  <div className="flex gap-1.5">
                    <select
                      value={posSelectedItemId}
                      onChange={e => setPosSelectedItemId(e.target.value)}
                      className="flex-1 p-2 bg-[#111b21] border border-slate-700 rounded-lg text-slate-100 text-[11px] font-semibold"
                    >
                      <option value="">-- Pilih Paket Katalog --</option>
                      {items.map(i => (
                        <option key={i.id} value={i.id}>{(i?.game_name || '')} - {(i?.package_name || '')} (Rp {(i?.price ?? 0)?.toLocaleString?.('id-ID')})</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const selected = items.find(i => i.id === posSelectedItemId) || items[0];
                        if (selected) setPosCart(prev => addCatalogToCartHelper(prev, selected));
                      }}
                      className="px-2.5 py-1.5 bg-[#00E676] text-[#111b21] font-bold text-[11px] rounded-lg flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3 h-3" /> + Tambah
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Username / Email Akun Game</label>
                  <input
                    type="text"
                    required
                    value={posGameUsername}
                    onChange={e => setPosGameUsername(e.target.value)}
                    placeholder="Username game"
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Password Game</label>
                  <input
                    type="password"
                    required
                    value={posGamePassword}
                    onChange={e => setPosGamePassword(e.target.value)}
                    placeholder="Password"
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  />
                </div>
                <button type="submit" disabled={isPosLoading} className="w-full py-3 bg-[\#00E676] hover:bg-[\#00c853] text-[\#111b21] font-bold rounded-xl shadow-md disabled:opacity-50 disabled:cursor-not-allowed">
                  {isPosLoading ? "Menyimpan..." : "Simpan Order"} POS
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Mobile Bottom Dock (Hidden when inside a chat room to let admin type & reply easily) */}
        {!(mobileTab === 'chat' && mobileChatView === 'ROOM') && (
          <div className="flex-none bg-[#111b21] border-t border-slate-800 flex justify-around py-2.5 z-40 relative shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.3)]">
          <button
            onClick={() => setMobileTab('chat')}
            className={`flex flex-col items-center gap-1 text-[10px] font-semibold relative ${mobileTab === 'chat' ? 'text-[#00E676]' : 'text-slate-400'}`}
          >
            <div className="relative">
              <MessageSquare className="w-5 h-5" />
              {totalUnreadMessages > 0 && (
                <span className="absolute -top-1 -right-2 px-1.5 py-0.2 bg-rose-500 text-white font-extrabold text-[9px] rounded-full animate-pulse shadow">
                  {totalUnreadMessages}
                </span>
              )}
            </div>
            <span>Chat</span>
          </button>

          <button
            onClick={() => setMobileTab('orders')}
            className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${mobileTab === 'orders' ? 'text-[#00E676]' : 'text-slate-400'}`}
          >
            <FileText className="w-5 h-5" />
            <span>Orderan</span>
          </button>

          <button
            onClick={() => setMobileTab('history')}
            className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${mobileTab === 'history' ? 'text-[#00E676]' : 'text-slate-400'}`}
          >
            <History className="w-5 h-5" />
            <span>Riwayat</span>
          </button>

          <button
            onClick={() => setMobileTab('pos')}
            className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${mobileTab === 'pos' ? 'text-[#00E676]' : 'text-slate-400'}`}
          >
            <ShoppingBag className="w-5 h-5" />
            <span>Tambah</span>
          </button>

          <button
            onClick={() => setMobileTab('manage')}
            className={`flex flex-col items-center gap-1 text-[10px] font-semibold ${
              ['manage', 'customers', 'items', 'qrs', 'attendance', 'finance', 'settings'].includes(mobileTab)
                ? 'text-[#00E676]'
                : 'text-slate-400'
            }`}
          >
            <Settings className="w-5 h-5" />
            <span>Manage</span>
          </button>
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* DESKTOP MULTI-PANE SPLIT SCREEN (Screen >= 768px)          */}
      {/* ========================================================= */}
      <main className="hidden md:flex flex-1 overflow-hidden">
        
        {activeMenu === 'chat' && (
          <div className="flex-1 flex overflow-hidden">
            {/* Left Pane: Chat List */}
            <div className="w-80 bg-[#111b21] border-r border-slate-800 flex flex-col shrink-0">
              <div className="p-3 border-b border-slate-800 space-y-2">
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-500">
                    <Search className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    value={chatSearchQuery}
                    onChange={e => setChatSearchQuery(e.target.value)}
                    placeholder="Cari chat atau customer..."
                    className="w-full pl-9 pr-3 py-2 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00E676]"
                  />
                </div>

                {/* UI Filter Tabs: Semua vs Belum Dibaca */}
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#202c33] rounded-xl border border-slate-700 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setChatFilterTab('all')}
                    className={`py-1.5 px-2 rounded-lg transition-all text-center ${
                      chatFilterTab === 'all'
                        ? 'bg-[#00E676] text-[#111b21] font-extrabold shadow'
                        : 'text-slate-300 hover:text-slate-100'
                    }`}
                  >
                    Semua ({allChatConversations.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setChatFilterTab('unread')}
                    className={`py-1.5 px-2 rounded-lg transition-all text-center flex items-center justify-center gap-1.5 ${
                      chatFilterTab === 'unread'
                        ? 'bg-rose-500 text-white font-extrabold shadow'
                        : 'text-slate-300 hover:text-rose-400'
                    }`}
                  >
                    <span>Belum Dibaca</span>
                    {unreadConversations.length > 0 && (
                      <span className="px-1.5 py-0.2 bg-white text-rose-600 font-extrabold text-[10px] rounded-full">
                        {unreadConversations.length}
                      </span>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handlePurgeEmptyChats}
                  disabled={isPurgingChats}
                  className="w-full py-1.5 px-2 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-500/30 text-rose-300 rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95"
                >
                  {isPurgingChats ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-rose-400" />
                  ) : (
                    <span>🧹 Bersihkan Chat Kosong ("Chat dimulai")</span>
                  )}
                </button>
              </div>

              {/* Chat Conversation Items */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
                {filteredConversations.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    {chatFilterTab === 'unread' ? 'Semua pesan sudah dibaca Admin ✨' : 'Belum ada obrolan chat.'}
                  </div>
                ) : (
                  filteredConversations.map(conv => {
                    const isSelected = conv.id === selectedOrderId;
                    const customerId = conv.id.replace('direct-', '').replace('room_', '');

                    const muteKey1 = customerId;
                    const muteKey2 = conv.phone || '';
                    const isConvMuted = isUserMuted(muteKey1) || isUserMuted(muteKey2);
                    const convMuteSecs = Math.max(getMuteRemainingSeconds(muteKey1), getMuteRemainingSeconds(muteKey2));

                    return (
                      <div
                        key={conv.id}
                        onClick={() => handleSelectConversationItem(conv)}
                        className={`p-3.5 cursor-pointer transition-all flex items-center gap-3 relative border-l-4 ${
                          isSelected
                            ? 'bg-[#202c33] border-[#00E676]'
                            : conv.unreadCount > 0
                            ? 'bg-emerald-950/20 border-emerald-500/60 hover:bg-emerald-900/30'
                            : 'border-transparent hover:bg-[#202c33]/50'
                        }`}
                      >
                        <div className="w-10 h-10 rounded-full bg-[#005C4B] text-white font-bold flex items-center justify-center shrink-0 relative">
                          {String(conv?.name || 'A')?.charAt?.(0)?.toUpperCase?.()}
                          {conv.unreadCount > 0 && (
                            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-emerald-500 rounded-full border-2 border-[#111b21]" />
                          )}
                          {isConvMuted && (
                            <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-slate-700 rounded-full border border-[#111b21] flex items-center justify-center text-[9px] text-white font-black" title="Sedang Muted">
                              🚫
                            </span>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5 gap-1">
                            <div className="flex flex-col truncate">
                              <div className="flex items-center gap-1.5 truncate">
                                <h4 className={`text-xs truncate ${conv.unreadCount > 0 ? 'font-black text-emerald-300' : 'font-bold text-slate-100'}`}>
                                  {conv.name}
                                </h4>
                                {isConvMuted && (
                                  <span className="px-1.5 py-0.2 bg-slate-800 text-slate-300 border border-slate-700 text-[9px] font-black rounded shrink-0">
                                    🚫 Muted ({formatCountdown(convMuteSecs)})
                                  </span>
                                )}
                              </div>
                              {renderWaStatusBadge(getConvStatus(conv))}
                            </div>
                            <span className="text-[10px] text-slate-400 shrink-0">
                              {conv.lastChat ? formatChatTime(conv.lastChat.created) : ''}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-1 mt-0.5">
                            <p className={`text-[11px] truncate ${conv.unreadCount > 0 ? 'font-bold text-slate-200' : 'text-slate-400'}`}>
                              {conv.lastChat ? conv.lastChat.message : (conv.type === 'direct' ? 'Chat langsung' : conv.tag)}
                            </p>
                            {conv.unreadCount > 0 && (
                              <span className="px-2 py-0.5 bg-emerald-500 text-slate-950 font-black text-[10px] rounded-full shrink-0 shadow-lg">
                                {conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Center Pane: WhatsApp Chat Room */}
            <div className="flex-1 min-w-0 flex flex-col bg-[#0b141a]">
              {activeOrder ? (
                <>
                  <div className="bg-[#202c33] px-5 py-3 border-b border-slate-700 flex items-center justify-between flex-none z-10">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-[#005C4B] text-white font-bold flex items-center justify-center relative shrink-0">
                              {String(activeOrder?.customer_name || 'C')?.charAt?.(0)?.toUpperCase?.()}
                              {isMutedActive && (
                                <span className="absolute -top-1 -right-1 w-4 h-4 bg-rose-600 rounded-full border border-[#111b21] flex items-center justify-center text-[10px]" title="Muted">🚫</span>
                              )}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h3 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                                  <span className="text-slate-400 font-normal text-xs">Customer:</span>
                                  <span className="text-[#00E676] font-extrabold">{displayHeaderUsername}</span>
                                </h3>
                                {isMutedActive && (
                                  <span className="px-2 py-0.5 bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-extrabold rounded-full animate-pulse flex items-center gap-1">
                                    🚫 Muted ({formatCountdown(muteSecsActive)})
                                  </span>
                                )}
                                {/* Badge Pembayaran Desktop */}
                                {(() => {
                                  const matchingOrder = orders.find(o => o.id === selectedOrderId || o.customer_id === activeCustId);
                                  const proofUrl = activeOrder.proofOfPayment || activeOrder.payment_proof || matchingOrder?.proofOfPayment || matchingOrder?.payment_proof;
                                  const targetOrderForProof = matchingOrder || activeOrder;
                                  
                                  if (targetOrderForProof.status === 'BATAL' || targetOrderForProof.status === 'CANCEL' || (targetOrderForProof as any).orderStatus === 'CANCEL') {
                                    return (
                                      <span className="ml-2 px-2 py-0.5 bg-red-500/20 text-red-400 border border-red-500/40 text-[10px] font-extrabold rounded-full flex items-center gap-1 shadow-sm">
                                        🔴 DIBATALKAN
                                      </span>
                                    );
                                  } else if ((targetOrderForProof as any).paymentStatus === 'PAID' || ['BOOKING', 'PROSES PUSH', 'PROSES_WORKER', 'SELESAI'].includes(targetOrderForProof.status)) {
                                    return (
                                      <span className="ml-2 px-2 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 text-[10px] font-extrabold rounded-full flex items-center gap-1 shadow-sm">
                                        ✓ LUNAS / TERVERIFIKASI
                                      </span>
                                    );
                                  } else {
                                    return (
                                      <div className="ml-2 flex items-center gap-1.5">
                                        <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 border border-amber-500/40 text-[10px] font-extrabold rounded-full animate-pulse flex items-center gap-1 shadow-sm">
                                          ⏳ Belum Diverifikasi
                                        </span>
                                        {proofUrl && (
                                          <button
                                            type="button"
                                            onClick={() => setViewingProofOrder(targetOrderForProof as GameOrder)}
                                            className="px-2 py-1 bg-amber-600 hover:bg-amber-500 text-[#111b21] font-bold text-[10px] rounded shadow-sm transition-colors flex items-center gap-1"
                                          >
                                            <CreditCard className="w-3 h-3" /> Cek Bukti
                                          </button>
                                        )}
                                      </div>
                                    );
                                  }
                                })()}
                              </div>
                              <p className="text-xs text-emerald-400 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-[#00E676] animate-pulse" />
                                Game: {activeOrder.game_name} ({activeOrder.package_name}) | WA: {activeOrder.customer_phone}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {isMutedActive && (
                              <button
                                type="button"
                                onClick={() => {
                                  unmuteUser(activeCustId);
                                  if (activeCustPhone) unmuteUser(activeCustPhone);
                                  alert(`Mute untuk ${activeOrder.customer_name} telah berhasil dibuka.`);
                                }}
                                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow transition-all flex items-center gap-1"
                                title="Unmute Customer Sekarang"
                              >
                                <span>Unmute Customer</span>
                              </button>
                            )}
                            {isAdmin ? (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteChat(activeOrder.id)}
                                  className="px-3 py-1.5 bg-red-600/20 hover:bg-red-600 text-red-400 hover:text-white rounded-xl border border-red-500/30 transition-colors text-xs font-bold flex items-center gap-1.5"
                                  title="Hapus Semua Chat"
                                >
                                  <Trash2 size={13} />
                                  <span>Hapus Semua Chat</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={handleRequestReview}
                                  className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500 text-amber-400 hover:text-white rounded-xl border border-amber-500/30 transition-colors text-xs font-bold flex items-center gap-1.5 shadow"
                                  title="Minta Ulasan dari Customer"
                                >
                                  ⭐ Minta Ulasan
                                </button>
                                <select
                                  value={
                                    activeOrder.status === 'BELUM_ORDER' ? 'NEW' :
                                    activeOrder.status === 'PROSES_WORKER' ? 'PROSES PUSH' :
                                    activeOrder.status === 'BATAL' ? 'CANCEL' :
                                    (activeOrder.status || 'NEW')
                                  }
                                  onChange={e => handleStatusChange(activeOrder.id, e.target.value)}
                                  className="bg-[#111b21] border border-slate-700 text-xs text-[#00E676] rounded-xl px-3 py-1.5 font-bold cursor-pointer shadow"
                                >
                                  <option value="NEW">NEW</option>
                                  <option value="BOOKING">BOOKING</option>
                                  <option value="PROSES PUSH">PROSES PUSH</option>
                                  <option value="SELESAI">SELESAI</option>
                                  <option value="CANCEL">CANCEL</option>
                                </select>
                              </div>
                            ) : (
                              <div className="flex flex-col items-end">
                                <span className="px-3 py-1 bg-[#111b21] text-[#00E676] rounded-xl text-xs font-bold border border-slate-700 shadow">
                                  Status: {activeOrder.status}
                                </span>
                                <span className="text-[10px] text-slate-400 mt-0.5">Hanya Admin yang dapat mengubah</span>
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowRightSidebar(!showRightSidebar)}
                              className="px-3 py-1.5 bg-[#111b21] hover:bg-slate-700 text-slate-300 hover:text-[#00E676] rounded-xl border border-slate-700 transition-colors text-xs font-bold flex items-center gap-1.5"
                              title="Sembunyikan / Tampilkan Sidebar Kanan"
                            >
                              <span>{showRightSidebar ? '▶ Hide Info' : '◀ Show Info'}</span>
                            </button>
                          </div>
                        </div>

                        {/* Chat Bubbles */}
                        <div className="flex-1 p-5 overflow-y-auto space-y-3 bg-[#0b141a]" style={{ backgroundImage: 'radial-gradient(circle, #202c33 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
                          {orderChats?.map(c => {
                            if (!c) return null;
                            const messageText = c.message || (c as any).text || '';
                            const isSystemMsg = !!(messageText && (messageText.includes('STATUS UPDATE') || messageText.includes('UPDATE STATUS') || messageText.includes('STATUS ORDER') || messageText.includes('[STATUS')));
                            
                            const timeStr = formatChatTime(c.created || new Date());

                            if (isSystemMsg) {
                              const cleanMsg = messageText.replace(/^📋\s*STATUS\s*(UPDATE|ORDER)\s*#[^\n]*\n?/gi, '').trim() || messageText;
                              return (
                                <div key={c.id || Math.random().toString()} className="flex justify-center my-1.5 px-2 w-full">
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

                            const isMe = c.sender_role !== 'CUSTOMER';
                            const bubbleBg = c.is_quick_reply
                              ? 'bg-gradient-to-r from-emerald-950 to-teal-950 border border-emerald-500/70 text-emerald-50 shadow-xl'
                              : (isMe ? 'bg-[#005C4B] text-white rounded-br-none' : 'bg-[#202c33] text-slate-100 rounded-bl-none border border-slate-700');
                            return (
                              <div key={c.id || Math.random().toString()} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                                <div className={`relative group max-w-[70%] rounded-2xl px-4 py-2.5 shadow-md text-xs ${bubbleBg}`}>
                                  {(() => {
                                    const isOwner = c.sender_role === 'OWNER' || c.sender_name === 'Ceo Entong' || c.sender_id === 'u-owner-own';
                                    return (
                                      <div className={`text-[10px] font-bold mb-0.5 flex items-center gap-1 ${isOwner ? 'text-amber-400 font-extrabold' : 'text-emerald-300'}`}>
                                        {isOwner ? '👑 Ceo Entong (Owner)' : `${c.sender_name || 'User'} (${c.sender_role || 'CUSTOMER'})`}
                                      </div>
                                    );
                                  })()}

                                  {messageText && <div className="whitespace-pre-wrap break-words leading-relaxed">{renderMessageText(messageText)}</div>}
                            
                            {/* MEDIA ATTACHMENT */}
                            {c.media_url && (
                              <div className="my-1.5 max-w-xs">
                                {c.media_type === 'IMAGE' ? (
                                  <img
                                    src={c.media_url}
                                    alt="Foto Chat"
                                    onClick={() => setExpandedMediaUrl(c.media_url!)}
                                    className="w-full max-h-60 object-cover rounded-xl border border-slate-700/80 cursor-pointer hover:opacity-90 transition-opacity shadow"
                                  />
                                ) : (
                                  <video
                                    src={c.media_url}
                                    controls
                                    className="w-full max-h-60 rounded-xl border border-slate-700/80 bg-black shadow"
                                  />
                                )}
                              </div>
                            )}

                            <div className="text-[9px] text-right mt-1 flex items-center justify-end gap-1">
                              <span className={isMe ? 'text-emerald-200' : 'text-slate-400'}>
                                {timeStr}
                              </span>
                              {isMe && (
                                <span className={`font-bold flex items-center gap-0.5 ${c.is_read ? 'text-[#00E676]' : 'text-emerald-200/60'}`} title={c.is_read ? 'Pesan telah dibaca customer' : 'Pesan terkirim'}>
                                  {c.is_read ? '✓✓' : '✓'}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Reply Toolbar */}
                  {quickReplies.length > 0 && (
                    <div className="bg-[#111b21] px-4 py-2 border-t border-slate-800 flex gap-2 flex-wrap items-center flex-none z-10">
                      <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1 shrink-0"><Zap className="w-3 h-3 text-[#00E676]" /> Quick Reply:</span>
                      {quickReplies.map(qr => (
                        <button
                          key={qr.id}
                          onClick={() => handleApplyQuickReply(qr.message)}
                          className="px-3 py-1 bg-[#202c33] hover:bg-slate-700 text-[#00E676] rounded-xl text-xs whitespace-nowrap border border-slate-700 transition-colors"
                        >
                          {qr.shortcut} - {qr.title}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Chat Input with Slash Quick Reply Popup */}
                  <div className="relative flex-none z-10">
                    {chatInput.includes('/') && (() => {
                      const slashQuery = chatInput.split('/').pop()?.toLowerCase() || '';
                      const filteredQRs = quickReplies.filter(qr => 
                        qr.shortcut.toLowerCase().includes(slashQuery) || 
                        qr.title.toLowerCase().includes(slashQuery) ||
                        qr.message.toLowerCase().includes(slashQuery)
                      );
                      if (filteredQRs.length === 0) return null;
                      return (
                        <div className="absolute bottom-full mb-2 left-0 right-0 bg-[#111b21] border border-emerald-500/50 rounded-2xl shadow-2xl p-2 z-50 max-h-48 overflow-y-auto space-y-1">
                          <div className="text-[10px] font-bold text-emerald-400 px-2 py-1 uppercase tracking-wider flex items-center justify-between border-b border-slate-800">
                            <span>⚡ Quick Reply (Ketik / untuk memicu)</span>
                            <span>{filteredQRs.length} tersedia</span>
                          </div>
                          {filteredQRs.map(qr => (
                            <button
                              key={qr.id}
                              type="button"
                              onClick={() => {
                                handleApplyQuickReply(qr.message);
                                setChatInput('');
                              }}
                              className="w-full text-left px-3 py-2 rounded-xl hover:bg-emerald-950/40 text-xs text-slate-200 transition-colors flex items-center justify-between group"
                            >
                              <div>
                                <span className="font-bold text-[#00E676] mr-2">/{qr.shortcut}</span>
                                <span className="font-semibold text-slate-100">{qr.title}</span>
                                <p className="text-[11px] text-slate-400 truncate mt-0.5">{qr.message}</p>
                              </div>
                              <span className="text-[10px] text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/30 group-hover:bg-emerald-500/20">Kirim ⚡</span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}

                    <form onSubmit={handleSendMessage} className="bg-[#202c33] p-3 border-t border-slate-700 flex items-center gap-2">
                      <input
                        type="file"
                        ref={fileInputAdminRef}
                        onChange={handleAdminMediaUpload}
                        accept="image/*,video/*"
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputAdminRef.current?.click()}
                        disabled={isUploadingAdminMedia}
                        className="p-3 bg-[#111b21] hover:bg-slate-700 text-slate-300 hover:text-[#00E676] rounded-xl border border-slate-700 transition-colors shrink-0"
                        title="Kirim Foto / Video (Dikompres)"
                      >
                        {isUploadingAdminMedia ? <RefreshCw className="w-4 h-4 animate-spin text-[#00E676]" /> : <Paperclip className="w-4 h-4" />}
                      </button>
                      <input
                        type="text"
                        value={chatInput}
                        onChange={e => setChatInput(e.target.value)}
                        onPaste={handleAdminPasteImage}
                        placeholder="Ketik pesan, Paste (Ctrl+V) Gambar, atau ketik '/' untuk Quick Reply..."
                        className="flex-1 px-4 py-3 bg-[#111b21] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                      />
                      <button type="submit" className="px-5 py-3 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-bold rounded-xl text-xs shadow-lg flex items-center gap-2">
                        <Send className="w-4 h-4" /> Kirim
                      </button>
                    </form>
                  </div>
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center text-slate-500 text-xs">Pilih percakapan di panel kiri.</div>
              )}
            </div>

            {/* Right Pane: Credentials & Order Details */}
            {showRightSidebar && (
              <div className="w-80 bg-[#111b21] border-l border-slate-800 p-4 overflow-y-auto space-y-4 shrink-0">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Kredensial & Detail Order</h3>
                <span className="text-[10px] text-[#00E676] font-mono bg-[#00E676]/10 px-2 py-0.5 rounded-full border border-[#00E676]/30 font-bold">
                  Chat Active
                </span>
              </div>

              {/* Action Button & Catalog Selector: Catat / Tambah Order Baru dari Chat Ini */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const matchedUser = users.find(u => 
                      u.id === activeCustId || 
                      (activeCustPhone && u.phone === activeCustPhone) || 
                      (u.name && activeOrder?.customer_name && u.name.toLowerCase() === activeOrder.customer_name.toLowerCase())
                    );
                    
                    let custId = matchedUser ? matchedUser.id : (activeCustId || ('u-cust-' + Date.now()));
                    let rawName = matchedUser ? matchedUser.name : (activeOrder?.customer_name || 'Customer');
                    let custPhone = matchedUser ? matchedUser.phone : (activeOrder?.customer_phone || '');

                    if (!rawName.startsWith('Cust-')) {
                      const nextCode = getNextCustCode();
                      const clean = rawName.replace(/^Cust-\d+\s*-?\s*/i, '').trim();
                      rawName = `${nextCode} - ${clean || 'Customer'}`;
                    }

                    const defaultItem = items[0];

                    setEditingOrder({
                      id: 'ord-' + Date.now(),
                      customer_id: custId,
                      customer_name: rawName,
                      customer_phone: custPhone,
                      game_name: defaultItem ? defaultItem.game_name : 'Mobile Legends',
                      package_name: defaultItem ? defaultItem.package_name : 'Paket Joki',
                      price: defaultItem ? defaultItem.price : 50000,
                      status: 'BOOKING',
                      game_username: '',
                      game_password: '',
                      login_method: 'Moonton',
                      cloud_number: '',
                      created: new Date().toISOString(),
                      updated: new Date().toISOString()
                    });
                    setShowOrderModal(true);
                  }}
                  className="w-full py-2.5 px-3 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-extrabold text-xs rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 border border-emerald-400/50 cursor-pointer active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>+ Tambah Order Baru dari Chat</span>
                </button>

                {/* Quick Catalog / Paket Joki Selector */}
                <div className="bg-[#202c33] p-3 rounded-xl border border-slate-700 space-y-1.5">
                  <label className="block text-[11px] font-bold text-[#00E676] flex items-center gap-1">
                    <ShoppingCart className="w-3.5 h-3.5" /> Pilih Paket Joki / Katalog ({items.length})
                  </label>
                  <select
                    onChange={(e) => {
                      const selectedItem = items.find(i => i.id === e.target.value);
                      if (selectedItem) {
                        const matchedUser = users.find(u => 
                          u.id === activeCustId || 
                          (activeCustPhone && u.phone === activeCustPhone) || 
                          (u.name && activeOrder?.customer_name && u.name.toLowerCase() === activeOrder.customer_name.toLowerCase())
                        );
                        let custId = matchedUser ? matchedUser.id : (activeCustId || ('u-cust-' + Date.now()));
                        let rawName = matchedUser ? matchedUser.name : (activeOrder?.customer_name || 'Customer');
                        let custPhone = matchedUser ? matchedUser.phone : (activeOrder?.customer_phone || '');

                        if (!rawName.startsWith('Cust-')) {
                          const nextCode = getNextCustCode();
                          const clean = rawName.replace(/^Cust-\d+\s*-?\s*/i, '').trim();
                          rawName = `${nextCode} - ${clean || 'Customer'}`;
                        }

                        setEditingOrder({
                          id: 'ord-' + Date.now(),
                          customer_id: custId,
                          customer_name: rawName,
                          customer_phone: custPhone,
                          game_name: selectedItem.game_name,
                          package_name: selectedItem.package_name,
                          price: selectedItem.price,
                          status: 'BOOKING',
                          game_username: '',
                          game_password: '',
                          login_method: 'Moonton',
                          cloud_number: '',
                          created: new Date().toISOString(),
                          updated: new Date().toISOString()
                        });
                        setOrderModalCart(addCatalogToCartHelper([], selectedItem));
                        setShowOrderModal(true);
                      }
                    }}
                    className="w-full p-2 bg-[#111b21] border border-slate-700 rounded-lg text-slate-100 text-xs font-semibold focus:border-[#00E676]"
                  >
                    <option value="">-- Pilih Paket Joki dari Katalog --</option>
                    {items.map(i => (
                      <option key={i.id} value={i.id}>
                        {i.game_name} - {i.package_name} (Rp {i.price.toLocaleString('id-ID')})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activeOrder ? (
                <div className="space-y-4 text-xs">
                  <div className="bg-[#202c33] p-3.5 rounded-xl border border-slate-700 space-y-2">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">Nama Customer</span>
                      <span className="font-bold text-slate-100">{activeCustomerName}</span>
                    </div>
                    {activeUsername && (
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase">Username Akun</span>
                        <span className="font-bold text-[#00E676]">{activeUsername}</span>
                      </div>
                    )}
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">No WhatsApp</span>
                      <span className="font-bold text-[#00E676]">{activeOrder.customer_phone || 'Belum diisi'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">Game & Paket</span>
                      <span className="font-bold text-slate-100">{activeOrder.game_name} - {activeOrder.package_name}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">Harga</span>
                      <span className="font-bold text-emerald-400">Rp {(activeOrder?.price ?? 0)?.toLocaleString?.('id-ID')}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setEditingOrder(activeOrder);
                        setShowOrderModal(true);
                      }}
                      className="w-full mt-2 py-2 px-3 bg-[#00E676]/20 hover:bg-[#00E676]/30 text-[#00E676] rounded-lg font-bold border border-[#00E676]/40 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> + Edit / Tambah Katalog (ID #{activeOrder.id})
                    </button>

                    <div className="pt-2 border-t border-slate-700/60">
                      <span className="text-slate-400 block text-[10px] uppercase font-semibold">Nomor Cloud Joki</span>
                      <div className="flex items-center justify-between mt-1">
                        <span className="font-extrabold text-sky-300 font-mono bg-sky-950/60 border border-sky-500/40 px-2.5 py-1 rounded-lg text-xs flex items-center gap-1 shadow">
                          ☁️ {activeOrder.cloud_number || 'Belum diatur'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const val = prompt('Edit Nomor Cloud untuk Order #' + activeOrder.id, activeOrder.cloud_number || '');
                            if (val !== null) {
                              updateOrder({ ...activeOrder, cloud_number: val.trim() });
                            }
                          }}
                          className="text-[11px] bg-[#111b21] hover:bg-slate-700 text-[#00E676] px-2.5 py-1 rounded-lg font-bold border border-slate-700 transition-colors"
                        >
                          + Edit Cloud
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#202c33] p-3.5 rounded-xl border border-slate-700 space-y-2">
                    <h4 className="font-bold text-[#00E676] uppercase text-[10px]">Kredensial Akun Game</h4>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Username / Email</span>
                      <span className="font-mono text-slate-100 bg-[#111b21] p-1.5 rounded block mt-0.5">{activeOrder.game_username || '-'}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px]">Password</span>
                      <span className="font-mono text-slate-100 bg-[#111b21] p-1.5 rounded block mt-0.5">{activeOrder.game_password || '••••••••'}</span>
                    </div>
                    {activeOrder.note && (
                      <div>
                        <span className="text-slate-400 block text-[10px]">Catatan</span>
                        <span className="text-amber-300 italic">{activeOrder.note}</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Tidak ada order dipilih.</p>
              )}
            </div>
          )}
          </div>
        )}

        {activeMenu === 'pos' && (
          <div className="flex-1 p-6 overflow-y-auto max-w-2xl mx-auto space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-100 mb-1 flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#00E676]" /> POS Catat Order & Registrasi Customer
              </h2>
              <p className="text-xs text-slate-400">
                Catat orderan joki baru atau pilih pelanggan lama. Semua akun baru otomatis mendapat format ID <span className="text-[#00E676] font-mono font-bold">Cust-XXXX</span> (mulai 3000) dan tersinkron ke database.
              </p>
            </div>

            <form onSubmit={handlePosSubmit} className="bg-[#111b21] border border-slate-800 p-6 rounded-2xl space-y-4 shadow-xl text-xs">
              
              {/* Customer Type Selector */}
              <div>
                <label className="block font-bold text-slate-200 mb-2">Pilih Jenis Pelanggan</label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-[#202c33] border border-slate-700 rounded-xl font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setPosCustType('NEW');
                      setPosCustomerName(getNextCustCode());
                      setPosCustomerPhone('');
                    }}
                    className={`py-2 px-3 rounded-lg transition-all text-center flex items-center justify-center gap-1.5 ${
                      posCustType === 'NEW'
                        ? 'bg-[#00E676] text-[#111b21] shadow font-black'
                        : 'text-slate-300 hover:text-slate-100'
                    }`}
                  >
                    <span>+ Pelanggan Baru</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPosCustType('EXISTING')}
                    className={`py-2 px-3 rounded-lg transition-all text-center flex items-center justify-center gap-1.5 ${
                      posCustType === 'EXISTING'
                        ? 'bg-[#00E676] text-[#111b21] shadow font-black'
                        : 'text-slate-300 hover:text-slate-100'
                    }`}
                  >
                    <span>Pelanggan Lama</span>
                  </button>
                </div>
              </div>

              {/* Pelanggan Lama Selector */}
              {posCustType === 'EXISTING' ? (
                <div className="p-3.5 bg-[#202c33]/80 border border-slate-700 rounded-xl space-y-2.5">
                  <label className="block font-bold text-slate-200">Pilih / Cari Akun Customer Terdaftar</label>
                  
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Cari nama, WA, atau Cust-XXXX..."
                      value={posCustSearch}
                      onChange={e => setPosCustSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-[#111b21] border border-slate-700 rounded-xl text-slate-100 text-xs focus:outline-none focus:border-[#00E676]"
                    />
                  </div>

                  <select
                    value={selectedExistingCustId}
                    onChange={e => {
                      const uid = e.target.value;
                      setSelectedExistingCustId(uid);
                      const u = users.find(usr => usr.id === uid);
                      if (u) {
                        setPosCustomerName(u.name);
                        setPosCustomerPhone(u.phone || '');
                      }
                    }}
                    required={posCustType === 'EXISTING'}
                    className="w-full p-2.5 bg-[#111b21] border border-slate-700 rounded-xl text-slate-100 font-semibold text-xs"
                  >
                    <option value="">-- Pilih Pelanggan ({users.filter(u => u.role === 'CUSTOMER').length} Terdaftar) --</option>
                    {users
                      .filter(u => u.role === 'CUSTOMER')
                      .filter(c => {
                        if (!posCustSearch.trim()) return true;
                        const q = (posCustSearch || '')?.toLowerCase?.();
                        return (c.name || '')?.toLowerCase?.().includes(q) || (c.phone && c.phone.includes(q)) || (c.username || '')?.toLowerCase?.().includes(q);
                      })
                      .map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} - WA: {c.phone || '-'} (@{c.username})
                        </option>
                      ))}
                  </select>
                  {posCustomerName && (
                    <div className="text-[11px] text-[#00E676] font-semibold pt-0.5 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Terpilih: <span className="font-bold">{posCustomerName}</span> (WA: {posCustomerPhone})
                    </div>
                  )}
                </div>
              ) : (
                /* Pelanggan Baru Fields & Registrasi Akun */
                <div className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">
                        Nama Customer <span className="text-slate-500 font-normal">(Otomatis Cust-{custCounter})</span>
                      </label>
                      <input
                        type="text"
                        required={posCustType === 'NEW'}
                        value={posCustomerName}
                        onChange={e => setPosCustomerName(e.target.value)}
                        placeholder={`Misal: Cust-${custCounter} - Budi`}
                        className="w-full px-4 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-300 mb-1">No WhatsApp Customer</label>
                      <input
                        type="tel"
                        required={posCustType === 'NEW'}
                        value={posCustomerPhone}
                        onChange={e => setPosCustomerPhone(e.target.value)}
                        placeholder="Contoh: 081234567890"
                        className="w-full px-4 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                      />
                    </div>
                  </div>

                  {/* Account Creation Box */}
                  <div className="p-3.5 bg-[#202c33]/70 border border-[#00E676]/30 rounded-xl space-y-2">
                    <label className="flex items-center gap-2 text-slate-200 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={posCreateAccount}
                        onChange={e => setPosCreateAccount(e.target.checked)}
                        className="w-4 h-4 accent-[#00E676] rounded cursor-pointer"
                      />
                      <span className="text-xs text-[#00E676]">Daftarkan Akun Login Web Ini (Singkron ke Database)</span>
                    </label>
                    <p className="text-[11px] text-slate-400 pl-6">
                      Bisa langsung dipakai login oleh customer untuk cek progres joki & riwayat order.
                    </p>

                    {posCreateAccount && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 pl-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">Username Login Web</label>
                          <input
                            type="text"
                            required={posCreateAccount}
                            value={posUsername}
                            onChange={e => setPosUsername(e.target.value)}
                            placeholder={`cust_${custCounter}`}
                            className="w-full px-3 py-2 bg-[#111b21] border border-slate-700 rounded-lg text-slate-100 text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-300 mb-1">Password Login Web</label>
                          <input
                            type="text"
                            required={posCreateAccount}
                            value={posPassword}
                            onChange={e => setPosPassword(e.target.value)}
                            placeholder="Password (misal: 123456)"
                            className="w-full px-3 py-2 bg-[#111b21] border border-slate-700 rounded-lg text-slate-100 text-xs font-mono"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Multi-Catalog Item Cart Desktop (Group 1 Order ID) */}
              <div className="p-3.5 bg-[#202c33]/90 border border-[#00E676]/40 rounded-2xl space-y-2.5 shadow-md">
                <div className="flex justify-between items-center text-xs font-extrabold text-[#00E676]">
                  <span className="flex items-center gap-1.5">
                    <ShoppingCart className="w-4 h-4" /> Daftar Katalog Order POS ({posCart.length} Jenis)
                  </span>
                  <span className="text-emerald-400 font-mono">
                    Total: Rp {posCart.reduce((s, c) => s + (c.price * c.qty), 0).toLocaleString('id-ID')}
                  </span>
                </div>

                {posCart.length > 0 ? (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {posCart.map(item => (
                      <div key={item.id} className="flex justify-between items-center bg-[#111b21] p-2 rounded-xl border border-slate-700/80 text-xs">
                        <div className="truncate pr-2">
                          <div className="font-bold text-slate-100">{item.game_name} - {item.package_name}</div>
                          <div className="text-[11px] text-[#00E676] font-semibold">
                            Rp {item.price.toLocaleString('id-ID')} x {item.qty} = Rp {(item.price * item.qty).toLocaleString('id-ID')}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setPosCart(prev => updateCartQtyHelper(prev, item.id, -1))}
                            className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold flex items-center justify-center text-xs"
                          >
                            -
                          </button>
                          <span className="text-xs font-extrabold px-1 text-slate-100">{item.qty}</span>
                          <button
                            type="button"
                            onClick={() => setPosCart(prev => updateCartQtyHelper(prev, item.id, 1))}
                            className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold flex items-center justify-center text-xs"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => setPosCart(prev => removeCartItemHelper(prev, item.id))}
                            className="w-5 h-5 bg-rose-950/80 hover:bg-rose-900 text-rose-300 rounded font-bold flex items-center justify-center text-xs ml-1"
                            title="Hapus Katalog"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3 bg-[#111b21] rounded-xl border border-dashed border-slate-700/70 text-center text-slate-400 text-xs">
                    Belum ada katalog ditambahkan. Pilih katalog lalu klik <span className="text-[#00E676] font-bold">+ Tambah Katalog</span>
                  </div>
                )}

                <div className="flex gap-2">
                  <select
                    value={posSelectedItemId}
                    onChange={e => setPosSelectedItemId(e.target.value)}
                    className="flex-1 px-3 py-2 bg-[#111b21] border border-slate-700 rounded-xl text-slate-100 font-semibold text-xs focus:border-[#00E676]"
                  >
                    <option value="">-- Pilih Paket Katalog dari Toko --</option>
                    {items.map(i => (
                      <option key={i.id} value={i.id}>
                        {i.game_name} - {i.package_name} (Rp {i.price.toLocaleString('id-ID')})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const selected = items.find(i => i.id === posSelectedItemId) || items[0];
                      if (selected) {
                        setPosCart(prev => addCatalogToCartHelper(prev, selected));
                      }
                    }}
                    className="px-3 py-2 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-bold text-xs rounded-xl shadow transition-transform active:scale-95 flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> + Tambah Katalog
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">User/Email Game</label>
                  <input
                    type="text"
                    required
                    value={posGameUsername}
                    onChange={e => setPosGameUsername(e.target.value)}
                    placeholder="Username/Email Game"
                    className="w-full px-3 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Pass Akun Game</label>
                  <input
                    type="text"
                    required
                    value={posGamePassword}
                    onChange={e => setPosGamePassword(e.target.value)}
                    placeholder="Password Game"
                    className="w-full px-3 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Nomor Cloud (Joki Cloud)</label>
                  <input
                    type="text"
                    value={posCloudNumber}
                    onChange={e => setPosCloudNumber(e.target.value)}
                    placeholder="Contoh: Cloud 01 / Cloud 05"
                    className="w-full px-4 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 font-mono text-xs"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-300 mb-1">Catatan Tambahan</label>
                  <input
                    type="text"
                    value={posNote}
                    onChange={e => setPosNote(e.target.value)}
                    placeholder="Catatan pengerjaan"
                    className="w-full px-4 py-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3.5 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-black text-sm rounded-xl shadow-lg transition-all flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-5 h-5" /> Catat Order & Daftarkan Customer
              </button>
            </form>
          </div>
        )}

        {activeMenu === 'orders' && (
          <div className="flex-1 p-6 overflow-y-auto space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold text-slate-100">Database Seluruh Orderan Joki</h2>
                <p className="text-xs text-slate-400">Kelola, ubah status, edit, atau hapus data order.</p>
              </div>
              <button
                onClick={() => {
                  setEditingOrder({
                    id: 'ord-' + Date.now(),
                    customer_id: 'cust-manual',
                    customer_name: getNextCustCode(),
                    customer_phone: '',
                    game_name: 'Mobile Legends',
                    package_name: 'Epic to Legend',
                    price: 50000,
                    status: 'BOOKING',
                    game_username: '',
                    game_password: '',
                    login_method: 'Moonton',
                    created: new Date().toISOString(),
                    updated: new Date().toISOString()
                  });
                  setShowOrderModal(true);
                }}
                className="px-4 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl text-xs shadow-lg"
              >
                + Tambah Order Baru
              </button>
            </div>

            <div className="bg-[#111b21] rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#202c33] text-slate-300 border-b border-slate-700">
                  <tr>
                    <th className="p-3.5">ID Order</th>
                    <th className="p-3.5">Cloud #</th>
                    <th className="p-3.5">Customer</th>
                    <th className="p-3.5">Game & Paket</th>
                    <th className="p-3.5">Harga</th>
                    <th className="p-3.5">Bukti Bayar</th>
                    <th className="p-3.5">Status (Admin Only)</th>
                    <th className="p-3.5">Worker</th>
                    <th className="p-3.5">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {adminLiveOrders.filter(o => o.status !== 'BELUM_ORDER').map(ord => (
                    <tr key={ord.id} className="hover:bg-[#202c33]/40">
                      <td className="p-3.5 font-mono text-[#00E676]">#{ord.id}</td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5">
                          <span className="px-2 py-0.5 bg-sky-950/80 text-sky-300 border border-sky-500/40 rounded-lg text-[11px] font-mono font-extrabold flex items-center gap-1 shadow">
                            ☁️ {ord.cloud_number || 'No Cloud'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const val = prompt('Ubah Nomor Cloud untuk Order #' + ord.id, ord.cloud_number || '');
                              if (val !== null) {
                                updateOrder({ ...ord, cloud_number: val.trim() });
                              }
                            }}
                            className="text-[10px] text-slate-400 hover:text-[#00E676] underline font-semibold"
                            title="Edit Cloud Number"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                      <td className="p-3.5 font-semibold text-slate-100">{ord.customer_name}</td>
                      <td className="p-3.5 text-slate-300">{ord.game_name} - {ord.package_name}</td>
                      <td className="p-3.5 font-bold text-emerald-400">Rp {(ord?.price ?? 0)?.toLocaleString?.('id-ID')}</td>
                      <td className="p-3.5">
                        {ord.payment_proof ? (
                          <button
                            onClick={() => setViewingProofOrder(ord)}
                            className="px-2.5 py-1 bg-[#005C4B]/40 hover:bg-[#005C4B] text-[#00E676] rounded border border-[#00E676]/40 flex items-center gap-1 text-[11px] font-bold shadow"
                          >
                            <FileText className="w-3.5 h-3.5" /> Cek Bukti
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-500 italic">Tanpa Foto</span>
                        )}
                      </td>
                      <td className="p-3.5">
                        {isAdmin ? (
                          <select
                            value={ord.status}
                            onChange={e => updateOrderStatus(ord.id, e.target.value as OrderStatus)}
                            className="bg-[#202c33] border border-slate-700 text-xs text-[#00E676] rounded-xl px-3 py-2 font-bold shadow"
                          >
                            <option value="BOOKING">⏳ BOOKING</option>
                            <option value="ANTRIAN_LOGIN">🕒 ANTRIAN LOGIN</option>
                            <option value="PROSES_WORKER">⚡ PROSES WORKER</option>
                            <option value="BUTUH_LOGIN_ULANG">⚠️ BUTUH LOGIN ULANG</option>
                            <option value="SELESAI">✓ SELESAI</option>
                            <option value="BATAL">✕ BATAL</option>
                          </select>
                        ) : (
                          renderStatusBadge(ord.status)
                        )}
                      </td>
                      <td className="p-3.5 text-slate-300">{ord.worker_name || '-'}</td>
                      <td className="p-3.5 flex gap-2">
                        <button
                          onClick={() => {
                            const targetRoom = ord.customer_id ? (ord.customer_id.startsWith('guest_') || ord.customer_id.startsWith('room_') ? ord.customer_id : `room_${ord.customer_id}`) 
                                              : (ord.id.startsWith('room_') ? ord.id : `room_${ord.id}`);
                            setSelectedOrderId(targetRoom.startsWith('room_') ? targetRoom : `room_${targetRoom}`);
                            setActiveMenu('chat');
                          }}
                          className="px-2 py-1 bg-[#005C4B] hover:bg-[#004d40] text-[#00E676] rounded text-xs font-bold border border-[#00E676]/40 flex items-center gap-1 shadow"
                          title="Chat Pelanggan"
                        >
                          <MessageSquare className="w-3.5 h-3.5" /> Chat
                        </button>
                        <button
                          onClick={() => setSelectedOrderForAccount(ord)}
                          className="px-2 py-1 bg-amber-950/80 hover:bg-amber-900 border border-amber-600/60 text-amber-300 rounded text-xs font-bold flex items-center gap-1"
                        >
                          🔑 Data Akun
                        </button>
                        <button
                          onClick={() => {
                            setEditingOrder(ord);
                            setShowOrderModal(true);
                          }}
                          className="px-2.5 py-1 bg-[#202c33] text-amber-400 rounded hover:bg-slate-700"
                        >
                          Edit
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => {
                              if (confirm('Hapus order ini?')) deleteOrder(ord.id);
                            }}
                            className="px-2.5 py-1 bg-red-950/50 text-red-400 rounded hover:bg-red-900"
                          >
                            Hapus
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeMenu === 'history' && (
          <div className="flex-1 p-6 overflow-y-auto space-y-4">
            <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
              <History className="w-5 h-5 text-[#00E676]" /> Panel Riwayat Orderan Toko
            </h2>

            {/* Filter Bar */}
            <div className="bg-[#111b21] border border-slate-800 p-3.5 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 bg-[#202c33] p-1 rounded-xl border border-slate-700 text-xs font-bold">
                <button
                  onClick={() => setHistoryFilterMode('ALL')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${historyFilterMode === 'ALL' ? 'bg-[#00E676] text-[#111b21] shadow font-black' : 'text-slate-300 hover:text-slate-100'}`}
                >
                  Semua Waktu
                </button>
                <button
                  onClick={() => setHistoryFilterMode('DAILY')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${historyFilterMode === 'DAILY' ? 'bg-[#00E676] text-[#111b21] shadow font-black' : 'text-slate-300 hover:text-slate-100'}`}
                >
                  Hari Ini ({todayStr})
                </button>
                <button
                  onClick={() => setHistoryFilterMode('CUSTOM_DATE')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${historyFilterMode === 'CUSTOM_DATE' ? 'bg-[#00E676] text-[#111b21] shadow font-black' : 'text-slate-300 hover:text-slate-100'}`}
                >
                  Pilih Tanggal
                </button>
              </div>

              {historyFilterMode === 'CUSTOM_DATE' && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 font-semibold">Pilih Tanggal:</span>
                  <input
                    type="date"
                    value={historyCustomDate}
                    onChange={e => setHistoryCustomDate(e.target.value)}
                    className="px-3 py-1.5 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                  />
                </div>
              )}

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-semibold">Filter Status:</span>
                <select
                  value={historyStatusFilter}
                  onChange={e => setHistoryStatusFilter(e.target.value as any)}
                  className="px-3 py-1.5 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 font-bold"
                >
                  <option value="ALL">Semua Status Order</option>
                  <option value="SELESAI">Selesai</option>
                  <option value="PROSES">Dalam Proses Worker</option>
                  <option value="BATAL">Batal</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-[#111b21] border border-slate-800 p-5 rounded-2xl shadow-xl">
                <span className="text-xs text-slate-400 uppercase font-semibold">Total Order Terfilter</span>
                <div className="text-2xl font-black text-[#00E676] mt-1">
                  {filteredHistoryOrders.length} Order
                </div>
              </div>
              <div className="bg-[#111b21] border border-slate-800 p-5 rounded-2xl shadow-xl">
                <span className="text-xs text-slate-400 uppercase font-semibold">Total Nilai Transaksi</span>
                <div className="text-2xl font-black text-emerald-400 mt-1">
                  Rp {(filteredHistoryOrders?.reduce((acc, o) => acc + (o?.price ?? 0), 0) ?? 0)?.toLocaleString?.('id-ID')}
                </div>
              </div>
            </div>

            <div className="bg-[#111b21] rounded-2xl border border-slate-800 overflow-hidden shadow-xl mt-4">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#202c33] text-slate-300 border-b border-slate-700">
                  <tr>
                    <th className="p-3.5">ID Order</th>
                    <th className="p-3.5">Customer</th>
                    <th className="p-3.5">Game & Paket</th>
                    <th className="p-3.5">Harga</th>
                    <th className="p-3.5">Bukti Bayar</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Tanggal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filteredHistoryOrders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500 italic">
                        Tidak ada riwayat orderan untuk filter yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filteredHistoryOrders.map(ord => (
                      <tr key={ord.id} className="hover:bg-[#202c33]/40">
                        <td className="p-3.5 font-mono text-[#00E676]">#{ord.id}</td>
                        <td className="p-3.5 font-semibold text-slate-100">{ord.customer_name}</td>
                        <td className="p-3.5 text-slate-300">{ord.game_name} - {ord.package_name}</td>
                        <td className="p-3.5 font-bold text-emerald-400">Rp {(((ord as any).totalPrice || ord?.price) ?? 0)?.toLocaleString?.('id-ID')}</td>
                        <td className="p-3.5">
                          {(ord as any).proofOfPayment || ord.payment_proof ? (
                            <button
                              onClick={() => setViewingProofOrder(ord)}
                              className="px-2 py-1 bg-[#202c33] hover:bg-slate-700 text-[#00E676] rounded border border-slate-700 flex items-center gap-1 text-[11px] font-bold"
                            >
                              <FileText className="w-3.5 h-3.5" /> Lihat Bukti
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-500 italic">Tidak ada</span>
                          )}
                        </td>
                        <td className="p-3.5">
                          {renderStatusBadge(ord.status)}
                        </td>
                        <td className="p-3.5 text-slate-400">{(ord?.created || ord?.updated ? new Date(ord.created || ord.updated)?.toLocaleString?.('id-ID') : '-')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeMenu === 'customers' && (
          <div className="flex-1 p-6 overflow-y-auto space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
                  <User className="w-5 h-5 text-[#00E676]" /> Kelola Customer & Paket Joki
                </h2>
                <p className="text-xs text-slate-400">Semua customer terdaftar dengan nama format Cust-XXXX. Anda dapat mengedit paket joki masing-masing customer di sini.</p>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <input
                    type="text"
                    placeholder="Cari nama, username, no WA..."
                    value={customerSearchQuery}
                    onChange={e => setCustomerSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 bg-[#111b21] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                  />
                  <span className="absolute left-2.5 top-2.5 text-slate-400 text-xs">🔍</span>
                </div>
                <button
                  onClick={() => {
                    setEditingCust({
                      id: 'cust-' + Date.now(),
                      username: '',
                      name: `Cust-${custCounter} - `,
                      email: '',
                      phone: '',
                      role: 'CUSTOMER',
                      created: new Date().toISOString()
                    });
                    setShowCustModal(true);
                  }}
                  className="px-4 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl text-xs shadow-lg flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-4 h-4" /> Tambah Customer
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {users.filter(u => {
                if (u.role !== 'CUSTOMER') return false;
                const custOrders = adminLiveOrders.filter(o => 
                  o.status !== 'BELUM_ORDER' && (
                    o.customer_id === u.id || 
                    (o.customer_phone && u.phone && o.customer_phone === u.phone) ||
                    (o.customer_name || '')?.toLowerCase?.() === (u.name || '')?.toLowerCase?.() ||
                    (o.customer_name && u.name && extractCustCode(o.customer_name) === extractCustCode(u.name))
                  )
                );
                // Filter out customer data with no orders
                if (custOrders.length === 0) return false;

                if (!customerSearchQuery.trim()) return true;
                const q = customerSearchQuery.toLowerCase();
                return (u.name || '').toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q) || (u.phone || '').toLowerCase().includes(q);
              }).map(u => {
                const custOrders = adminLiveOrders.filter(o => 
                  o.status !== 'BELUM_ORDER' && (
                    o.customer_id === u.id || 
                    (o.customer_phone && u.phone && o.customer_phone === u.phone) ||
                    (o.customer_name || '')?.toLowerCase?.() === (u.name || '')?.toLowerCase?.() ||
                    (o.customer_name && u.name && extractCustCode(o.customer_name) === extractCustCode(u.name))
                  )
                );

                const isCustMuted = isUserMuted(u.id) || (u.phone && isUserMuted(u.phone));
                const custMuteSecs = Math.max(getMuteRemainingSeconds(u.id), u.phone ? getMuteRemainingSeconds(u.phone) : 0);

                return (
                  <div key={u.id} className="bg-[#111b21] border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3 flex flex-col justify-between">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="w-10 h-10 rounded-full bg-[#00E676]/20 text-[#00E676] font-extrabold flex items-center justify-center border border-[#00E676]/30">
                          {String(u?.name || 'U')?.charAt?.(0)?.toUpperCase?.()}
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => {
                              setEditingCust(u);
                              setShowCustModal(true);
                            }}
                            className="p-1.5 bg-[#202c33] text-amber-400 rounded-lg hover:bg-slate-700"
                            title="Edit Data Akun Customer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && (
                            <button
                              onClick={() => {
                                if (confirm(`Hapus customer ${u.name}?`)) deleteUser(u.id);
                              }}
                              className="p-1.5 bg-red-950/50 text-red-400 rounded-lg hover:bg-red-900"
                              title="Hapus Customer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <h3 className="text-sm font-bold text-slate-100">{u.name}</h3>
                        <p className="text-xs text-[#00E676] font-mono">@{u.username}</p>
                      </div>

                      {/* Anti-Spam Mute Status Controls */}
                      {isCustMuted ? (
                        <div className="p-2.5 bg-rose-950/70 border border-rose-500/50 rounded-xl flex items-center justify-between text-xs shadow-md">
                          <div className="flex items-center gap-1.5 text-rose-300 font-extrabold text-[11px]">
                            <AlertCircle className="w-3.5 h-3.5 text-rose-400 animate-pulse shrink-0" />
                            <span>🚫 Muted ({formatCountdown(custMuteSecs)})</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              unmuteUser(u.id);
                              if (u.phone) unmuteUser(u.phone);
                            }}
                            className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white font-bold text-[10px] rounded-lg shadow transition-colors"
                          >
                            Unmute
                          </button>
                        </div>
                      ) : (
                        <div className="p-2 bg-[#202c33]/40 border border-slate-800 rounded-xl flex items-center justify-between text-xs">
                          <span className="text-emerald-400 font-semibold text-[11px] flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#00E676]" /> Status Chat Normal
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              muteUser(u.id, 15);
                              if (u.phone) muteUser(u.phone, 15);
                            }}
                            className="px-2 py-0.5 bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-300 border border-slate-700 hover:border-rose-700 font-bold text-[10px] rounded-lg transition-colors"
                            title="Mute Customer ini selama 15 menit"
                          >
                            Mute 15m
                          </button>
                        </div>
                      )}

                      <div className="text-xs text-slate-300 space-y-0.5 bg-[#202c33]/50 p-2.5 rounded-xl border border-slate-800">
                        <div><span className="text-slate-500">WA:</span> {u.phone || '-'}</div>
                        <div><span className="text-slate-500">Email:</span> {u.email}</div>
                      </div>

                      {/* Section Paket Joki Customer */}
                      <div className="pt-2 border-t border-slate-800/80 space-y-2">
                        <div className="flex justify-between items-center text-[11px] font-bold text-slate-300">
                          <span className="flex items-center gap-1 text-[#00E676]">
                            <Gamepad2 className="w-3.5 h-3.5" /> Paket Joki Customer ({custOrders.length})
                          </span>
                        </div>

                        {custOrders.length > 0 ? (
                          <div className="space-y-2">
                            {custOrders.map(ord => (
                              <div key={ord.id} className="p-2.5 bg-[#202c33] border border-slate-700/80 rounded-xl space-y-1.5">
                                <div className="flex justify-between items-start">
                                  <div>
                                    <div className="font-bold text-slate-100 text-xs">{ord.game_name}</div>
                                    <div className="text-[11px] text-slate-400">{ord.package_name}</div>
                                  </div>
                                  <span className="px-2 py-0.5 bg-[#00E676]/20 text-[#00E676] text-[10px] font-bold rounded">
                                    {ord.status}
                                  </span>
                                </div>

                                <div className="flex justify-between items-center pt-1 border-t border-slate-800">
                                  <span className="text-xs font-bold text-emerald-400">Rp {(ord?.price ?? 0)?.toLocaleString?.('id-ID')}</span>
                                  <button
                                    onClick={() => {
                                      setEditingJokiOrder(ord);
                                      setShowEditJokiModal(true);
                                    }}
                                    className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg text-[11px] font-bold flex items-center gap-1 shadow"
                                  >
                                    <Edit2 className="w-3 h-3" /> Edit / Tambah Katalog
                                  </button>
                                </div>
                              </div>
                            ))}
                            <button
                              onClick={() => {
                                const defaultItem = items[0];
                                setEditingJokiOrder({
                                  id: 'ord-' + Date.now(),
                                  customer_id: u.id,
                                  customer_name: u.name,
                                  customer_phone: u.phone || '',
                                  game_name: defaultItem ? defaultItem.game_name : 'Mobile Legends',
                                  package_name: defaultItem ? defaultItem.package_name : 'Epic to Legend (Per Star)',
                                  price: defaultItem ? defaultItem.price : 30000,
                                  status: 'PROSES_WORKER',
                                  game_username: '',
                                  game_password: '',
                                  login_method: 'Moonton',
                                  created: new Date().toISOString(),
                                  updated: new Date().toISOString()
                                });
                                if (defaultItem) {
                                  setJokiModalCart(addCatalogToCartHelper([], defaultItem));
                                }
                                setShowEditJokiModal(true);
                              }}
                              className="w-full py-1.5 bg-[#202c33] hover:bg-slate-700 text-[#00E676] border border-slate-700/80 rounded-xl text-xs font-bold flex items-center justify-center gap-1 mt-2"
                            >
                              <Plus className="w-3.5 h-3.5" /> + Tambah Paket Joki Baru
                            </button>
                          </div>
                        ) : (
                          <div className="p-3 bg-[#202c33]/40 border border-slate-800 rounded-xl text-center space-y-2">
                            <span className="text-[11px] text-slate-500 italic block">Belum ada paket joki terdaftar</span>
                            <button
                              onClick={() => {
                                setEditingJokiOrder({
                                  id: 'ord-' + Date.now(),
                                  customer_id: u.id,
                                  customer_name: u.name,
                                  customer_phone: u.phone || '',
                                  game_name: 'Mobile Legends',
                                  package_name: 'Epic to Legend (Per Star)',
                                  price: 30000,
                                  status: 'PROSES_WORKER',
                                  game_username: '',
                                  game_password: '',
                                  login_method: 'Moonton',
                                  created: new Date().toISOString(),
                                  updated: new Date().toISOString()
                                });
                                setShowEditJokiModal(true);
                              }}
                              className="w-full py-1.5 bg-[#202c33] hover:bg-slate-700 text-[#00E676] border border-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1"
                            >
                              <Plus className="w-3.5 h-3.5" /> + Buat / Edit Paket Joki
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-800 flex justify-end">
                      <button
                        onClick={() => {
                          setSelectedOrderId('room_' + u.id);
                          setActiveMenu('chat');
                        }}
                        className="w-full py-2 bg-[#005C4B] hover:bg-[#004d40] text-white font-bold rounded-xl flex items-center justify-center gap-1.5 shadow"
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> Chat Langsung
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeMenu === 'staff' && (
          <div className="flex-1 p-6 overflow-y-auto space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold text-slate-100">Kelola Staf & Worker (Editable)</h2>
                <p className="text-xs text-slate-400">Tambah staf baru, edit role, atau hapus staf.</p>
              </div>
              <button
                onClick={() => {
                  setEditingStaff({
                    id: 'staff-' + Date.now(),
                    username: '',
                    name: '',
                    email: '',
                    phone: '',
                    role: 'WORKER',
                    created: new Date().toISOString()
                  });
                  setShowStaffModal(true);
                }}
                className="px-4 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl text-xs shadow-lg"
              >
                + Tambah Staf Baru
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {users.filter(u => u.role === 'ADMIN' || u.role === 'WORKER' || u.role === 'OWNER').map(staf => (
                <div key={staf.id} className="bg-[#111b21] border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="w-10 h-10 rounded-full bg-blue-500/20 text-blue-400 font-bold flex items-center justify-center">
                      {String(staf?.name || 'S')?.charAt?.(0)}
                    </span>
                    <span className="px-2.5 py-1 bg-[#202c33] text-blue-400 rounded-full text-[10px] font-bold uppercase">{staf.role}</span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-100">{staf.name}</h3>
                    <p className="text-xs text-slate-400 font-mono">@{staf.username}</p>
                  </div>
                  <div className="pt-2 border-t border-slate-800 text-xs text-slate-300 space-y-1">
                    <div>WhatsApp: {staf.phone || '-'}</div>
                    <div>Email: {staf.email}</div>
                  </div>
                  <div className="flex gap-2 pt-2">
                    <button
                      onClick={() => {
                        setEditingStaff(staf);
                        setShowStaffModal(true);
                      }}
                      className="flex-1 py-1.5 bg-[#202c33] text-amber-400 rounded-lg text-xs font-semibold hover:bg-slate-700"
                    >
                      Edit Staf
                    </button>
                    {isAdmin && (
                      <button
                        onClick={() => {
                          if (confirm(`Hapus staf ${staf.name}?`)) deleteUser(staf.id);
                        }}
                        className="px-3 py-1.5 bg-red-950/50 text-red-400 rounded-lg text-xs hover:bg-red-900"
                      >
                        Hapus
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeMenu === 'items' && (
          <div className="flex-1 p-6 overflow-y-auto space-y-4">
            <AdminCatalogManager />
          </div>
        )}

        {activeMenu === 'reviews' && (
          <div className="flex-1 p-6 overflow-y-auto space-y-4">
            <AdminReviewsManager />
          </div>
        )}

        {activeMenu === 'qrs' && isAdmin && (
          <div className="flex-1 p-6 overflow-y-auto space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-lg font-bold text-slate-100">Quick Reply Templates (Admin Only)</h2>
                <p className="text-xs text-slate-400">Template balasan cepat WhatsApp untuk admin.</p>
              </div>
              <button
                onClick={() => {
                  setEditingQr({
                    id: 'qr-' + Date.now(),
                    shortcut: '/s...',
                    title: '',
                    message: ''
                  });
                  setShowQrModal(true);
                }}
                className="px-4 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl text-xs shadow-lg"
              >
                + Tambah Quick Reply
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {quickReplies.map(qr => (
                <div key={qr.id} className="bg-[#111b21] border border-slate-800 rounded-2xl p-5 space-y-2 shadow-xl">
                  <div className="flex justify-between items-center">
                    <span className="px-2.5 py-1 bg-[#00E676]/20 text-[#00E676] rounded font-mono text-xs font-bold">{qr.shortcut}</span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setEditingQr(qr);
                          setShowQrModal(true);
                        }}
                        className="p-1 bg-[#202c33] text-amber-400 rounded hover:bg-slate-700 text-xs"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => deleteQuickReply(qr.id)}
                        className="p-1 bg-red-950/50 text-red-400 rounded hover:bg-red-900 text-xs"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                  <h3 className="text-sm font-bold text-slate-100">{qr.title}</h3>
                  <p className="text-xs text-slate-300 bg-[#202c33] p-3 rounded-xl border border-slate-700/60">{qr.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeMenu === 'attendance' && (() => {
          const todayStr = new Date().toISOString().split('T')[0];
          const todayRecord = attendance.find(a => a.staff_id === currentUser?.id && a.date === todayStr);
          return (
            <div className="flex-1 p-6 overflow-y-auto space-y-4">
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-bold text-slate-100">Absensi Staf & Pekerja Toko</h2>
                  <p className="text-xs text-slate-400">Kelola dan lihat absensi harian staf dan pekerja joki.</p>
                </div>
                {currentUser && (
                  <div className="flex gap-2">
                    {!todayRecord ? (
                      <button
                        onClick={() => checkInStaff(currentUser.id, currentUser.name)}
                        className="px-4 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl text-xs shadow-lg hover:opacity-90 active:scale-95 transition-all"
                      >
                        Absen Masuk (Check-In)
                      </button>
                    ) : !todayRecord.check_out ? (
                      <button
                        onClick={() => checkOutStaff(currentUser.id)}
                        className="px-4 py-2 bg-sky-500 text-white font-bold rounded-xl text-xs shadow-lg hover:opacity-90 active:scale-95 transition-all"
                      >
                        Absen Pulang (Check-Out)
                      </button>
                    ) : (
                      <div className="px-4 py-2 bg-[#202c33] text-slate-400 font-bold rounded-xl text-xs border border-slate-700">
                        Selesai Absen Hari Ini ✓
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-[#111b21] rounded-2xl border border-slate-800 overflow-hidden shadow-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#202c33] text-slate-300 border-b border-slate-700">
                    <tr>
                      <th className="p-3.5">Nama Staf</th>
                      <th className="p-3.5">Tanggal</th>
                      <th className="p-3.5">Jam Check-In</th>
                      <th className="p-3.5">Jam Check-Out</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5">Catatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {attendance.map(a => (
                      <tr key={a.id} className="hover:bg-[#202c33]/40">
                        <td className="p-3.5 font-bold text-slate-100">{a.staff_name}</td>
                        <td className="p-3.5 text-slate-300">{a.date}</td>
                        <td className="p-3.5 text-emerald-400 font-semibold">{a.check_in}</td>
                        <td className="p-3.5 text-sky-400 font-semibold">{a.check_out || '—'}</td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 bg-emerald-500/20 text-[#00E676] rounded font-bold">{a.status}</span>
                        </td>
                        <td className="p-3.5 text-slate-400">{a.notes || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {activeMenu === 'finance' && (() => {
          const todayStr = new Date().toISOString().split('T')[0];
          const currentMonthStr = todayStr.substring(0, 7);

          const filteredFinance = finance.filter(f => {
            const fDate = f.date || todayStr;
            if (financeFilterMode === 'DAILY') {
              return fDate === todayStr;
            }
            if (financeFilterMode === 'MONTHLY') {
              return fDate.startsWith(currentMonthStr);
            }
            if (financeFilterMode === 'CUSTOM_DATE') {
              return fDate === financeCustomDate;
            }
            return true; // 'ALL'
          });

          const totalInc = filteredFinance.filter(f => f.type !== 'EXPENSE').reduce((acc, f) => acc + f.amount, 0);
          const totalExp = filteredFinance.filter(f => f.type === 'EXPENSE').reduce((acc, f) => acc + f.amount, 0);
          const netProfit = totalInc - totalExp;

          const handleSaveFinance = (e: React.FormEvent) => {
            e.preventDefault();
            const amt = parseFloat(finAmount);
            if (isNaN(amt) || amt <= 0) {
              alert('Jumlah nominal harus berupa angka lebih dari 0.');
              return;
            }
            addFinanceRecord({
              type: finType,
              category: finCategory || 'Umum',
              amount: amt,
              description: finDesc || (finType === 'INCOME' ? 'Pemasukan Manual' : 'Pengeluaran Toko'),
              date: finDate || todayStr,
              created_by: currentUser?.name || 'Admin'
            });
            setShowFinanceModal(false);
            setFinAmount('');
            setFinDesc('');
          };

          return (
            <div className="flex-1 p-6 overflow-y-auto space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-black text-slate-100 flex items-center gap-2">
                    <DollarSign className="w-6 h-6 text-[#00E676]" />
                    Laporan Keuangan Toko
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">Filter dan pantau pendapatan, pengeluaran, serta laba bersih toko secara realtime.</p>
                </div>
                <button
                  onClick={() => setShowFinanceModal(true)}
                  className="px-4 py-2.5 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-extrabold text-xs rounded-xl shadow-lg flex items-center gap-1.5 transition-all"
                >
                  <Plus className="w-4 h-4" /> Catat Transaksi Manual
                </button>
              </div>

              {/* Filter Controls Bar */}
              <div className="bg-[#111b21] border border-slate-800 p-3.5 rounded-2xl shadow-md flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 bg-[#202c33] p-1 rounded-xl border border-slate-700 text-xs font-bold">
                  <button
                    onClick={() => setFinanceFilterMode('ALL')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${financeFilterMode === 'ALL' ? 'bg-[#00E676] text-[#111b21] shadow font-black' : 'text-slate-300 hover:text-slate-100'}`}
                  >
                    Semua Waktu
                  </button>
                  <button
                    onClick={() => setFinanceFilterMode('DAILY')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${financeFilterMode === 'DAILY' ? 'bg-[#00E676] text-[#111b21] shadow font-black' : 'text-slate-300 hover:text-slate-100'}`}
                  >
                    Hari Ini ({todayStr})
                  </button>
                  <button
                    onClick={() => setFinanceFilterMode('MONTHLY')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${financeFilterMode === 'MONTHLY' ? 'bg-[#00E676] text-[#111b21] shadow font-black' : 'text-slate-300 hover:text-slate-100'}`}
                  >
                    Bulan Ini ({currentMonthStr})
                  </button>
                  <button
                    onClick={() => setFinanceFilterMode('CUSTOM_DATE')}
                    className={`px-3 py-1.5 rounded-lg transition-all ${financeFilterMode === 'CUSTOM_DATE' ? 'bg-[#00E676] text-[#111b21] shadow font-black' : 'text-slate-300 hover:text-slate-100'}`}
                  >
                    Pilih Tanggal
                  </button>
                </div>

                {financeFilterMode === 'CUSTOM_DATE' && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 font-semibold">Pilih Tanggal:</span>
                    <input
                      type="date"
                      value={financeCustomDate}
                      onChange={e => setFinanceCustomDate(e.target.value)}
                      className="px-3 py-1.5 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                    />
                  </div>
                )}
              </div>

              {/* Dynamic Summary Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#111b21] border border-emerald-500/30 p-5 rounded-2xl shadow-xl">
                  <span className="text-xs text-emerald-400 uppercase font-bold tracking-wider">Total Pemasukan</span>
                  <div className="text-2xl font-black text-[#00E676] mt-1">
                    Rp {(totalInc ?? 0)?.toLocaleString?.('id-ID')}
                  </div>
                </div>

                <div className="bg-[#111b21] border border-red-500/30 p-5 rounded-2xl shadow-xl">
                  <span className="text-xs text-red-400 uppercase font-bold tracking-wider">Total Pengeluaran</span>
                  <div className="text-2xl font-black text-red-400 mt-1">
                    Rp {(totalExp ?? 0)?.toLocaleString?.('id-ID')}
                  </div>
                </div>

                <div className="bg-[#111b21] border border-blue-500/30 p-5 rounded-2xl shadow-xl">
                  <span className="text-xs text-blue-400 uppercase font-bold tracking-wider">Laba Bersih Toko</span>
                  <div className={`text-2xl font-black mt-1 ${netProfit >= 0 ? 'text-blue-400' : 'text-rose-400'}`}>
                    Rp {(netProfit ?? 0)?.toLocaleString?.('id-ID')}
                  </div>
                </div>

                <div className="bg-[#111b21] border border-slate-800 p-5 rounded-2xl shadow-xl">
                  <span className="text-xs text-slate-400 uppercase font-bold tracking-wider">Total Transaksi</span>
                  <div className="text-2xl font-black text-amber-400 mt-1">
                    {filteredFinance.length} Record
                  </div>
                </div>
              </div>

              {/* Finance Data Table */}
              <div className="bg-[#111b21] rounded-2xl border border-slate-800 overflow-hidden shadow-xl mt-2">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#202c33] text-slate-300 border-b border-slate-700">
                    <tr>
                      <th className="p-3.5">Tanggal</th>
                      <th className="p-3.5">Tipe</th>
                      <th className="p-3.5">Kategori</th>
                      <th className="p-3.5">Deskripsi</th>
                      <th className="p-3.5">Jumlah (Rp)</th>
                      <th className="p-3.5">Pencatat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {filteredFinance.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-500 italic">
                          Tidak ada data transaksi keuangan untuk filter yang dipilih.
                        </td>
                      </tr>
                    ) : (
                      filteredFinance.map(f => (
                        <tr key={f.id} className="hover:bg-[#202c33]/40">
                          <td className="p-3.5 text-slate-300 font-mono">{f.date}</td>
                          <td className="p-3.5">
                            <span className={`px-2 py-0.5 rounded font-extrabold text-[10px] ${f.type === 'EXPENSE' ? 'bg-red-500/20 text-red-400 border border-red-500/30' : 'bg-emerald-500/20 text-[#00E676] border border-emerald-500/30'}`}>
                              {f.type === 'EXPENSE' ? 'PENGELUARAN' : 'PEMASUKAN'}
                            </span>
                          </td>
                          <td className="p-3.5 font-bold text-slate-100">{f.category}</td>
                          <td className="p-3.5 text-slate-300">{f.description}</td>
                          <td className={`p-3.5 font-black text-sm ${f.type === 'EXPENSE' ? 'text-red-400' : 'text-[#00E676]'}`}>
                            {f.type === 'EXPENSE' ? '-' : '+'}Rp {(f?.amount ?? 0)?.toLocaleString?.('id-ID')}
                          </td>
                          <td className="p-3.5 text-slate-400">{f.created_by}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Modal Catat Transaksi Finance */}
              {showFinanceModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
                  <div className="bg-[#111b21] border border-slate-700 w-full max-w-md rounded-2xl shadow-2xl p-6 text-slate-100 space-y-4">
                    <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                      <h3 className="text-base font-black text-[#00E676] flex items-center gap-2">
                        <DollarSign className="w-5 h-5" /> Catat Transaksi Keuangan
                      </h3>
                      <button onClick={() => setShowFinanceModal(false)} className="text-slate-400 hover:text-slate-200">
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <form onSubmit={handleSaveFinance} className="space-y-3 text-xs">
                      <div>
                        <label className="block text-slate-300 font-bold mb-1">Jenis Transaksi</label>
                        <div className="grid grid-cols-2 gap-2 p-1 bg-[#202c33] rounded-xl border border-slate-700">
                          <button
                            type="button"
                            onClick={() => setFinType('INCOME')}
                            className={`py-2 text-center rounded-lg font-extrabold ${finType === 'INCOME' ? 'bg-[#00E676] text-[#111b21]' : 'text-slate-400'}`}
                          >
                            + Pemasukan
                          </button>
                          <button
                            type="button"
                            onClick={() => setFinType('EXPENSE')}
                            className={`py-2 text-center rounded-lg font-extrabold ${finType === 'EXPENSE' ? 'bg-red-500 text-white' : 'text-slate-400'}`}
                          >
                            - Pengeluaran
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="block text-slate-300 font-bold mb-1">Tanggal Transaksi</label>
                        <input
                          type="date"
                          required
                          value={finDate}
                          onChange={e => setFinDate(e.target.value)}
                          className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 font-bold mb-1">Kategori</label>
                        <input
                          type="text"
                          required
                          value={finCategory}
                          onChange={e => setFinCategory(e.target.value)}
                          placeholder="Contoh: Joki Mobile Legends / Gaji Worker / Operasional"
                          className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 font-bold mb-1">Nominal Jumlah (Rp)</label>
                        <input
                          type="number"
                          required
                          value={finAmount}
                          onChange={e => setFinAmount(e.target.value)}
                          placeholder="Contoh: 150000"
                          className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 font-bold text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 font-bold mb-1">Deskripsi / Keterangan</label>
                        <textarea
                          rows={2}
                          value={finDesc}
                          onChange={e => setFinDesc(e.target.value)}
                          placeholder="Keterangan transaksi..."
                          className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                        />
                      </div>

                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowFinanceModal(false)}
                          className="flex-1 py-3 bg-[#202c33] text-slate-300 font-bold rounded-xl"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          className="flex-1 py-3 bg-[#00E676] text-[#111b21] font-black rounded-xl shadow-lg"
                        >
                          Simpan Record
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {activeMenu === 'settings' && (
          <div className="flex-1 p-6 overflow-y-auto space-y-6 max-w-4xl">
            <div>
              <h2 className="text-xl font-black text-slate-100 flex items-center gap-2">
                <Settings className="w-6 h-6 text-[#00E676]" />
                Pengaturan Admin & Metode Pembayaran
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Kelola status keaktifan Admin (Online/Offline) dan rekening pembayaran QRIS / DANA yang akan tampil secara dinamis pada UI Customer.
              </p>
            </div>

            {/* 0. Admin Profile / Store Avatar Setting */}
            <div className="bg-[#111b21] border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
              <h3 className="text-sm font-bold text-slate-200 flex items-center justify-between">
                <span>Foto Profile Admin / Logo Bar Atas Customer</span>
                <span className="text-xs text-[#00E676] font-semibold">Tampil di Header HP & Customer</span>
              </h3>

              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="relative shrink-0">
                  {storeAvatarUrl ? (
                    <img 
                      src={storeAvatarUrl} 
                      alt="Avatar Admin" 
                      className="w-16 h-16 rounded-full object-cover border-2 border-[#00E676] shadow-lg"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-[#005C4B] border-2 border-[#00E676] flex items-center justify-center text-[#00E676] font-black text-xl shadow-lg">
                      ES
                    </div>
                  )}
                  <span className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-[#111b21] ${adminStatus === 'ONLINE' ? 'bg-[#00E676] animate-pulse' : 'bg-amber-400'}`} />
                </div>

                <div className="flex-1 w-full space-y-2">
                  <input
                    type="text"
                    value={storeAvatarUrl || ''}
                    onChange={e => updatePaymentSettings({ storeAvatarUrl: e.target.value })}
                    placeholder="Masukkan URL Foto Profil Admin..."
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00E676]"
                  />
                  <label className="block w-full text-center py-2 bg-[#202c33] hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer border border-slate-600 transition-colors">
                    Upload Foto Profil Baru
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          try {
                            const compressed = await compressImage(file, 400, 0.8);
                            updatePaymentSettings({ storeAvatarUrl: compressed });
                          } catch (err) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              updatePaymentSettings({ storeAvatarUrl: reader.result as string });
                            };
                            reader.readAsDataURL(file);
                          }
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* 1. Admin Status Toggle */}
            <div className="bg-[#111b21] border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
              <h3 className="text-sm font-bold text-slate-200 flex items-center justify-between">
                <span>Status Keaktifan Admin & Worker</span>
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${adminStatus === 'ONLINE' ? 'bg-emerald-500/20 text-[#00E676] border border-[#00E676]/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'}`}>
                  <span className={`w-2 h-2 rounded-full ${adminStatus === 'ONLINE' ? 'bg-[#00E676] animate-pulse' : 'bg-amber-400'}`} />
                  {adminStatus === 'ONLINE' ? 'ONLINE • SIAP MELAYANI' : 'OFFLINE • BALAS SLOW'}
                </span>
              </h3>
              
              <p className="text-[11px] text-slate-400 leading-relaxed">
                ⚡ <span className="text-slate-300 font-semibold">Otomatis Realtime:</span> Status keaktifan otomatis disinkronkan secara realtime. Saat ada Staff/Admin/Worker yang sedang mengakses website, status otomatis <span className="text-[#00E676] font-bold">ONLINE</span>. Ketika tidak ada satupun Staff yang mengakses website, status otomatis berubah menjadi <span className="text-amber-400 font-bold">OFFLINE</span> tanpa perlu disetel manual.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => updatePaymentSettings({ adminStatus: 'ONLINE' })}
                  className={`p-4 rounded-xl border flex items-center gap-3 transition-all ${adminStatus === 'ONLINE' ? 'bg-[#005C4B]/40 border-[#00E676] text-white shadow-lg' : 'bg-[#202c33]/50 border-slate-700 text-slate-400 hover:text-slate-200'}`}
                >
                  <div className="w-3 h-3 rounded-full bg-[#00E676] shadow-lg shadow-[#00E676]/50" />
                  <div className="text-left">
                    <div className="text-xs font-bold">Refresh ONLINE (Manual)</div>
                    <div className="text-[10px] text-slate-300">Deteksi ulang kehadiran & nyalakan hijau</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => updatePaymentSettings({ adminStatus: 'OFFLINE' })}
                  className={`p-4 rounded-xl border flex items-center gap-3 transition-all ${adminStatus === 'OFFLINE' ? 'bg-amber-950/40 border-amber-500 text-white shadow-lg' : 'bg-[#202c33]/50 border-slate-700 text-slate-400 hover:text-slate-200'}`}
                >
                  <div className="w-3 h-3 rounded-full bg-amber-400 shadow-lg shadow-amber-400/50" />
                  <div className="text-left">
                    <div className="text-xs font-bold">Paksa OFFLINE</div>
                    <div className="text-[10px] text-slate-300">Set status offline sementara (Balas slow)</div>
                  </div>
                </button>
              </div>
            </div>

            {/* 1.5. Store Operating Hours & Closed Banner Notice */}
            <div className="bg-[#111b21] border border-slate-800 rounded-2xl p-5 space-y-5 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-200 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-400" />
                    <span>Jam Operasional Toko & Pengumuman Toko Tutup</span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Atur jam buka/tutup toko dan pesan pengumuman yang otomatis tampil di UI Customer saat toko sedang tutup.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold flex items-center gap-1.5 border ${isStoreClosed ? 'bg-amber-950/80 text-amber-300 border-amber-600/50' : 'bg-emerald-500/20 text-[#00E676] border-[#00E676]/30'}`}>
                    <span className={`w-2 h-2 rounded-full ${isStoreClosed ? 'bg-amber-400' : 'bg-[#00E676] animate-pulse'}`} />
                    {isStoreClosed ? 'TOKO TUTUP SEKARANG' : 'TOKO BUKA SEKARANG'}
                  </span>
                </div>
              </div>

              {/* Status Mode Selectors */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-300">Mode Status Toko</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => updateStoreSettings({ storeForceStatus: 'AUTO' })}
                    className={`p-3 rounded-xl border flex flex-col items-start gap-1 text-left transition-all ${storeForceStatus === 'AUTO' ? 'bg-[#005C4B]/40 border-[#00E676] text-white shadow-md' : 'bg-[#202c33]/50 border-slate-700 text-slate-400 hover:text-slate-200'}`}
                  >
                    <span className="text-xs font-bold flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#00E676]" />
                      Otomatis Jam Buka
                    </span>
                    <span className="text-[10px] text-slate-300">Ikuti jam operasional ({String(storeOpenHour).padStart(2, '0')}.00 - {String(storeCloseHour).padStart(2, '0')}.00 WIB)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateStoreSettings({ storeForceStatus: 'OPEN' })}
                    className={`p-3 rounded-xl border flex flex-col items-start gap-1 text-left transition-all ${storeForceStatus === 'OPEN' ? 'bg-emerald-950/40 border-emerald-500 text-white shadow-md' : 'bg-[#202c33]/50 border-slate-700 text-slate-400 hover:text-slate-200'}`}
                  >
                    <span className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      Paksa Buka (OPEN)
                    </span>
                    <span className="text-[10px] text-slate-300">Buka 24 jam tanpa melihat jam sistem</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updateStoreSettings({ storeForceStatus: 'CLOSED' })}
                    className={`p-3 rounded-xl border flex flex-col items-start gap-1 text-left transition-all ${storeForceStatus === 'CLOSED' ? 'bg-amber-950/60 border-amber-500 text-amber-200 shadow-md' : 'bg-[#202c33]/50 border-slate-700 text-slate-400 hover:text-slate-200'}`}
                  >
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                      Paksa Tutup (CLOSED)
                    </span>
                    <span className="text-[10px] text-slate-300">Tutup sekarang & tampilkan banner toko tutup</span>
                  </button>
                </div>
              </div>

              {/* Operating Hours Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#202c33]/60 p-4 rounded-xl border border-slate-800">
                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Jam Buka Toko (WIB)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={storeOpenHour}
                      onChange={e => updateStoreSettings({ storeOpenHour: parseInt(e.target.value, 10) || 0 })}
                      className="w-full p-2.5 bg-[#111b21] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                    />
                    <span className="text-xs text-slate-400 font-bold shrink-0">:00 WIB</span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-300 mb-1">Jam Tutup Toko (WIB)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={23}
                      value={storeCloseHour}
                      onChange={e => updateStoreSettings({ storeCloseHour: parseInt(e.target.value, 10) || 0 })}
                      className="w-full p-2.5 bg-[#111b21] border border-slate-700 rounded-xl text-xs text-slate-100 focus:outline-none focus:border-[#00E676]"
                    />
                    <span className="text-xs text-slate-400 font-bold shrink-0">:00 WIB</span>
                  </div>
                </div>
              </div>

              {/* Teks Pengumuman Toko Tutup Input & Live Preview */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-300">Teks Pengumuman / Banner Toko (Tampil di Customer UI)</label>
                  <span className="text-[10px] text-[#00E676] font-semibold shrink-0">Tersinkron Realtime ke Customer</span>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    value={storeClosedNoticeText}
                    onChange={e => updateStoreSettings({ storeClosedNoticeText: e.target.value })}
                    placeholder="Contoh: ⏰ Toko buka lagi jam 09:00 WIB <3"
                    className="flex-1 p-3 bg-[#202c33] border border-slate-700 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00E676]"
                  />
                  {storeClosedNoticeText && (
                    <button
                      type="button"
                      onClick={() => updateStoreSettings({ storeClosedNoticeText: '' })}
                      className="px-3 py-2.5 bg-red-500/20 hover:bg-red-500/30 text-red-300 border border-red-500/30 rounded-xl text-xs font-bold transition-all shrink-0 active:scale-95 flex items-center justify-center gap-1"
                    >
                      <span>Kosongkan / Sembunyikan</span>
                    </button>
                  )}
                </div>

                <p className="text-[11px] text-slate-400 leading-relaxed">
                  💡 <span className="text-slate-300 font-semibold">Aturan Tampilan Banner:</span> Saat toko <span className="text-[#00E676] font-bold">BUKA</span>, banner akan <span className="text-emerald-400 font-bold">otomatis tersembunyi/hilang</span> jika teks di atas dikosongkan. Jika diisi, banner pengumuman akan muncul di atas UI Customer. Saat toko <span className="text-amber-400 font-bold">TUTUP</span>, banner akan selalu muncul.
                </p>

                {/* Live Banner Preview Box */}
                <div className="space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Preview Banner UI Customer:</span>
                  {(isStoreClosed || Boolean(storeClosedNoticeText && storeClosedNoticeText.trim().length > 0)) ? (
                    <div className="w-full bg-[#032217] border border-[#00E676]/40 rounded-xl text-[#00E676] p-3 text-xs font-medium flex items-center justify-center gap-2 shadow-inner">
                      <Clock className="w-4 h-4 text-[#00E676] shrink-0 animate-pulse" />
                      <span className="text-center font-semibold">{storeClosedNoticeText?.trim() || `⏰ Toko sedang tutup. Buka kembali pukul ${String(storeOpenHour || 9).padStart(2, '0')}:00 WIB`}</span>
                    </div>
                  ) : (
                    <div className="w-full bg-[#202c33]/40 border border-slate-700/50 border-dashed rounded-xl text-slate-400 p-3 text-xs text-center italic">
                      (Banner otomatis tersembunyi dari Customer UI karena toko BUKA dan pesan dikosongkan)
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 2. QRIS & DANA Payment Settings */}
            <div className="bg-[#111b21] border border-slate-800 rounded-2xl p-5 space-y-5 shadow-xl">
              <h3 className="text-sm font-bold text-slate-200">Konfigurasi Metode Pembayaran Customer</h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* QRIS Upload / URL */}
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-slate-300">1. Gambar Barcode QRIS All Payment</label>
                  <div className="bg-[#202c33] p-3 rounded-2xl border border-slate-700 flex flex-col items-center justify-center space-y-3">
                    <img 
                      src={qrisImageUrl} 
                      alt="QRIS Preview" 
                      className="w-48 h-48 object-contain rounded-xl bg-white p-2 border border-slate-600 shadow-md"
                      onError={(e) => {
                        (e.target as HTMLElement).setAttribute('src', 'https://images.unsplash.com/photo-1628155930542-3c7a64e2c833?auto=format&fit=crop&w=600&q=80');
                      }}
                    />
                    <div className="w-full space-y-2">
                      <input
                        type="text"
                        value={qrisImageUrl}
                        onChange={e => updatePaymentSettings({ qrisImageUrl: e.target.value })}
                        placeholder="Masukkan URL Gambar QRIS..."
                        className="w-full p-2.5 bg-[#111b21] border border-slate-700 rounded-xl text-xs text-slate-100"
                      />
                      <label className="block w-full text-center py-2 bg-[#202c33] hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-xs cursor-pointer border border-slate-600">
                        Upload Foto QRIS dari HP / PC
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={e => {
                            const file = e.target.files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onloadend = () => {
                                updatePaymentSettings({ qrisImageUrl: reader.result as string });
                              };
                              reader.readAsDataURL(file);
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* DANA Account Settings */}
                <div className="space-y-4">
                  <label className="block text-xs font-bold text-slate-300">2. Akun E-Wallet DANA</label>
                  <div className="bg-[#202c33] p-4 rounded-2xl border border-slate-700 space-y-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Nomor DANA Admin</label>
                      <input
                        type="text"
                        value={danaNumber}
                        onChange={e => updatePaymentSettings({ danaNumber: e.target.value })}
                        placeholder="Contoh: 0812-3456-7890"
                        className="w-full p-2.5 bg-[#111b21] border border-slate-700 rounded-xl text-xs text-slate-100 font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Nama Pemilik Akun DANA</label>
                      <input
                        type="text"
                        value={danaName}
                        onChange={e => updatePaymentSettings({ danaName: e.target.value })}
                        placeholder="Contoh: ENTONG CHAT OFFICIAL"
                        className="w-full p-2.5 bg-[#111b21] border border-slate-700 rounded-xl text-xs text-slate-100 font-bold"
                      />
                    </div>
                    
                    <div className="p-3 bg-blue-950/40 border border-blue-500/30 rounded-xl text-[11px] text-blue-200">
                      Data ini akan tampil otomatis di checkout customer saat memilih metode pembayaran DANA.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeMenu === 'database-quota' && (
          <div className="flex-1 p-6 overflow-y-auto bg-[#111b21] text-slate-100">
            <div className="max-w-5xl mx-auto space-y-6">
              {/* Header */}
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <h2 className="text-xl font-black text-slate-100 flex items-center gap-2">
                    <Database className="w-6 h-6 text-[#00E676]" /> Realtime Database & Quota Monitor
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Pantau penggunaan kuota database Firestore, jumlah dokumen, dan status sinkronisasi secara real-time.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-500/10 text-[#00E676] border border-[#00E676]/30 rounded-xl text-xs font-bold">
                    <span className="w-2 h-2 rounded-full bg-[#00E676] animate-ping" />
                    Connected (Firestore Live)
                  </span>
                </div>
              </div>

              {/* Grid Metric Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#1f2c34] p-4 rounded-2xl border border-slate-800 shadow">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-slate-400 font-semibold">Total Orderan</span>
                    <ShoppingBag className="w-4 h-4 text-[#00E676]" />
                  </div>
                  <div className="text-2xl font-black text-slate-100">{orders.length}</div>
                  <div className="text-[10px] text-emerald-400 mt-1">~{Math.round(orders.length * 0.5)} KB payload</div>
                </div>

                <div className="bg-[#1f2c34] p-4 rounded-2xl border border-slate-800 shadow">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-slate-400 font-semibold">Total Pesan Chat</span>
                    <MessageSquare className="w-4 h-4 text-blue-400" />
                  </div>
                  <div className="text-2xl font-black text-slate-100">{chats.length}</div>
                  <div className="text-[10px] text-blue-400 mt-1">Max 200 buffered locally</div>
                </div>

                <div className="bg-[#1f2c34] p-4 rounded-2xl border border-slate-800 shadow">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-slate-400 font-semibold">Total Pelanggan</span>
                    <Users className="w-4 h-4 text-purple-400" />
                  </div>
                  <div className="text-2xl font-black text-slate-100">{users.length}</div>
                  <div className="text-[10px] text-purple-400 mt-1">Terdaftar & tersinkron</div>
                </div>

                <div className="bg-[#1f2c34] p-4 rounded-2xl border border-slate-800 shadow">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-slate-400 font-semibold">Total Katalog Item</span>
                    <Gamepad2 className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-black text-slate-100">{items.length}</div>
                  <div className="text-[10px] text-amber-400 mt-1">Paket joki aktif</div>
                </div>
              </div>

              {/* Quota Usage Bars */}
              <div className="bg-[#1f2c34] p-5 rounded-2xl border border-slate-800 shadow space-y-4">
                <h3 className="text-sm font-bold text-slate-100">Estimasi Kuota & Kapasitas Firestore Free Tier</h3>
                
                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300 font-semibold">Kapasitas Dokumen Database</span>
                      <span className="text-[#00E676] font-bold">{orders.length + chats.length + users.length + items.length} / 50,000 Dokumen</span>
                    </div>
                    <div className="w-full bg-[#111b21] h-2.5 rounded-full overflow-hidden border border-slate-700">
                      <div 
                        className="bg-[#00E676] h-full rounded-full transition-all duration-500" 
                        style={{ width: `${Math.min(100, Math.max(2, ((orders.length + chats.length + users.length + items.length) / 50000) * 100))}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-300 font-semibold">Perkiraan Penyimpanan Data (Storage)</span>
                      <span className="text-blue-400 font-bold">~{Math.round((orders.length * 1.5 + chats.length * 0.8 + users.length * 0.5) / 1024 * 100) / 100} MB / 1024 MB (1 GB)</span>
                    </div>
                    <div className="w-full bg-[#111b21] h-2.5 rounded-full overflow-hidden border border-slate-700">
                      <div 
                        className="bg-blue-500 h-full rounded-full transition-all duration-500" 
                        style={{ width: `${Math.min(100, Math.max(1, ((orders.length * 1.5 + chats.length * 0.8) / 1024 / 1024) * 100))}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-slate-800 text-xs">
                  <div className="bg-[#111b21] p-3 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block mb-1">Read Operations / Hari</span>
                    <span className="text-slate-100 font-black text-sm">~{Math.round((chats.length + orders.length) * 12)} / 50,000</span>
                  </div>
                  <div className="bg-[#111b21] p-3 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block mb-1">Write Operations / Hari</span>
                    <span className="text-slate-100 font-black text-sm">~{Math.round(orders.length + chats.length * 0.5)} / 20,000</span>
                  </div>
                  <div className="bg-[#111b21] p-3 rounded-xl border border-slate-800">
                    <span className="text-slate-400 block mb-1">Status Keamanan & Rules</span>
                    <span className="text-emerald-400 font-black text-sm">✓ Secure & Active</span>
                  </div>
                </div>
              </div>

              {/* Maintenance Actions */}
              <div className="bg-[#1f2c34] p-5 rounded-2xl border border-slate-800 shadow space-y-4">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-sm font-bold text-slate-100">Pemeliharaan & Optimasi Database & Auto Clear Cache</h4>
                    <p className="text-xs text-slate-400 mt-0.5">Optimalkan memori lokal, bersihkan cache chat berlebih, dan reset kuota Firestore.</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => optimizeDatabase()}
                      className="px-4 py-2 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-black rounded-xl text-xs transition-colors flex items-center gap-1.5 shadow-lg shadow-[#00E676]/20"
                    >
                      ⚡ Optimasi Total & Vacuum DB
                    </button>
                    <button
                      type="button"
                      onClick={() => resetQuotaExceeded()}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5"
                    >
                      🔄 Reset Quota & Reconnect
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('Hapus seluruh cache chat & order lama di LocalStorage untuk mengosongkan memori?')) {
                          try {
                            localStorage.removeItem('entong_chats');
                            localStorage.removeItem('entong_orders');
                            localStorage.removeItem('firestore_quota_exceeded');
                            alert('Cache lokal berhasil dibersihkan total!');
                            window.location.reload();
                          } catch (e) {
                            alert('Gagal membersihkan cache.');
                          }
                        }
                      }}
                      className="px-4 py-2 bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold rounded-xl text-xs border border-rose-500/40 transition-colors flex items-center gap-1.5"
                    >
                      🧹 Auto Clear Cache (Vacuum)
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* ========================================================= */}
      {/* MODALS                                                    */}
      {/* ========================================================= */}

      {/* Item Modal */}
      {showItemModal && editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#111b21] border border-slate-700 rounded-2xl p-6 text-slate-100">
            <h3 className="text-base font-bold mb-4">Tambah / Edit Paket Joki</h3>
            <form onSubmit={async e => {
              e.preventDefault();
              if (isItemLoading) return;
              setIsItemLoading(true);
              try {
                await saveItem(editingItem);
                setShowItemModal(false);
                alert('Item berhasil disimpan!');
              } catch (err) {
                 alert('Gagal menyimpan item.');
              } finally {
                setIsItemLoading(false);
              }
            }} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Nama Game</label>
                <input
                  type="text"
                  required
                  value={editingItem.game_name}
                  onChange={e => setEditingItem({ ...editingItem, game_name: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Nama Paket</label>
                <input
                  type="text"
                  required
                  value={editingItem.package_name}
                  onChange={e => setEditingItem({ ...editingItem, package_name: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Harga (Rp)</label>
                <input
                  type="number"
                  required
                  value={editingItem.price}
                  onChange={e => setEditingItem({ ...editingItem, price: Number(e.target.value) })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Estimasi Pengerjaan</label>
                <input
                  type="text"
                  required
                  value={editingItem.estimated_time}
                  onChange={e => setEditingItem({ ...editingItem, estimated_time: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Deskripsi Paket / Katalog</label>
                <textarea
                  value={editingItem.description || (editingItem as any).deskripsi || ''}
                  onChange={e => setEditingItem({ ...editingItem, description: e.target.value, deskripsi: e.target.value } as any)}
                  rows={3}
                  placeholder="Masukkan deskripsi detail paket..."
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 focus:outline-none focus:border-[#00E676] resize-none"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Status Ketersediaan (Buka / Tutup Order)</label>
                <button
                  type="button"
                  onClick={() => setEditingItem({ ...editingItem, is_closed: !editingItem.is_closed })}
                  className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold border flex items-center justify-between transition-all ${!editingItem.is_closed ? 'bg-emerald-500/20 text-[#00E676] border-emerald-500/50' : 'bg-rose-500/20 text-rose-300 border-rose-500/50'}`}
                >
                  <span>{editingItem.is_closed ? '🔴 TUTUP (Produk tidak tersedia)' : '🟢 BUKA (Order tersedia)'}</span>
                  <span className="underline font-normal">Klik untuk Ubah</span>
                </button>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="item_is_closed"
                  checked={!!editingItem.is_closed}
                  onChange={e => setEditingItem({ ...editingItem, is_closed: e.target.checked })}
                  className="w-4 h-4 accent-[#00E676] rounded"
                />
                <label htmlFor="item_is_closed" className="text-slate-300 font-bold cursor-pointer">
                  Tutup Order (Produk Tidak Tersedia / Tulis: Produk tidak tersedia, tunggu admin open order lagi)
                </label>
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowItemModal(false)} className="flex-1 py-2 bg-[#202c33] text-slate-300 rounded-xl">Batal</button>
                <button type="submit" className="flex-1 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl">Simpan Paket</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Reply Modal */}
      {showQrModal && editingQr && isAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#111b21] border border-slate-700 rounded-2xl p-6 text-slate-100">
            <h3 className="text-base font-bold mb-4">Tambah / Edit Quick Reply</h3>
            <form onSubmit={e => {
              e.preventDefault();
              saveQuickReply(editingQr);
              setShowQrModal(false);
            }} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Shortcut (misal: /salam)</label>
                <input
                  type="text"
                  required
                  value={editingQr.shortcut}
                  onChange={e => setEditingQr({ ...editingQr, shortcut: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Judul / Kategori</label>
                <input
                  type="text"
                  required
                  value={editingQr.title}
                  onChange={e => setEditingQr({ ...editingQr, title: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Pesan Balasan</label>
                <textarea
                  required
                  value={editingQr.message}
                  onChange={e => setEditingQr({ ...editingQr, message: e.target.value })}
                  rows={3}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowQrModal(false)} className="flex-1 py-2 bg-[#202c33] text-slate-300 rounded-xl">Batal</button>
                <button type="submit" className="flex-1 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl">Simpan Template</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Modal */}
      {showCustModal && editingCust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#111b21] border border-slate-700 rounded-2xl p-6 text-slate-100">
            <h3 className="text-base font-bold mb-4">Tambah / Edit Data Customer</h3>
            <form onSubmit={e => {
              e.preventDefault();
              saveUser(editingCust);
              setShowCustModal(false);
            }} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={editingCust.name}
                  onChange={e => setEditingCust({ ...editingCust, name: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={editingCust.username}
                  onChange={e => setEditingCust({ ...editingCust, username: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Password Baru (Opsional)</label>
                <input
                  type="text"
                  placeholder="Kosongkan jika tidak diubah"
                  value={editingCust.password || ''}
                  onChange={e => setEditingCust({ ...editingCust, password: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">No WhatsApp</label>
                <input
                  type="tel"
                  required
                  value={editingCust.phone}
                  onChange={e => setEditingCust({ ...editingCust, phone: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={editingCust.email}
                  onChange={e => setEditingCust({ ...editingCust, email: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Foto Profil / Avatar Customer</label>
                <div className="flex items-center gap-3">
                  {editingCust.avatar ? (
                    <img src={editingCust.avatar} alt="Avatar" className="w-10 h-10 rounded-full object-cover border border-[#00E676]/40 shadow shrink-0" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#202c33] border border-slate-700 flex items-center justify-center text-slate-400 text-xs font-bold shrink-0">
                      {editingCust.name?.[0] || 'C'}
                    </div>
                  )}
                  <input
                    type="text"
                    placeholder="https://... atau upload file"
                    value={editingCust.avatar || ''}
                    onChange={e => setEditingCust({ ...editingCust, avatar: e.target.value })}
                    className="flex-1 p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 text-xs"
                  />
                  <label className="px-3 py-2 bg-[#202c33] hover:bg-slate-700 text-[#00E676] font-bold rounded-xl text-xs cursor-pointer border border-slate-600 transition-colors shrink-0">
                    Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          try {
                            const compressed = await compressImage(file, 300, 0.8);
                            setEditingCust({ ...editingCust, avatar: compressed });
                          } catch (err) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setEditingCust({ ...editingCust, avatar: reader.result as string });
                            };
                            reader.readAsDataURL(file);
                          }
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowCustModal(false)} className="flex-1 py-2 bg-[#202c33] text-slate-300 rounded-xl">Batal</button>
                <button type="submit" className="flex-1 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl">Simpan Customer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Paket Joki Modal (Kelola Customer) */}
      {showEditJokiModal && editingJokiOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-lg bg-[#111b21] border border-[#00E676]/30 rounded-2xl p-6 text-slate-100 shadow-2xl space-y-4 my-auto">
            <div className="flex justify-between items-center border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                  <Gamepad2 className="w-5 h-5 text-[#00E676]" /> Edit Paket Joki Customer
                </h3>
                <p className="text-xs text-slate-400">Customer: <span className="text-[#00E676] font-bold">{editingJokiOrder.customer_name}</span></p>
              </div>
              <button type="button" onClick={() => setShowEditJokiModal(false)} className="text-slate-400 hover:text-slate-100 text-lg font-bold">✕</button>
            </div>

            <form onSubmit={async e => {
              e.preventDefault();
              if (isJokiLoading) return;
              setIsJokiLoading(true);
              try {
                const summary = calcCartSummaryHelper(jokiModalCart, editingJokiOrder.game_name, editingJokiOrder.package_name, editingJokiOrder.price);
                const updatedObj = {
                  ...editingJokiOrder,
                  game_name: summary.game_name,
                  package_name: summary.package_name,
                  price: summary.price
                };

                const exists = orders.some(o => o.id === updatedObj.id);
                if (exists) {
                  await updateOrder(updatedObj);
                } else {
                  await createOrder(updatedObj);
                }
                setShowEditJokiModal(false);
                alert(`✓ Paket joki untuk ${updatedObj.customer_name} (${summary.totalQty} item katalog) berhasil disimpan!`);
              } catch (err) {
                 alert('Gagal menyimpan pesanan.');
              } finally {
                setIsJokiLoading(false);
              }
            }} className="space-y-3.5 text-xs">
              
              {/* Multi-Catalog Cart Selector in Kelola Customer */}
              <div className="p-3 bg-[#202c33]/90 border border-[#00E676]/40 rounded-xl space-y-2">
                <div className="flex justify-between items-center font-extrabold text-[#00E676]">
                  <span className="flex items-center gap-1.5">
                    <ShoppingCart className="w-4 h-4" /> Daftar Katalog Customer ({jokiModalCart.length} Item)
                  </span>
                  <span className="text-emerald-400 font-mono">
                    Total: Rp {jokiModalCart.reduce((s, c) => s + (c.price * c.qty), 0).toLocaleString('id-ID')}
                  </span>
                </div>

                {jokiModalCart.length > 0 ? (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {jokiModalCart.map(item => (
                      <div key={item.id} className="flex justify-between items-center bg-[#111b21] p-2 rounded-lg border border-slate-700 text-xs">
                        <div className="truncate pr-2">
                          <div className="font-bold text-slate-100">{item.game_name} - {item.package_name}</div>
                          <div className="text-[11px] text-[#00E676]">
                            Rp {item.price.toLocaleString('id-ID')} x {item.qty} = Rp {(item.price * item.qty).toLocaleString('id-ID')}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setJokiModalCart(prev => updateCartQtyHelper(prev, item.id, -1))}
                            className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold flex items-center justify-center"
                          >
                            -
                          </button>
                          <span className="font-extrabold px-1 text-slate-100">{item.qty}</span>
                          <button
                            type="button"
                            onClick={() => setJokiModalCart(prev => updateCartQtyHelper(prev, item.id, 1))}
                            className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold flex items-center justify-center"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => setJokiModalCart(prev => removeCartItemHelper(prev, item.id))}
                            className="w-5 h-5 bg-rose-950 hover:bg-rose-900 text-rose-300 rounded font-bold flex items-center justify-center ml-1"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-2.5 bg-[#111b21] rounded-lg border border-dashed border-slate-700 text-center text-slate-400">
                    Belum ada katalog. Pilih katalog di bawah lalu klik <span className="text-[#00E676] font-bold">+ Tambah Katalog</span>
                  </div>
                )}

                <div className="flex gap-2">
                  <select
                    value={selectedJokiCatalogId}
                    onChange={e => setSelectedJokiCatalogId(e.target.value)}
                    className="flex-1 p-2 bg-[#111b21] border border-slate-700 rounded-lg text-slate-100 font-semibold"
                  >
                    <option value="">-- Pilih Katalog Toko --</option>
                    {items.map(i => (
                      <option key={i.id} value={i.id}>
                        {i.game_name} - {i.package_name} (Rp {i.price.toLocaleString('id-ID')})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const selected = items.find(i => i.id === selectedJokiCatalogId) || items[0];
                      if (selected) {
                        setJokiModalCart(prev => addCatalogToCartHelper(prev, selected));
                        setSelectedJokiCatalogId('');
                      }
                    }}
                    className="px-3 py-2 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-bold rounded-lg flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> + Tambah Katalog
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Nama Game (Gabungan)</label>
                  <input
                    type="text"
                    required
                    value={editingJokiOrder.game_name}
                    onChange={e => setEditingJokiOrder({ ...editingJokiOrder, game_name: e.target.value })}
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Status Pengerjaan</label>
                  <select
                    value={editingJokiOrder.status}
                    onChange={e => setEditingJokiOrder({ ...editingJokiOrder, status: e.target.value as OrderStatus })}
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-[#00E676] font-bold"
                  >
                    <option value="BOOKING">⏳ BOOKING</option>
                    <option value="ANTRIAN_LOGIN">🕒 ANTRIAN LOGIN</option>
                    <option value="PROSES_WORKER">⚡ PROSES WORKER</option>
                    <option value="BUTUH_LOGIN_ULANG">⚠️ BUTUH LOGIN ULANG</option>
                    <option value="SELESAI">✓ SELESAI</option>
                    <option value="BATAL">✕ BATAL</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Total Harga Paket (Rp)</label>
                <input
                  type="number"
                  required
                  value={editingJokiOrder.price}
                  onChange={e => setEditingJokiOrder({ ...editingJokiOrder, price: Number(e.target.value) })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 font-bold text-emerald-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Username / Email Akun Game</label>
                  <input
                    type="text"
                    value={editingJokiOrder.game_username || ''}
                    onChange={e => setEditingJokiOrder({ ...editingJokiOrder, game_username: e.target.value })}
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                    placeholder="Username game"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Password Akun Game</label>
                  <input
                    type="text"
                    value={editingJokiOrder.game_password || ''}
                    onChange={e => setEditingJokiOrder({ ...editingJokiOrder, game_password: e.target.value })}
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                    placeholder="Password game"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Nomor Cloud Joki (Cloud #)</label>
                <input
                  type="text"
                  value={editingJokiOrder.cloud_number || ''}
                  onChange={e => setEditingJokiOrder({ ...editingJokiOrder, cloud_number: e.target.value })}
                  placeholder="Contoh: Cloud 01 / Cloud 05"
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Petugas / Worker Joki</label>
                <select
                  value={editingJokiOrder.worker_id || ''}
                  onChange={e => {
                    const w = users.find(usr => usr.id === e.target.value);
                    setEditingJokiOrder({
                      ...editingJokiOrder,
                      worker_id: e.target.value,
                      worker_name: w ? w.name : ''
                    });
                  }}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                >
                  <option value="">-- Belum Ditugaskan --</option>
                  {users.filter(u => u.role === 'WORKER' || u.role === 'ADMIN').map(w => (
                    <option key={w.id} value={w.id}>{w.name} ({w.role})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Catatan Pengerjaan Joki</label>
                <textarea
                  value={editingJokiOrder.note || ''}
                  onChange={e => setEditingJokiOrder({ ...editingJokiOrder, note: e.target.value })}
                  rows={2}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  placeholder="Request hero, jam online, dll"
                />
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-800">
                <button type="button" onClick={() => setShowEditJokiModal(false)} className="flex-1 py-2.5 bg-[#202c33] text-slate-300 rounded-xl font-bold">
                  Batal
                </button>
                <button type="submit" className="flex-1 py-2.5 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-black rounded-xl shadow-lg">
                  Simpan Perubahan Paket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Staff Modal */}
      {showStaffModal && editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-[#111b21] border border-slate-700 rounded-2xl p-6 text-slate-100">
            <h3 className="text-base font-bold mb-4">Tambah / Edit Staf / Worker</h3>
            <form onSubmit={e => {
              e.preventDefault();
              saveUser(editingStaff);
              setShowStaffModal(false);
            }} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Nama Staf</label>
                <input
                  type="text"
                  required
                  value={editingStaff.name}
                  onChange={e => setEditingStaff({ ...editingStaff, name: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={editingStaff.username}
                  onChange={e => setEditingStaff({ ...editingStaff, username: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Password Baru (Opsional)</label>
                <input
                  type="text"
                  placeholder="Kosongkan jika tidak diubah"
                  value={editingStaff.password || ''}
                  onChange={e => setEditingStaff({ ...editingStaff, password: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Role / Jabatan</label>
                <select
                  value={editingStaff.role}
                  onChange={e => setEditingStaff({ ...editingStaff, role: e.target.value as UserRole })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 font-bold"
                >
                  <option value="WORKER">WORKER (Pekerja Joki)</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="OWNER">OWNER</option>
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">No WhatsApp</label>
                <input
                  type="tel"
                  required
                  value={editingStaff.phone}
                  onChange={e => setEditingStaff({ ...editingStaff, phone: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={editingStaff.email}
                  onChange={e => setEditingStaff({ ...editingStaff, email: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowStaffModal(false)} className="flex-1 py-2 bg-[#202c33] text-slate-300 rounded-xl">Batal</button>
                <button type="submit" className="flex-1 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl">Simpan Staf</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Order Modal (Edit) */}
      {showOrderModal && editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg bg-[#111b21] border border-slate-700 rounded-2xl p-6 text-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-bold flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#00E676]" /> Edit Data Orderan <span className="font-mono text-[#00E676]">#{editingOrder.id}</span>
              </h3>
              <button type="button" onClick={() => setShowOrderModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            
            <form onSubmit={async (e) => {
              e.preventDefault();
              if (editingOrder) {
                const summary = calcCartSummaryHelper(orderModalCart, editingOrder.game_name, editingOrder.package_name, editingOrder.price);
                const updatedObj = {
                  ...editingOrder,
                  game_name: summary.game_name,
                  package_name: summary.package_name,
                  price: summary.price
                };
                const exists = orders.some(o => o.id === updatedObj.id);
                if (exists) {
                  await updateOrder(updatedObj);
                } else {
                  await createOrder(updatedObj);
                }
                if (selectedOrderId) {
                  const notifyMsg = `🛒 ORDER JOKI DICATAT DARI CHAT\n\nID Order: #${updatedObj.id}\nCustomer: ${updatedObj.customer_name}\nGame: ${updatedObj.game_name} (${updatedObj.package_name})\nHarga Total: Rp ${(updatedObj.price || 0).toLocaleString('id-ID')}\nStatus: [ ${updatedObj.status} ]\n\nOrderan telah tersinkronisasi otomatis ke Database Toko & Panel Kelola Customer.`;
                  sendMessage(selectedOrderId, notifyMsg, undefined, undefined, true);
                }
                setShowOrderModal(false);
              }
            }} className="space-y-3.5 text-xs">

              {/* Multi-Catalog Cart Selector */}
              <div className="p-3 bg-[#202c33]/90 border border-[#00E676]/40 rounded-xl space-y-2">
                <div className="flex justify-between items-center font-extrabold text-[#00E676]">
                  <span className="flex items-center gap-1.5">
                    <ShoppingCart className="w-4 h-4" /> Daftar Katalog Order ({orderModalCart.length} Item)
                  </span>
                  <span className="text-emerald-400 font-mono">
                    Total: Rp {orderModalCart.reduce((s, c) => s + (c.price * c.qty), 0).toLocaleString('id-ID')}
                  </span>
                </div>

                {orderModalCart.length > 0 ? (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {orderModalCart.map(item => (
                      <div key={item.id} className="flex justify-between items-center bg-[#111b21] p-2 rounded-lg border border-slate-700 text-xs">
                        <div className="truncate pr-2">
                          <div className="font-bold text-slate-100">{item.game_name} - {item.package_name}</div>
                          <div className="text-[11px] text-[#00E676]">
                            Rp {item.price.toLocaleString('id-ID')} x {item.qty} = Rp {(item.price * item.qty).toLocaleString('id-ID')}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setOrderModalCart(prev => updateCartQtyHelper(prev, item.id, -1))}
                            className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold flex items-center justify-center"
                          >
                            -
                          </button>
                          <span className="font-extrabold px-1 text-slate-100">{item.qty}</span>
                          <button
                            type="button"
                            onClick={() => setOrderModalCart(prev => updateCartQtyHelper(prev, item.id, 1))}
                            className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-bold flex items-center justify-center"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => setOrderModalCart(prev => removeCartItemHelper(prev, item.id))}
                            className="w-5 h-5 bg-rose-950 hover:bg-rose-900 text-rose-300 rounded font-bold flex items-center justify-center ml-1"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-2.5 bg-[#111b21] rounded-lg border border-dashed border-slate-700 text-center text-slate-400">
                    Belum ada katalog. Pilih katalog di bawah lalu klik <span className="text-[#00E676] font-bold">+ Tambah Katalog</span>
                  </div>
                )}

                <div className="flex gap-2">
                  <select
                    value={selectedModalCatalogId}
                    onChange={e => setSelectedModalCatalogId(e.target.value)}
                    className="flex-1 p-2 bg-[#111b21] border border-slate-700 rounded-lg text-slate-100 font-semibold"
                  >
                    <option value="">-- Tambah Katalog ke Order ini --</option>
                    {items.map(i => (
                      <option key={i.id} value={i.id}>
                        {i.game_name} - {i.package_name} (Rp {i.price.toLocaleString('id-ID')})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const selected = items.find(i => i.id === selectedModalCatalogId) || items[0];
                      if (selected) {
                        setOrderModalCart(prev => addCatalogToCartHelper(prev, selected));
                        setSelectedModalCatalogId('');
                      }
                    }}
                    className="px-3 py-2 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-bold rounded-lg flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" /> + Tambah Katalog
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Nama Customer</label>
                <input
                  type="text"
                  required
                  value={editingOrder.customer_name}
                  onChange={e => setEditingOrder({ ...editingOrder, customer_name: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">No WhatsApp</label>
                <input
                  type="tel"
                  required
                  value={editingOrder.customer_phone}
                  onChange={e => setEditingOrder({ ...editingOrder, customer_phone: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-400 mb-1">Nama Game (Gabungan)</label>
                  <input
                    type="text"
                    required
                    value={editingOrder.game_name || ''}
                    onChange={e => setEditingOrder({ ...editingOrder, game_name: e.target.value })}
                    placeholder="Mobile Legends"
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Status Order</label>
                  <select
                    value={editingOrder.status}
                    onChange={e => setEditingOrder({ ...editingOrder, status: e.target.value as OrderStatus })}
                    className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-[#00E676] font-bold"
                  >
                    <option value="BOOKING">⏳ BOOKING</option>
                    <option value="ANTRIAN_LOGIN">🕒 ANTRIAN LOGIN</option>
                    <option value="PROSES_WORKER">⚡ PROSES WORKER</option>
                    <option value="BUTUH_LOGIN_ULANG">⚠️ BUTUH LOGIN ULANG</option>
                    <option value="SELESAI">✓ SELESAI</option>
                    <option value="BATAL">✕ BATAL</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Total Harga Order (Rp)</label>
                <input
                  type="number"
                  required
                  value={editingOrder.price}
                  onChange={e => setEditingOrder({ ...editingOrder, price: Number(e.target.value) })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 font-bold text-[#00E676]"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Username Game</label>
                <input
                  type="text"
                  required
                  value={editingOrder.game_username}
                  onChange={e => setEditingOrder({ ...editingOrder, game_username: e.target.value })}
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Nomor Cloud Joki (Cloud #)</label>
                <input
                  type="text"
                  value={editingOrder.cloud_number || ''}
                  onChange={e => setEditingOrder({ ...editingOrder, cloud_number: e.target.value })}
                  placeholder="Contoh: Cloud 01 / Cloud 05"
                  className="w-full p-2.5 bg-[#202c33] border border-slate-700 rounded-xl text-slate-100 font-mono"
                />
              </div>

              {editingOrder.payment_proof && (
                <div className="pt-2 border-t border-slate-800">
                  <label className="block text-slate-400 mb-1">Foto Bukti Transfer Customer:</label>
                  <img src={editingOrder.payment_proof} alt="Bukti Transfer" className="h-28 mx-auto rounded-lg border border-slate-700 shadow" />
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowOrderModal(false)} className="flex-1 py-2 bg-[#202c33] text-slate-300 rounded-xl">Batal</button>
                <button type="submit" className="flex-1 py-2 bg-[#00E676] text-[#111b21] font-bold rounded-xl">Simpan Perubahan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Popup Detail Akun Target Roblox */}
      {selectedOrderForAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-fade-in">
          <div className="relative bg-[#111b21] p-6 rounded-3xl border border-amber-500/40 max-w-md w-full shadow-2xl text-slate-100 flex flex-col gap-4">
            <button 
              onClick={() => setSelectedOrderForAccount(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white transition-colors text-sm font-bold"
            >
              ✕
            </button>

            <div className="flex items-center gap-2 pb-2 border-b border-slate-800">
              <ShieldCheck className="w-5 h-5 text-amber-400" />
              <h3 className="text-base font-black text-slate-100 uppercase tracking-wide">
                🔑 Data Akun Target
              </h3>
            </div>

            {/* Profile Details (Clean & Text-Only) */}
            <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800/80">
              <div className="min-w-0 flex-1 text-left">
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 px-2.5 py-1 rounded-full font-bold uppercase tracking-wide">
                  🟢 Roblox Profile Verified
                </span>
                <h4 className="text-base font-black text-white truncate mt-2.5">
                  {selectedOrderForAccount.robloxDisplayName || 'User Roblox'}
                </h4>
                <p className="text-xs text-slate-400 mt-0.5 font-semibold">
                  @{selectedOrderForAccount.robloxUsername || selectedOrderForAccount.game_username || 'Tidak ada'}
                </p>
              </div>
            </div>

            {/* Credentials Info */}
            <div className="space-y-3.5">
              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Username / ID Target</span>
                <div className="flex items-center justify-between p-3 bg-slate-950/60 rounded-xl border border-slate-800/80">
                  <span className="font-mono text-xs text-white">
                    {selectedOrderForAccount.robloxUsername || selectedOrderForAccount.game_username || 'Tidak ada'}
                  </span>
                  <button 
                    onClick={() => {
                      navigator.clipboard.writeText(selectedOrderForAccount.robloxUsername || selectedOrderForAccount.game_username || '');
                      alert('Username disalin ke clipboard!');
                    }}
                    className="p-1 text-amber-400 hover:text-amber-300 hover:bg-slate-800 rounded transition-all"
                    title="Salin Username"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Password / Kode Backup</span>
                <div className="flex items-center justify-between p-3 bg-slate-950/60 rounded-xl border border-slate-800/80">
                  <span className="font-mono text-xs text-white">
                    {showPasswordMap[selectedOrderForAccount.id] 
                      ? (selectedOrderForAccount.jokiPassword || selectedOrderForAccount.game_password || 'Tidak ada')
                      : '••••••••••••'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button 
                      onClick={() => setShowPasswordMap(prev => ({ ...prev, [selectedOrderForAccount.id]: !prev[selectedOrderForAccount.id] }))}
                      className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition-all"
                      title="Lihat / Sembunyikan Password"
                    >
                      {showPasswordMap[selectedOrderForAccount.id] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                    <button 
                      onClick={() => {
                        navigator.clipboard.writeText(selectedOrderForAccount.jokiPassword || selectedOrderForAccount.game_password || '');
                        alert('Password disalin ke clipboard!');
                      }}
                      className="p-1 text-amber-400 hover:text-amber-300 hover:bg-slate-800 rounded transition-all"
                      title="Salin Password"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Uang Game Sebelum Joki (Awal)</span>
                <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs text-amber-400 font-mono font-bold">
                  {selectedOrderForAccount.initialGameMoney || (selectedOrderForAccount as any).initial_money || 'Tidak diisi / 0'}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Catatan Worker / Note</span>
                <div className="p-3 bg-slate-950/60 rounded-xl border border-slate-800/80 text-xs text-slate-300 leading-relaxed max-h-24 overflow-y-auto">
                  {selectedOrderForAccount.workerNote || selectedOrderForAccount.note || 'Tidak ada catatan tambahan.'}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Rincian Paket</span>
                <div className="p-3 bg-slate-950/40 rounded-xl border border-slate-800/60 text-xs text-slate-300">
                  <span className="font-extrabold text-[#00E676] block mb-0.5">{selectedOrderForAccount.game_name}</span>
                  <span className="text-slate-200">{selectedOrderForAccount.package_name}</span>
                </div>
              </div>
            </div>

            {/* Footer button */}
            <div className="pt-2 border-t border-slate-800 flex justify-end">
              <button 
                onClick={() => setSelectedOrderForAccount(null)}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-500 text-[#111b21] font-black rounded-xl text-xs shadow-md transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Lightbox Bukti Pembayaran untuk Admin */}
      {viewingProofOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="relative bg-[#111b21] p-6 rounded-2xl border border-slate-700 max-w-md w-full shadow-2xl text-slate-100">
            <button 
              onClick={() => setViewingProofOrder(null)}
              className="absolute top-3 right-3 text-slate-400 hover:text-white p-1"
            >
              ✕
            </button>

            <div className="flex items-center gap-2 mb-3">
              <FileText className="w-5 h-5 text-[#00E676]" />
              <h3 className="text-base font-bold text-slate-100">Verifikasi Bukti Pembayaran</h3>
            </div>
            
            <div className="bg-[#202c33] p-3 rounded-xl border border-slate-700 text-xs space-y-1 mb-4">
              <div className="flex justify-between"><span className="text-slate-400">ID Order:</span> <span className="font-mono text-[#00E676]">#{((viewingProofOrder as any).orderId || viewingProofOrder?.id || '')}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Customer:</span> <span className="font-bold">{(viewingProofOrder as any).customerName || viewingProofOrder.customer_name} ({viewingProofOrder.customer_phone || ''})</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Game & Paket:</span> <span>{viewingProofOrder?.game_name || ''} - {(viewingProofOrder as any).packageName || viewingProofOrder?.package_name || ''}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Nominal:</span> <span className="text-emerald-400 font-bold">Rp {(((viewingProofOrder as any).totalPrice || viewingProofOrder?.price) ?? 0)?.toLocaleString?.('id-ID')}</span></div>
              <div className="flex justify-between"><span className="text-slate-400">Metode:</span> <span className="uppercase font-semibold text-slate-200">{(viewingProofOrder as any).paymentMethod || viewingProofOrder.payment_method || 'QRIS'}</span></div>
            </div>

            {((viewingProofOrder as any).proofOfPayment || viewingProofOrder.payment_proof) ? (
              <div className="bg-slate-950 p-2 rounded-xl border border-slate-800 text-center mb-4">
                <img 
                  src={(viewingProofOrder as any).proofOfPayment || viewingProofOrder.payment_proof} 
                  alt="Foto Bukti Pembayaran Customer" 
                  className="w-full max-h-80 object-contain rounded-lg mx-auto"
                />
              </div>
            ) : (
              <div className="p-8 bg-[#202c33] rounded-xl text-center text-slate-400 text-xs mb-4 italic">
                Belum ada foto bukti pembayaran yang diunggah customer.
              </div>
            )}

            {/* Quick Approval Actions */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold text-slate-400">Ubah Status Pengerjaan Order:</div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <button
                  onClick={async () => {
                    const targetRoom = viewingProofOrder?.customer_id ? (viewingProofOrder.customer_id.startsWith('guest_') || viewingProofOrder.customer_id.startsWith('room_') ? viewingProofOrder.customer_id : `room_${viewingProofOrder.customer_id}`) : (viewingProofOrder?.id?.startsWith('room_') ? viewingProofOrder.id : `room_${viewingProofOrder?.id}`);
                    updateOrderStatus((viewingProofOrder?.id || ''), 'BOOKING');
                    try {
                      const { doc, updateDoc } = await import('firebase/firestore');
                      const { db } = await import('../../lib/firebase');
                      if (viewingProofOrder?.source !== 'chats_fallback') {
                        await updateDoc(doc(db, 'orders', viewingProofOrder?.id || ''), { paymentStatus: 'PAID', orderStatus: 'BOOKING', status: 'BOOKING' });
                      }
                      await updateDoc(doc(db, 'chats', targetRoom.startsWith('room_') ? targetRoom : `room_${targetRoom}`), { paymentStatus: 'PAID', orderStatus: 'BOOKING' });
                    } catch(e) { console.error(e); }
                    sendMessage(
                      targetRoom.startsWith('room_') ? targetRoom : `room_${targetRoom}`,
                      `✅ Pembayaran berhasil diverifikasi! Pesanan Anda telah masuk antrean [BOOKING]. Mohon tunggu proses pengerjaan oleh tim Entong Store.`
                    );
                    setViewingProofOrder(null);
                  }}
                  className="py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow"
                >
                  ✓ Terima & Proses
                </button>
                <button
                  onClick={async () => {
                    const targetRoom = viewingProofOrder?.customer_id ? (viewingProofOrder.customer_id.startsWith('guest_') || viewingProofOrder.customer_id.startsWith('room_') ? viewingProofOrder.customer_id : `room_${viewingProofOrder.customer_id}`) : (viewingProofOrder?.id?.startsWith('room_') ? viewingProofOrder.id : `room_${viewingProofOrder?.id}`);
                    updateOrderStatus((viewingProofOrder?.id || ''), 'SELESAI');
                    try {
                      const { doc, updateDoc } = await import('firebase/firestore');
                      const { db } = await import('../../lib/firebase');
                      if (viewingProofOrder?.source !== 'chats_fallback') {
                        await updateDoc(doc(db, 'orders', viewingProofOrder?.id || ''), { paymentStatus: 'PAID' });
                      }
                    } catch(e) { console.error(e); }
                    sendMessage(
                      targetRoom.startsWith('room_') ? targetRoom : `room_${targetRoom}`,
                      `🎉 Orderan #${(viewingProofOrder?.id || '')} (${(viewingProofOrder?.game_name || '')} - ${(viewingProofOrder?.package_name || '')}) telah SELESAI dikerjakan!\n\nTerima kasih telah order di Entong Store!`
                    );
                    setViewingProofOrder(null);
                  }}
                  className="py-2 bg-[#00E676] hover:bg-[#00c853] text-[#111b21] font-bold rounded-xl shadow"
                >
                  ★ Selesai
                </button>
                <button
                  onClick={() => {
                    updateOrderStatus((viewingProofOrder?.id || ''), 'BATAL');
                    const targetRoom = viewingProofOrder?.customer_id ? (viewingProofOrder.customer_id.startsWith('guest_') || viewingProofOrder.customer_id.startsWith('room_') ? viewingProofOrder.customer_id : `room_${viewingProofOrder.customer_id}`) : (viewingProofOrder?.id?.startsWith('room_') ? viewingProofOrder.id : `room_${viewingProofOrder?.id}`);
                    sendMessage(
                      targetRoom.startsWith('room_') ? targetRoom : `room_${targetRoom}`,
                      `❌ Pembayaran sebesar Rp ${(viewingProofOrder?.price ?? 0)?.toLocaleString?.('id-ID')} untuk order #${(viewingProofOrder?.id || '')} belum masuk atau tidak berhasil diverifikasi.\n\nMohon kirimkan ulang foto/bukti bayar yang jelas secara manual lewat chat ini. Terima kasih!`
                    );
                    setViewingProofOrder(null);
                  }}
                  className="py-2 bg-rose-950/60 hover:bg-rose-900 text-rose-300 font-bold rounded-xl border border-rose-800"
                >
                  ✕ Tolak / Batal
                </button>
              </div>
            </div>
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

    </div>
  );
};
