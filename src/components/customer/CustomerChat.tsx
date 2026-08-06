import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useApp, formatChatTime } from '../../context/AppContext';
import { ChatMessage, UserRole } from '../../types';
import { 
  MessageSquare, User, ShoppingBag, Send, Paperclip, 
  RefreshCw, AlertCircle, Clock, Image, Video, X, Star,
  ChevronRight, Gamepad2
} from 'lucide-react';
import { compressImage, compressVideo } from '../../lib/mediaUtils';
import { collection, query, orderBy, onSnapshot, collectionGroup, where } from 'firebase/firestore';
import { db } from '../../lib/firebase';

interface CustomerChatProps {
  activeTab: 'profile' | 'chat' | 'catalog' | 'tracking' | 'testimoni';
  setActiveTab: (tab: 'profile' | 'chat' | 'catalog' | 'tracking' | 'testimoni') => void;
  cartTotalItems: number;
}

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
          nodes.push(<strong key={i} className="font-extrabold text-white">{part}</strong>);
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
                  className="text-cyan-300 underline hover:text-cyan-200 break-all font-medium inline-flex items-center gap-1"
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
            className="block mt-2 p-3 bg-emerald-950/40 hover:bg-emerald-900/40 border border-emerald-500/30 rounded-xl transition-all shadow-md group active:scale-[0.98] text-left"
          >
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-500/20 text-[#00E676] rounded-lg border border-emerald-500/30 shrink-0">
                <Gamepad2 className="w-5 h-5 group-hover:rotate-12 transition-transform" />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-xs font-black text-white flex items-center gap-1">
                  <span>Roblox Private Server</span>
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                </h4>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">{link}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#00E676] group-hover:translate-x-1 transition-transform shrink-0" />
            </div>
          </a>
        );
      })}
    </div>
  );
};

const ReviewPromptCard = ({ currentUser }: { currentUser: any }) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!comment.trim()) {
      alert('Mohon isi ulasan Anda.');
      return;
    }
    setIsSubmitting(true);
    try {
      const { addDoc, collection, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../../lib/firebase');
      
      const activeCustomerId = currentUser ? currentUser.id : (localStorage.getItem('entong_guest_room_id') || `guest_${Date.now()}`);
      const activeCustomerName = currentUser ? (currentUser.name || currentUser.username || currentUser.email || 'Customer') : `Guest_${activeCustomerId.slice(-6)}`;

      await addDoc(collection(db, 'reviews'), {
        customerName: activeCustomerName,
        rating,
        comment: comment.trim(),
        gameName: 'Layanan Joki / Gamepass',
        createdAt: serverTimestamp(),
        isApproved: true
      });
      setIsSubmitted(true);
    } catch (err: any) {
      alert('Gagal mengirim ulasan: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className="flex justify-center my-2 px-2 w-full">
        <div className="bg-emerald-900/30 border border-emerald-500/50 rounded-xl px-4 py-2 max-w-sm text-center shadow-sm">
          <div className="text-emerald-400 text-xs font-bold flex items-center justify-center gap-1.5">
            <span className="w-4 h-4 rounded-full bg-emerald-500 text-[#111b21] flex items-center justify-center text-[10px]">✓</span>
            Terima kasih! Ulasan Anda telah terpublikasi.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-center my-3 px-2 w-full">
      <div className="bg-[#111b21] border border-amber-500/30 rounded-xl p-4 w-full max-w-sm shadow-lg text-center relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 to-orange-500" />
        <h4 className="text-amber-400 font-bold text-xs uppercase tracking-wider mb-2 flex items-center justify-center gap-1.5">
          <Star className="w-3.5 h-3.5 fill-amber-400" /> 
          Tinggalkan Ulasan
          <Star className="w-3.5 h-3.5 fill-amber-400" />
        </h4>
        <p className="text-slate-300 text-[11px] mb-3">Bagaimana pengalaman Anda dengan pelayanan kami?</p>
        
        <div className="flex justify-center gap-1.5 mb-3">
          {[1, 2, 3, 4, 5].map(star => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              className="p-1 hover:scale-110 transition-transform"
            >
              <Star className={`w-6 h-6 ${star <= rating ? 'fill-amber-400 text-amber-400' : 'fill-transparent text-slate-600'}`} />
            </button>
          ))}
        </div>

        <textarea
          value={comment}
          onChange={e => setComment(e.target.value)}
          placeholder="Tulis ulasan Anda di sini..."
          className="w-full bg-[#0b141a] border border-slate-700 rounded-lg p-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500/50 resize-none min-h-[60px] mb-3"
        />

        <button
          onClick={handleSubmit}
          disabled={isSubmitting}
          className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-[#111b21] font-black rounded-lg text-xs shadow-md transition-colors flex items-center justify-center gap-1.5"
        >
          {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          {isSubmitting ? 'Mengirim...' : 'Kirim Ulasan'}
        </button>
      </div>
    </div>
  );
};

export const CustomerChat: React.FC<CustomerChatProps> = ({ activeTab, setActiveTab, cartTotalItems }) => {
  const { 
    currentUser, sendMessage, markChatAsRead,
    isUserMuted, getMuteRemainingSeconds, muteUser,
    adminStatus, storeAvatarUrl
  } = useApp();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingChat, setIsLoadingChat] = useState<boolean>(false);
  const [msgInput, setMsgInput] = useState('');
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);
  const [expandedMediaUrl, setExpandedMediaUrl] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Ambil/Buat ID Room Customer Persisten (Pillar 1)
  const getCustomerRoomId = () => {
    if (currentUser?.id) {
      return `room_${currentUser.id}`;
    }
    const legacyUser = currentUser as any;
    if (legacyUser?.uid) {
      return `room_${legacyUser.uid}`;
    }
    let guestId = localStorage.getItem('entong_guest_room_id');
    if (!guestId) {
      guestId = `guest_${Date.now()}`;
      localStorage.setItem('entong_guest_room_id', guestId);
    }
    return guestId;
  };

  const activeRoomId = getCustomerRoomId();

  // Realtime Listener Sub-Koleksi Messages (Pillar 1)
  useEffect(() => {
    if (!activeRoomId) return;

    setIsLoadingChat(true);
    const messagesQuery = query(
      collection(db, 'chats', activeRoomId, 'messages'),
      orderBy('createdAt', 'asc')
    );

    let unsubGroup: any = null;

    const unsubscribe = onSnapshot(messagesQuery, { includeMetadataChanges: true }, (snapshot) => {
      if (!snapshot.empty) {
        const loadedMessages: ChatMessage[] = [];
        snapshot.forEach((docSnap) => {
          const data: any = docSnap.data({ serverTimestamps: 'estimate' }) || {};
          const rawCreatedAt = data.createdAt || data.created;
          let resolvedCreatedAt: string;
          
          if (!rawCreatedAt) {
            resolvedCreatedAt = new Date().toISOString();
          } else if (rawCreatedAt.toDate) {
            resolvedCreatedAt = rawCreatedAt.toDate().toISOString();
          } else if (rawCreatedAt.seconds) {
            resolvedCreatedAt = new Date(rawCreatedAt.seconds * 1000).toISOString();
          } else {
            resolvedCreatedAt = String(rawCreatedAt);
          }

          loadedMessages.push({ 
            id: docSnap.id, 
            ...data,
            // Toleransi Pending Server Timestamp
            createdAt: data.createdAt ? data.createdAt : { seconds: Date.now() / 1000 },
            created: resolvedCreatedAt
          } as ChatMessage);
        });
        setMessages(loadedMessages);
        setIsLoadingChat(false);
      } else {
        // Fallback to Collection Group Search
        const targetCustId = currentUser?.id || currentUser?.phone || activeRoomId;
        const groupRef = query(
          collectionGroup(db, 'messages'),
          where('customerId', '==', targetCustId)
        );

        unsubGroup = onSnapshot(groupRef, (groupSnapshot) => {
          const loadedGroup: ChatMessage[] = [];
          groupSnapshot.forEach((docSnap) => {
            const data: any = docSnap.data({ serverTimestamps: 'estimate' }) || {};
            const rawCreatedAt = data.createdAt || data.created;
            let resolvedCreatedAt: string;
            
            if (!rawCreatedAt) {
              resolvedCreatedAt = new Date().toISOString();
            } else if (rawCreatedAt.toDate) {
              resolvedCreatedAt = rawCreatedAt.toDate().toISOString();
            } else if (rawCreatedAt.seconds) {
              resolvedCreatedAt = new Date(rawCreatedAt.seconds * 1000).toISOString();
            } else {
              resolvedCreatedAt = String(rawCreatedAt);
            }

            loadedGroup.push({
              id: docSnap.id,
              ...data,
              createdAt: data.createdAt ? data.createdAt : { seconds: Date.now() / 1000 },
              created: resolvedCreatedAt
            } as ChatMessage);
          });

          loadedGroup.sort((a, b) => {
            const getSafeTime = (ts: any) => {
              if (!ts) return Date.now();
              if (typeof ts === 'object' && ts.seconds) return ts.seconds * 1000;
              const d = new Date(ts);
              return isNaN(d.getTime()) ? Date.now() : d.getTime();
            };
            return getSafeTime(a.createdAt) - getSafeTime(b.createdAt);
          });
          
          setMessages(loadedGroup);
          setIsLoadingChat(false);
        }, (err: any) => {
          console.error("CollectionGroup Fallback Error:", err);
          setIsLoadingChat(false);
        });
      }
    }, (error) => {
      console.error('Error fetching chat history:', error);
      setIsLoadingChat(false);
    });

    return () => {
      unsubscribe();
      if (unsubGroup) unsubGroup();
    };
  }, [activeRoomId]);

  const customerKey = currentUser?.id || currentUser?.phone || activeRoomId || 'customer-session';
  const isMutedCurrently = isUserMuted(customerKey);

  // Anti-spam state
  const [recentSentTimestamps, setRecentSentTimestamps] = useState<number[]>([]);
  const [showSpamWarning, setShowSpamWarning] = useState<boolean>(false);
  const [muteCountdown, setMuteCountdown] = useState<number>(0);

  const currentOrderChats = useMemo(() => {
    return messages;
  }, [messages]);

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
    scrollToBottom();
  }, [currentOrderChats]);

  useEffect(() => {
    if (activeRoomId) {
      markChatAsRead(activeRoomId, 'CUSTOMER');
    }
  }, [activeRoomId, currentOrderChats.length]);

  // Live countdown timer when muted
  useEffect(() => {
    if (!isMutedCurrently) return;
    const interval = setInterval(() => {
      const remaining = getMuteRemainingSeconds(customerKey);
      setMuteCountdown(remaining);
    }, 1000);
    return () => clearInterval(interval);
  }, [isMutedCurrently, customerKey, getMuteRemainingSeconds]);

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoomId || !msgInput.trim()) return;

    if (isMutedCurrently) {
      alert(`Akun Anda sedang di-mute selama 15 menit karena melakukan spam. Tersisa: ${formatCountdown(muteCountdown)}.`);
      return;
    }

    const now = Date.now();
    const windowMs = 120000;
    const filtered = [...recentSentTimestamps, now].filter(t => now - t <= windowMs);
    setRecentSentTimestamps(filtered);

    // Anti-Spam threshold checks
    if (filtered.length >= 12) {
      muteUser(customerKey, 15);
      setShowSpamWarning(false);
      setRecentSentTimestamps([]);
      setMsgInput('');
      alert(`⚠️ SPAM TERDETEKSI! Anda mengirim ${filtered.length} pesan dalam kurun waktu kurang dari 2 menit.\n\nAkun Anda OTOMATIS DI-MUTE selama 15 menit.`);
      return;
    } else if (filtered.length >= 7) {
      setShowSpamWarning(true);
    }

    try {
      await sendMessage(activeRoomId, msgInput.trim());
      setMsgInput('');
    } catch (err: any) {
      alert("Gagal mengirim pesan: " + (err.message || 'Silakan coba lagi.'));
    }
  };

  const processMediaFile = async (file: File) => {
    if (!file || !activeRoomId) return;

    setIsUploadingMedia(true);
    try {
      if (file.type.startsWith('image/')) {
        const compressedUrl = await compressImage(file, 800, 0.7);
        await sendMessage(activeRoomId, '', compressedUrl, 'IMAGE');
      } else if (file.type.startsWith('video/')) {
        const compressedUrl = await compressVideo(file);
        await sendMessage(activeRoomId, '', compressedUrl, 'VIDEO');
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

  const handlePasteImage = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const file = e.clipboardData.items[0]?.getAsFile();
    if (file && (file.type.startsWith('image/') || file.type.startsWith('video/'))) {
      await processMediaFile(file);
    }
  };

  return (
    <div className="h-[100dvh] max-h-[100dvh] flex flex-col justify-between overflow-hidden bg-slate-950">
      
      {/* Top Header */}
      <div className="flex-none sticky top-0 z-20 bg-[#111b21] border-b border-slate-800 px-4 py-3 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-3">
          <div className="relative">
            <img 
              src={storeAvatarUrl || "https://images.unsplash.com/photo-1614680376593-902f74fa0d41?auto=format&fit=crop&w=150&q=80"} 
              alt="Store Avatar" 
              className="w-10 h-10 rounded-full object-cover border border-slate-700" 
              referrerPolicy="no-referrer"
            />
            <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-[#111b21] ${adminStatus === 'ONLINE' ? 'bg-[#00E676]' : 'bg-slate-500'}`} />
          </div>
          <div>
            <h1 className="text-sm font-black text-slate-100 tracking-wide">Entong Store Admin</h1>
            <p className="text-[10px] text-slate-400 font-semibold flex items-center gap-1">
              {adminStatus === 'ONLINE' ? (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-[#00E676] animate-pulse" />
                  <span>Admin Aktif (Online)</span>
                </>
              ) : (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                  <span>Admin Offline (Slow Respon)</span>
                </>
              )}
            </p>
          </div>
        </div>
        <button 
          onClick={() => setActiveTab('profile')}
          className="px-3 py-1 bg-slate-800 hover:bg-slate-750 text-slate-300 hover:text-white rounded-lg text-[11px] font-bold transition-all border border-slate-700/60"
        >
          Kembali ke Profil
        </button>
      </div>

      {/* Area Messages Chat */}
      <div 
        className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#0b141a] scroll-smooth"
        style={{ backgroundImage: 'radial-gradient(circle, #202c33 1px, transparent 1px)', backgroundSize: '24px 24px' }}
      >
        <div className="text-center my-1">
          <span className="px-3 py-1 bg-[#182229] text-slate-400 text-[10px] rounded-lg border border-slate-700/60 shadow-sm inline-block">
            Pesan terenkripsi khusus Admin
          </span>
        </div>

        {currentOrderChats.map(chat => {
          if (!chat) return null;
          const messageText = chat.message || (chat as any).text || '';
          const isSystemMsg = !!(messageText && (messageText.includes('STATUS UPDATE') || messageText.includes('UPDATE STATUS') || messageText.includes('STATUS ORDER') || messageText.includes('[STATUS') || messageText.includes('[PESANAN BARU]')));
          const timeStr = formatChatTime(chat.created || new Date());

          if (isSystemMsg) {
            const cleanMsg = messageText.replace(/^📋\s*STATUS\s*(UPDATE|ORDER)\s*#[^\n]*\n?/gi, '').trim() || messageText;
            return (
              <div key={chat.id || Math.random().toString()} className="flex justify-center my-1.5 px-2 w-full">
                <div className="bg-[#111b21] border border-emerald-500/30 rounded-xl px-3 py-1.5 max-w-xs sm:max-w-sm text-center shadow-sm">
                  <div className="flex items-center justify-center gap-1.5 text-[#00E676] font-bold text-[10px] uppercase tracking-wider mb-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00E676] animate-pulse" />
                    <span>INFO UTAMA</span>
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

          if (chat.type === 'review_prompt') {
            return <ReviewPromptCard key={chat.id || Math.random().toString()} currentUser={currentUser} />;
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
                {messageText && <div className="whitespace-pre-wrap break-words leading-relaxed">{renderMessageText(messageText)}</div>}
                
                {chat.is_quick_reply && (
                  <div className="text-[9px] font-bold text-emerald-400 mt-1 uppercase tracking-wider flex items-center gap-1 border-t border-emerald-500/30 pt-1">
                    <span>⚡ Sistem • Pesan Otomatis</span>
                  </div>
                )}
                
                {chat.media_url && (
                  <div className="my-1.5 max-w-xs">
                    {chat.media_type === 'IMAGE' ? (
                      <img
                        src={chat.media_url}
                        alt="Foto Chat"
                        onClick={() => setExpandedMediaUrl(chat.media_url!)}
                        className="w-full max-h-56 object-cover rounded-xl border border-slate-700/80 cursor-pointer hover:opacity-90 transition-opacity shadow"
                        referrerPolicy="no-referrer"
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

      {/* Bottom Input Container (Completely integrated with bottom navigation) */}
      <div className="flex-none sticky bottom-0 z-20 bg-[#111b21] border-t border-slate-800 px-3 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] flex flex-col gap-2">
        {showSpamWarning && !isMutedCurrently && (
          <div className="bg-amber-950/90 border border-amber-500/30 px-3 py-2 rounded-xl flex items-center justify-between text-xs text-amber-200 mb-1 shadow-lg">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 animate-bounce" />
              <p className="text-[11px] leading-tight">
                <strong className="text-amber-300">Peringatan Spam:</strong> Mohon tidak spam! Jika lanjut mengirim pesan terlalu cepat, akun Anda akan di-mute selama 15 menit.
              </p>
            </div>
            <button type="button" onClick={() => setShowSpamWarning(false)} className="text-amber-400 font-bold px-2 py-0.5 hover:bg-amber-900/50 rounded transition-colors shrink-0">✕</button>
          </div>
        )}

        {isMutedCurrently ? (
          <div className="bg-rose-950/95 border border-rose-600/40 p-3 rounded-xl flex flex-col items-center justify-center text-center space-y-1.5 mb-1 shadow-2xl">
            <div className="text-rose-300 font-black flex items-center gap-1.5 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-400 animate-pulse" />
              AKUN ANDA SEDANG DI-MUTE KARENA SPAM!
            </div>
            <p className="text-slate-300 text-[10px] max-w-md leading-tight">
              Anda telah mengirim terlalu banyak pesan dalam waktu singkat. Anda tidak dapat mengirim pesan selama masa cooldown.
            </p>
            <div className="mt-1 px-4 py-1 bg-rose-500/20 border border-rose-400/50 rounded-full text-rose-200 font-mono font-extrabold text-[11px] animate-pulse">
              Mute tersisa: {formatCountdown(muteCountdown)}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSendChat} className="bg-[#111b21] flex items-center gap-2">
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
              className="h-10 w-10 flex items-center justify-center bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-[#00E676] rounded-xl border border-slate-700/60 transition-all shrink-0 active:scale-95"
              title="Kirim Foto / Video (Dikompres)"
            >
              {isUploadingMedia ? <RefreshCw className="w-4 h-4 animate-spin text-[#00E676]" /> : <Paperclip className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={msgInput}
              onChange={e => setMsgInput(e.target.value)}
              onPaste={handlePasteImage}
              placeholder="Ketik pesan atau paste foto..."
              className="flex-1 h-10 px-3 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#00E676] focus:ring-1 focus:ring-[#00E676]/30"
            />
            <button
              type="submit"
              className="h-10 w-10 flex items-center justify-center bg-[#00E676] hover:bg-[#00c853] text-[#111b21] rounded-xl shadow-lg transition-all active:scale-95 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* BOTTOM NAVIGATION BAR integrated with NO margins or gaps */}
        <nav className="bg-[#111b21] border-t border-slate-800/60 px-2 pt-1.5 md:hidden grid grid-cols-4 items-center justify-around w-full">
          <button
            onClick={() => setActiveTab('chat')}
            className={`flex flex-col items-center gap-1 transition-all ${activeTab === 'chat' ? 'text-[#00E676] font-bold scale-105' : 'text-slate-400 hover:text-slate-200'}`}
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
      </div>

      {/* Expanded Media Modal */}
      {expandedMediaUrl && (
        <div className="fixed inset-0 bg-black/95 z-50 flex flex-col items-center justify-center p-4">
          <button 
            onClick={() => setExpandedMediaUrl(null)}
            className="absolute top-4 right-4 p-2 bg-slate-900/80 border border-slate-800 hover:bg-slate-850 rounded-full text-slate-300 hover:text-white transition-all shadow-md"
          >
            <X className="w-6 h-6" />
          </button>
          <img 
            src={expandedMediaUrl} 
            alt="Preview Media" 
            className="max-w-full max-h-[85vh] object-contain rounded-lg border border-slate-800" 
            referrerPolicy="no-referrer"
          />
        </div>
      )}
    </div>
  );
};
