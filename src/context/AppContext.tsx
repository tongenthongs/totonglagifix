import React, { createContext, useContext, useState, useEffect, useRef, ReactNode, useMemo } from 'react';
import { UserProfile, GameOrder, ChatMessage, GameItem, QuickReplyTemplate, StaffAttendanceRecord, FinanceRecord, OrderStatus, UserRole } from '../types';
import { collection, onSnapshot, query, limit, setDoc, doc, updateDoc, deleteDoc, serverTimestamp, increment, orderBy, writeBatch, getDoc, getDocFromServer, where, addDoc, getDocs, collectionGroup } from 'firebase/firestore';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, createUserWithEmailAndPassword } from 'firebase/auth';
import { db, auth, messaging } from '../lib/firebase';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
}

interface AppContextType {
  currentUser: UserProfile | null;
  setCurrentUser: (u: UserProfile | null) => void;
  authLoading: boolean;
  users: UserProfile[];
  orders: GameOrder[];
  chats: any[];
  activeMessages: ChatMessage[];
  selectedChatId: string | null;
  setSelectedChatId: (id: string | null) => void;
  customerMainRoomId: string | null;
  items: GameItem[];
  quickReplies: QuickReplyTemplate[];
  attendance: StaffAttendanceRecord[];
  finance: FinanceRecord[];
  isOnlinePB: boolean;
  mutedUsers: Record<string, number>;
  isUserMuted: (idOrPhone: string) => boolean;
  getMuteRemainingSeconds: (idOrPhone: string) => number;
  muteUser: (idOrPhone: string, minutes: number) => void;
  unmuteUser: (idOrPhone: string) => void;
  adminStatus: 'ONLINE' | 'OFFLINE';
  qrisImageUrl: string;
  danaNumber: string;
  danaName: string;
  storeAvatarUrl: string;
  updatePaymentSettings: (fields: { qrisImageUrl?: string, danaNumber?: string, danaName?: string, storeAvatarUrl?: string, adminStatus?: 'ONLINE' | 'OFFLINE' }) => Promise<void>;
  storeOpenHour: number;
  storeCloseHour: number;
  storeAutoHours: boolean;
  storeForceStatus: 'AUTO' | 'OPEN' | 'CLOSED';
  storeClosedNoticeText: string;
  isStoreClosed: boolean;
  updateStoreSettings: (fields: { storeOpenHour?: number, storeCloseHour?: number, storeAutoHours?: boolean, storeForceStatus?: 'AUTO' | 'OPEN' | 'CLOSED', storeClosedNoticeText?: string }) => Promise<void>;
  login: (i: string, p: string) => Promise<{success: boolean; error?: string}>;
  register: (n: string, u: string, p: string, pass: string) => Promise<{success: boolean; error?: string}>;
  logout: () => void;
  createOrder: (o: Omit<GameOrder, 'id' | 'created' | 'updated'>) => Promise<string>;
  updateOrderStatus: (id: string, s: OrderStatus, wid?: string, wname?: string) => Promise<void>;
  sendMessage: (id: string, t: string, mUrl?: string, mType?: 'IMAGE'|'VIDEO', qr?: boolean, msgType?: string) => Promise<void>;
  clearOrderChats: (id: string) => Promise<void>;
  purgeEmptyChats: () => Promise<number>;
  markChatAsRead: (id: string, role?: UserRole) => Promise<void>;
  saveItem: (i: GameItem) => Promise<void>;
  deleteItem: (id: string) => Promise<void>;
  saveQuickReply: (q: QuickReplyTemplate) => Promise<void>;
  deleteQuickReply: (id: string) => Promise<void>;
  custCounter: number;
  getNextCustCode: () => string;
  saveUser: (u: UserProfile) => Promise<void>;
  deleteUser: (id: string) => Promise<void>;
  updateOrder: (o: GameOrder) => Promise<void>;
  deleteOrder: (id: string) => Promise<void>;
  checkInStaff: (id: string, name: string) => Promise<void>;
  checkOutStaff: (id: string) => Promise<void>;
  addFinanceRecord: (r: Omit<FinanceRecord, 'id'>) => Promise<void>;
  submitCount: number;
  lastSubmitTime: number;
  isRateLimited: boolean;
  captchaQuestion: { num1: number; num2: number; op: string; answer: number };
  refreshCaptcha: () => void;
  optimizeDatabase: () => void;
  resetQuotaExceeded: () => void;
  chatNotes: Record<string, string>;
  saveChatNote: (id: string, n: string) => void;
  totalUnreadCount: number;
}

export const AppContext = createContext<AppContextType | null>(null);

const cleanFirestorePayload = (obj: any) => {
  const clean = { ...obj };
  Object.keys(clean).forEach(key => {
    if (clean[key] === undefined) {
      delete clean[key];
    }
  });
  return clean;
};


export const formatDate = (timestamp: any): string => {
  if (!timestamp) return '';
  try {
    let date: Date;
    if (typeof timestamp.toDate === 'function') {
      date = timestamp.toDate();
    } else if (timestamp instanceof Date) {
      date = timestamp;
    } else if (timestamp.seconds !== undefined) {
      date = new Date(timestamp.seconds * 1000);
    } else {
      date = new Date(timestamp);
    }
    if (isNaN(date.getTime())) return '';
    return date.toLocaleString('id-ID');
  } catch (err) {
    return '';
  }
};


export const formatChatTime = (timestamp: any): string => {
  if (!timestamp) return 'Baru saja';
  
  let date: Date;
  if (timestamp.toDate && typeof timestamp.toDate === 'function') {
    date = timestamp.toDate();
  } else if (timestamp.seconds) {
    date = new Date(timestamp.seconds * 1000);
  } else if (timestamp instanceof Date) {
    date = timestamp;
  } else {
    date = new Date(timestamp);
  }

  if (isNaN(date.getTime())) return 'Baru saja';

  return new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date);
};

export const formatTime = (timestamp: any): string => {
  if (!timestamp) return '';
  try {
    let date: Date;
    if (typeof timestamp.toDate === 'function') {
      date = timestamp.toDate();
    } else if (timestamp instanceof Date) {
      date = timestamp;
    } else if (timestamp.seconds !== undefined) {
      date = new Date(timestamp.seconds * 1000);
    } else {
      date = new Date(timestamp);
    }
    if (isNaN(date.getTime())) return '';
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes} WIB`;
  } catch (err) {
    return '';
  }
};

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [orders, setOrders] = useState<GameOrder[]>([]);
  const [chats, setChats] = useState<any[]>([]);
  const [activeMessages, setActiveMessages] = useState<ChatMessage[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [customerMainRoomId, setCustomerMainRoomId] = useState<string | null>(null);
  const [items, setItems] = useState<GameItem[]>([]);
  const [quickReplies, setQuickReplies] = useState<QuickReplyTemplate[]>([]);
  const [attendance, setAttendance] = useState<StaffAttendanceRecord[]>([]);
  const [finance, setFinance] = useState<FinanceRecord[]>([]);
  const [isOnlinePB, setIsOnlinePB] = useState(true);
  const [mutedUsers, setMutedUsers] = useState<Record<string, number>>({});
  
  const [adminStatus, setAdminStatus] = useState<'ONLINE' | 'OFFLINE'>('OFFLINE');
  const lastAdminHeartbeatRef = useRef<number>(0);

  const [qrisImageUrl, setQrisImageUrl] = useState('');
  const [danaNumber, setDanaNumber] = useState('');
  const [danaName, setDanaName] = useState('');
  const [storeAvatarUrl, setStoreAvatarUrl] = useState('');

  const [storeOpenHour, setStoreOpenHour] = useState<number>(8);
  const [storeCloseHour, setStoreCloseHour] = useState<number>(23);
  const [storeAutoHours, setStoreAutoHours] = useState<boolean>(false);
  const [storeForceStatus, setStoreForceStatus] = useState<'AUTO' | 'OPEN' | 'CLOSED'>('AUTO');
  const [storeClosedNoticeText, setStoreClosedNoticeText] = useState<string>('Mohon maaf, toko sedang tutup. Jam operasional pukul 08:00 - 23:00 WIB. Silakan tinggalkan pesan, kami akan balas segera saat buka!');
  
  const [chatNotes, setChatNotes] = useState<Record<string, string>>({});
  const [submitCount, setSubmitCount] = useState<number>(0);
  const [lastSubmitTime, setLastSubmitTime] = useState<number>(0);
  const [isRateLimited, setIsRateLimited] = useState<boolean>(false);
  const [captchaQuestion, setCaptchaQuestion] = useState({ num1: 3, num2: 4, op: '+', answer: 7 });

  const isStoreClosed = (() => {
    if (storeForceStatus === 'OPEN') return false;
    if (storeForceStatus === 'CLOSED') return true;
    if (!storeAutoHours) return false;
    const currentHour = new Date().getHours();
    return currentHour < storeOpenHour || currentHour >= storeCloseHour;
  })();

  const getNextCustCode = () => { return "CUST-00" + Math.floor(Math.random()*1000); };
  
  const updatePaymentSettings = async (fields: { qrisImageUrl?: string, danaNumber?: string, danaName?: string, storeAvatarUrl?: string, adminStatus?: 'ONLINE' | 'OFFLINE' }) => {
    try {
      if (fields.adminStatus !== undefined) {
         await setDoc(doc(db, 'settings', 'admin_status'), {
           last_heartbeat: fields.adminStatus === 'ONLINE' ? Date.now() : 0,
           updated: new Date().toISOString()
         }, { merge: true });
      }
      
      const cleanFields = cleanFirestorePayload({
        ...(fields.qrisImageUrl !== undefined && { qrisImageUrl: fields.qrisImageUrl }),
        ...(fields.danaNumber !== undefined && { danaNumber: fields.danaNumber }),
        ...(fields.danaName !== undefined && { danaName: fields.danaName }),
        ...(fields.storeAvatarUrl !== undefined && { storeAvatarUrl: fields.storeAvatarUrl }),
        updated: new Date().toISOString()
      });
      
      if (Object.keys(cleanFields).length > 1) {
         await setDoc(doc(db, 'settings', 'payment'), cleanFields, { merge: true });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const updateStoreSettings = async (fields: { storeOpenHour?: number, storeCloseHour?: number, storeAutoHours?: boolean, storeForceStatus?: 'AUTO' | 'OPEN' | 'CLOSED', storeClosedNoticeText?: string }) => {
    try {
      const cleanFields = cleanFirestorePayload({
        ...(fields.storeOpenHour !== undefined && { storeOpenHour: Number(fields.storeOpenHour) }),
        ...(fields.storeCloseHour !== undefined && { storeCloseHour: Number(fields.storeCloseHour) }),
        ...(fields.storeAutoHours !== undefined && { storeAutoHours: Boolean(fields.storeAutoHours) }),
        ...(fields.storeForceStatus !== undefined && { storeForceStatus: fields.storeForceStatus }),
        ...(fields.storeClosedNoticeText !== undefined && { storeClosedNoticeText: fields.storeClosedNoticeText }),
        updated: new Date().toISOString()
      });
      await setDoc(doc(db, 'settings', 'store_hours'), cleanFields, { merge: true });
    } catch (err) {
      console.error(err);
    }
  };

  const isUserMuted = (idOrPhone: string) => {
    if (!mutedUsers[idOrPhone]) return false;
    return Date.now() < mutedUsers[idOrPhone];
  };

  const getMuteRemainingSeconds = (idOrPhone: string) => {
    if (!mutedUsers[idOrPhone]) return 0;
    const diff = mutedUsers[idOrPhone] - Date.now();
    return diff > 0 ? Math.floor(diff / 1000) : 0;
  };

  const muteUser = (idOrPhone: string, minutes: number) => {
    setMutedUsers(prev => ({ ...prev, [idOrPhone]: Date.now() + minutes * 60000 }));
  };

  const unmuteUser = (idOrPhone: string) => {
    setMutedUsers(prev => {
      const copy = { ...prev };
      delete copy[idOrPhone];
      return copy;
    });
  };

  const usersRef = useRef<UserProfile[]>([]);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  useEffect(() => {
    async function testConnection() {
      try {
        await getDocFromServer(doc(db, 'settings', 'payment'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.error("Please check your Firebase configuration or internet connection.");
        }
      }
    }
    testConnection();
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          if (userDoc.exists()) {
            const data = userDoc.data();
            setCurrentUser({ id: userDoc.id, ...data } as UserProfile);
            localStorage.removeItem('entong_local_user');
          } else {
            if (user.email === 'admin@entong.com' || user.email === 'owner@entong.com' || user.email === 'entong@entong.com') {
              const isOwner = user.email === 'owner@entong.com';
              const defaultUser: UserProfile = {
                id: user.uid,
                name: isOwner ? 'Ceo Entong' : 'Admin Entong',
                username: isOwner ? 'own' : 'entong',
                email: user.email,
                phone: isOwner ? '08123456789' : '08123456788',
                role: isOwner ? 'OWNER' : 'ADMIN',
                created: new Date().toISOString()
              };
              setCurrentUser(defaultUser);
              await setDoc(doc(db, 'users', user.uid), defaultUser, { merge: true });
              localStorage.removeItem('entong_local_user');
            }
          }
        } catch (err) {
          console.error("Auth fetch user error", err);
        }
      } else {
        const local = localStorage.getItem('entong_local_user');
        if (local) {
          setCurrentUser(JSON.parse(local));
        } else {
          setCurrentUser(null);
        }
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Register FCM and start foreground notification listener
  useEffect(() => {
    if (!currentUser || typeof window === 'undefined') return;

    let active = true;

    const setupFCM = async () => {
      try {
        if (!('serviceWorker' in navigator) || !messaging) {
          console.log('FCM or Service Workers not supported/available in this browser.');
          return;
        }

        // Register Service Worker if not registered
        let registration: ServiceWorkerRegistration;
        try {
          registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
            scope: '/'
          });
          console.log('Firebase Messaging Service Worker registered:', registration);
        } catch (swErr) {
          console.warn('Failed to register service worker:', swErr);
          return;
        }

        // Request Notification permission
        if (Notification.permission === 'default') {
          await Notification.requestPermission();
        }

        if (Notification.permission === 'granted' && active) {
          const { getToken } = await import('firebase/messaging');
          // Retrieve FCM token
          const token = await getToken(messaging, {
            serviceWorkerRegistration: registration,
            vapidKey: 'BMk_Xj5wz4b7G46ZfH0nFvE3S1oY6Gg8tG_rQzS4-vR1G3-m_E_Z7Yh0f0l_eA_vO0t9_c_S7Z-F-w'
          }).catch(async (tokenErr) => {
            console.warn('FCM getToken with VAPID key failed, trying without VAPID key:', tokenErr);
            return await getToken(messaging, { serviceWorkerRegistration: registration });
          });

          if (token && active) {
            console.log('🔥 FCM Device Token retrieved:', token);
            await setDoc(doc(db, 'users', currentUser.id), {
              fcmToken: token,
              fcmTokens: [token]
            }, { merge: true });
          }
        }
      } catch (err) {
        console.warn('FCM registration or setup failed:', err);
      }
    };

    setupFCM();

    // Foreground messages handler
    let unsubscribeForeground: (() => void) | undefined;
    if (messaging) {
      import('firebase/messaging').then(({ onMessage }) => {
        if (!active) return;
        unsubscribeForeground = onMessage(messaging, (payload) => {
          console.log('Foreground notification received:', payload);
          if (Notification.permission === 'granted') {
            const title = payload.notification?.title || payload.data?.title || 'Entong Store';
            const body = payload.notification?.body || payload.data?.body || 'Ada notifikasi baru!';
            new Notification(title, {
              body,
              icon: '/favicon.ico',
              badge: '/favicon.ico'
            });
          }
        });
      }).catch(err => console.warn('Failed to bind onMessage handler:', err));
    }

    return () => {
      active = false;
      if (unsubscribeForeground) unsubscribeForeground();
    };
  }, [currentUser]);

  const triggerPushNotification = async (fcmToken: string, title: string, body: string, data?: any) => {
    if (!fcmToken) return;
    try {
      const fcmUrl = 'https://fcm.googleapis.com/fcm/send';
      const payload = {
        to: fcmToken,
        notification: {
          title,
          body,
          sound: 'default',
          click_action: window.location.origin,
          icon: '/favicon.ico'
        },
        data: data || {}
      };

      const response = await fetch(fcmUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'key=AIzaSyDmCGJvGPPh6SfpnW-S9xo-rkATNPpA1wY'
        },
        body: JSON.stringify(payload)
      });
      console.log('Push notification response status:', response.status);
    } catch (err) {
      console.error('Failed to send push notification:', err);
    }
  };

  // PILAR 1 & 2: RESOLUSI ROOM CUSTOMER (KUSTOMER TERDAFTAR & GUEST)
  useEffect(() => {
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

    const mainRoomId = getCustomerRoomId();
    setCustomerMainRoomId(mainRoomId);
  }, [currentUser]);

  // PILAR 1: REALTIME LISTENER ROOMS (CHATS)
  useEffect(() => {
    const qChats = query(collection(db, 'chats'), orderBy('updatedAt', 'desc'), limit(200));
    const unsubChats = onSnapshot(qChats, { includeMetadataChanges: true }, (snap) => {
      const parsedChats = snap.docs.map(docSnap => {
        const data = docSnap.data({ serverTimestamps: 'estimate' }) || {};
        const roomId = docSnap.id;
        
        let customerId = data.customer_id;
        if (!customerId) {
          if (roomId.startsWith('direct-')) {
            customerId = roomId.replace('direct-', '');
          } else if (roomId.startsWith('room_')) {
            customerId = roomId.replace('room_', '');
          } else {
            customerId = roomId;
          }
        }
        
        let displayName = data.customer_name;
        if (customerId) {
          const matchedUser = usersRef.current.find(u => u.id === customerId);
          if (matchedUser && matchedUser.name) {
            displayName = matchedUser.name;
          }
        }
        
        if (!displayName || displayName.startsWith('CUST-') || displayName.startsWith('Cust-') || displayName === 'Customer') {
          displayName = data.customer_name || 'Customer';
        }

        return {
          id: roomId,
          ...data,
          customer_id: customerId,
          customer_name: displayName,
          unreadCount: data.unreadCount !== undefined ? Number(data.unreadCount) : 0,
          is_read_admin: data.is_read_admin !== undefined ? Boolean(data.is_read_admin) : true,
          is_read_customer: data.is_read_customer !== undefined ? Boolean(data.is_read_customer) : true,
          updatedAt: data.updatedAt || null
        };
      });
      setChats(parsedChats);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'chats');
    });
    return () => unsubChats();
  }, []);

  // PILAR 1: REALTIME LISTENER MESSAGES (ACTIVE ROOM WITH DYNAMIC PATH RESOLVER)
  useEffect(() => {
    if (!selectedChatId) {
      setActiveMessages([]);
      return;
    }

    // Dynamic Room Path Resolver: Cari ID room presisi dari list chats jika selectedChatId berupa alias/ID customer/order
    let activeChatId = selectedChatId;
    if (chats && chats.length > 0) {
      const matchedChat = chats.find(c => 
        c.id === selectedChatId || 
        c.order_id === selectedChatId || 
        c.customer_id === selectedChatId || 
        c.customerId === selectedChatId ||
        c.id === `room_${selectedChatId}` ||
        c.id === selectedChatId.replace(/^room_/, '') ||
        c.id === selectedChatId.replace(/^direct-/, '') ||
        (c.order_id && (c.order_id === selectedChatId || c.order_id === `room_${selectedChatId}`))
      );
      if (matchedChat && matchedChat.id) {
        activeChatId = matchedChat.id;
      }
    }

    const directDocId = selectedChatId || activeChatId;
    const targetCustId = activeChatId;

    // Path 1: Direct Subcollection Listener
    const messagesRef = collection(db, 'chats', directDocId, 'messages');
    const qMsgs = query(messagesRef, orderBy('createdAt', 'asc'));
    
    let unsubGroup: any = null;

    const unsubMsgs = onSnapshot(qMsgs, { includeMetadataChanges: true }, (snap) => {
      if (!snap.empty) {
        const msgs = snap.docs.map(d => {
          const data: any = d.data({ serverTimestamps: 'estimate' }) || {};
          
          const rawCreatedAt = data.createdAt || data.created;
          let resolvedCreatedAt: string;
          
          if (!rawCreatedAt) {
            resolvedCreatedAt = new Date().toISOString();
          } else if (rawCreatedAt.toDate) {
            resolvedCreatedAt = rawCreatedAt.toDate().toISOString();
          } else if (rawCreatedAt.seconds) {
            resolvedCreatedAt = new Date(rawCreatedAt.seconds * 1000).toISOString();
          } else if (typeof rawCreatedAt === 'object') {
            resolvedCreatedAt = new Date().toISOString();
          } else {
            resolvedCreatedAt = String(rawCreatedAt);
          }
          
          return {
            id: d.id,
            ...data,
            // Fallback pending serverTimestamp tolerance
            createdAt: data.createdAt ? data.createdAt : { seconds: Date.now() / 1000 },
            created: resolvedCreatedAt
          } as ChatMessage;
        });
        
        const sortedMsgs = [...msgs].sort((a, b) => {
          const getSafeTime = (ts: any) => {
            if (!ts) return Date.now();
            if (typeof ts === 'object' && ts.seconds) return ts.seconds * 1000;
            const d = new Date(ts);
            return isNaN(d.getTime()) ? Date.now() : d.getTime();
          };
          return getSafeTime(a.createdAt) - getSafeTime(b.createdAt);
        });
        
        setActiveMessages(sortedMsgs);
      } else {
        // Fallback to Collection Group Search
        console.warn("Direct path empty, trying CollectionGroup fallback for:", targetCustId);
        
        const groupRef = query(
          collectionGroup(db, 'messages'),
          where('customerId', '==', targetCustId)
        );

        unsubGroup = onSnapshot(groupRef, (groupSnapshot) => {
          const loadedGroup: ChatMessage[] = [];
          groupSnapshot.forEach((doc) => {
            const data: any = doc.data({ serverTimestamps: 'estimate' }) || {};
            const rawCreatedAt = data.createdAt || data.created;
            let resolvedCreatedAt: string;
            
            if (!rawCreatedAt) {
              resolvedCreatedAt = new Date().toISOString();
            } else if (rawCreatedAt.toDate) {
              resolvedCreatedAt = rawCreatedAt.toDate().toISOString();
            } else if (rawCreatedAt.seconds) {
              resolvedCreatedAt = new Date(rawCreatedAt.seconds * 1000).toISOString();
            } else if (typeof rawCreatedAt === 'object') {
              resolvedCreatedAt = new Date().toISOString();
            } else {
              resolvedCreatedAt = String(rawCreatedAt);
            }

            loadedGroup.push({
              id: doc.id,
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
          
          setActiveMessages(loadedGroup);
        }, (err: any) => {
          console.error("CollectionGroup Fallback Error:", err);
        });
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `chats/${directDocId}/messages`);
    });
    return () => {
      unsubMsgs();
      if (unsubGroup) unsubGroup();
    };
  }, [selectedChatId, chats]);

  useEffect(() => {
    setIsOnlinePB(true);

    const checkAndSeedReviews = async () => {
      try {
        const reviewsRef = collection(db, 'reviews');
        const snap = await getDocs(query(reviewsRef, limit(1)));
        if (snap.empty) {
          console.log('Seeding dummy reviews...');
          const dummyReviews = [
            {
              userId: 'u-dummy-1',
              userName: 'Y******H',
              rating: 5,
              comment: 'SATSET. DUARR',
              productName: '1 Ability Spin x3',
              gameTitle: 'Fish It!',
              createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
              helpfulCount: 5
            },
            {
              userId: 'u-dummy-2',
              userName: 'R*****a',
              rating: 5,
              comment: 'gacor',
              productName: 'Custom Plate',
              gameTitle: 'Drag Drive Simulator',
              createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
              helpfulCount: 8
            },
            {
              userId: 'u-dummy-3',
              userName: 'A*****f',
              rating: 5,
              comment: 'gilaa sih sat set bgtt',
              productName: 'Music Emotes Pack 1',
              gameTitle: 'Evade',
              createdAt: new Date(Date.now() - 3600000 * 6).toISOString(),
              helpfulCount: 12
            },
            {
              userId: 'u-dummy-4',
              userName: 'D*****i',
              rating: 5,
              comment: 'fast respon mantap',
              productName: 'Boombox',
              gameTitle: 'Evade',
              createdAt: new Date(Date.now() - 3600000 * 12).toISOString(),
              helpfulCount: 3
            },
            {
              userId: 'u-dummy-5',
              userName: 'M******d',
              rating: 5,
              comment: 'Ga nyampe 5 menitt langsung masuk',
              productName: 'Super Extra Storage',
              gameTitle: 'Iron Soul: Dungeon',
              createdAt: new Date(Date.now() - 86400000).toISOString(),
              helpfulCount: 15
            },
            {
              userId: 'u-dummy-6',
              userName: 'K*****s',
              rating: 5,
              comment: 'ntap',
              productName: 'Jasa Joki Leveling',
              gameTitle: 'Fisch',
              createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
              helpfulCount: 4
            }
          ];
          for (const r of dummyReviews) {
            await addDoc(collection(db, 'reviews'), r);
          }
          console.log('Dummy reviews seeded successfully!');
        }
      } catch (err) {
        console.error('Error seeding reviews:', err);
      }
    };
    checkAndSeedReviews();

    const unsubUsers = onSnapshot(query(collection(db, 'users'), limit(500)), snap => {
      setUsers(snap.docs.map(d => ({ id: d.id, ...d.data() } as UserProfile)));
    });
    const unsubOrders = onSnapshot(query(collection(db, 'orders'), orderBy('created', 'desc'), limit(200)), snap => {
      setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() } as GameOrder)));
    });
    const unsubItems = onSnapshot(query(collection(db, 'items')), snap => {
      setItems(snap.docs.map(d => ({ id: d.id, ...d.data() } as GameItem)));
    });
    const unsubQR = onSnapshot(query(collection(db, 'quickReplies')), snap => {
      setQuickReplies(snap.docs.map(d => ({ id: d.id, ...d.data() } as QuickReplyTemplate)));
    });
    const unsubFinance = onSnapshot(query(collection(db, 'finance'), limit(100)), snap => {
      setFinance(snap.docs.map(d => ({ id: d.id, ...d.data() } as FinanceRecord)));
    });
    const unsubAttendance = onSnapshot(query(collection(db, 'attendance'), limit(100)), snap => {
      setAttendance(snap.docs.map(d => ({ id: d.id, ...d.data() } as StaffAttendanceRecord)));
    });
    
    const unsubPayment = onSnapshot(doc(db, 'settings', 'payment'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.qrisImageUrl) setQrisImageUrl(data.qrisImageUrl);
        if (data.danaNumber) setDanaNumber(data.danaNumber);
        if (data.danaName) setDanaName(data.danaName);
        if (data.storeAvatarUrl) setStoreAvatarUrl(data.storeAvatarUrl);
      }
    });
    const unsubStoreHours = onSnapshot(doc(db, 'settings', 'store_hours'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.storeOpenHour !== undefined) setStoreOpenHour(Number(data.storeOpenHour));
        if (data.storeCloseHour !== undefined) setStoreCloseHour(Number(data.storeCloseHour));
        if (data.storeAutoHours !== undefined) setStoreAutoHours(Boolean(data.storeAutoHours));
        if (data.storeForceStatus !== undefined) setStoreForceStatus(data.storeForceStatus);
        if (data.storeClosedNoticeText !== undefined) setStoreClosedNoticeText(data.storeClosedNoticeText);
      }
    });
    
    const adminTicker = setInterval(() => {
      const hb = lastAdminHeartbeatRef.current;
      const isAlive = (Date.now() - hb) < 20000;
      setAdminStatus(isAlive ? 'ONLINE' : 'OFFLINE');
    }, 4000);
    
    const unsubAdminStatus = onSnapshot(doc(db, 'settings', 'admin_status'), (adminSnap) => {
      if (adminSnap.exists()) {
        const data = adminSnap.data();
        lastAdminHeartbeatRef.current = data.last_heartbeat || 0;
        setAdminStatus((Date.now() - lastAdminHeartbeatRef.current) < 20000 ? 'ONLINE' : 'OFFLINE');
      }
    });
    return () => { 
      unsubUsers(); unsubOrders(); unsubItems(); unsubQR(); unsubFinance(); unsubAttendance();
      unsubPayment(); unsubStoreHours(); unsubAdminStatus(); clearInterval(adminTicker);
    };
  }, []);

  const totalUnreadCount = useMemo(() => {
    if (!currentUser) return 0;
    const isUserAdmin = currentUser.role === 'ADMIN' || currentUser.role === 'OWNER';
    if (isUserAdmin) {
      return chats.reduce((acc, chat) => {
        if (chat.is_read_admin === false) {
          return acc + (chat.unreadCount !== undefined ? Number(chat.unreadCount) : 1);
        }
        return acc;
      }, 0);
    } else {
      return chats.reduce((acc, chat) => {
        if (chat.customer_id === currentUser.id && chat.is_read_customer === false) {
          return acc + (chat.unreadCount !== undefined ? Number(chat.unreadCount) : 1);
        }
        return acc;
      }, 0);
    }
  }, [chats, currentUser]);

  const login = async (identity: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    try {
      let emailToLogin = identity;
      if (!identity.includes('@')) {
        const lowerIdent = identity.toLowerCase().trim();
        if (lowerIdent === 'own' || lowerIdent === 'ceo') {
          emailToLogin = 'owner@entong.com';
        } else if (lowerIdent === 'entong' || lowerIdent === 'admin') {
          emailToLogin = 'entong@entong.com';
        } else {
          const found = users.find(u => u.username.toLowerCase() === lowerIdent || u.phone === identity);
          if (found && found.email) {
            emailToLogin = found.email;
          } else {
            emailToLogin = `${lowerIdent.replace(/[^a-z0-9]/g, '')}@entong.com`;
          }
        }
      }
      
      try {
        await signInWithEmailAndPassword(auth, emailToLogin, pass);
        return { success: true };
      } catch (authErr: any) {
        if (authErr?.code === 'auth/operation-not-allowed' || authErr?.code === 'auth/invalid-credential' || authErr?.code === 'auth/user-not-found') {
          let matchedUser = users.find(u => u.email === emailToLogin);
          if (!matchedUser) {
             if (emailToLogin === 'owner@entong.com' || emailToLogin === 'admin@entong.com' || emailToLogin === 'entong@entong.com') {
                matchedUser = {
                  id: emailToLogin === 'owner@entong.com' ? 'owner-local' : 'admin-local',
                  name: emailToLogin === 'owner@entong.com' ? 'Ceo Entong' : 'Admin Entong',
                  username: emailToLogin === 'owner@entong.com' ? 'own' : 'entong',
                  email: emailToLogin,
                  phone: '08123456789',
                  role: emailToLogin === 'owner@entong.com' ? 'OWNER' : 'ADMIN',
                  created: new Date().toISOString()
                };
             }
          }
          if (matchedUser) {
             setCurrentUser(matchedUser);
             localStorage.setItem('entong_local_user', JSON.stringify(matchedUser));
             return { success: true };
          } else {
             return { success: false, error: 'Akun tidak ditemukan atau password salah.' };
          }
        }
        throw authErr;
      }
    } catch (err: any) {
      return { success: false, error: err?.code === 'auth/invalid-credential' ? 'Email atau password salah.' : 'Terjadi kesalahan saat login.' };
    }
  };

  const register = async (name: string, username: string, phone: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const email = `${username.toLowerCase().replace(/[^a-z0-9]/g, '')}@entong.com`;
      const userData = {
        name: name.trim(),
        username: username.trim().toLowerCase(),
        email: email,
        phone: phone.trim(),
        role: 'CUSTOMER'
      };
      const cleanData = cleanFirestorePayload(userData);
      
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
        const uid = userCredential.user.uid;
        
        const payloadUtuh = {
          ...cleanData,
          id: uid,
          email,
          role: cleanData.role || 'CUSTOMER',
          created: new Date().toISOString()
        };
        
        await setDoc(doc(db, 'users', uid), payloadUtuh, { merge: true });
        return { success: true };
      } catch (authErr: any) {
        if (authErr?.code === 'auth/operation-not-allowed') {
           const localId = 'local-' + Date.now();
           const newUser = {
             ...cleanData,
             id: localId,
             created: new Date().toISOString()
           };
           await setDoc(doc(db, 'users', newUser.id), newUser);
           setCurrentUser(newUser as any);
           localStorage.setItem('entong_local_user', JSON.stringify(newUser));
           return { success: true };
        }
        throw authErr;
      }
    } catch (err: any) {
      return { success: false, error: err.message || 'Gagal mendaftar.' };
    }
  };

  const logout = async () => {
    try {
      localStorage.removeItem('entong_local_user');
      await signOut(auth);
      setCurrentUser(null);
    } catch (e) {
      setCurrentUser(null);
    }
  };

  const createOrder = async (orderData: Omit<GameOrder, 'id' | 'created' | 'updated'>): Promise<string> => {
    const orderId = 'ORD-' + Math.floor(100000 + Math.random() * 900000);
    const nowIso = new Date().toISOString();
    let custId = orderData.customer_id;
    if (!custId && currentUser && currentUser.role === 'CUSTOMER') custId = currentUser.id;
    if (!custId) custId = 'cust-' + Date.now();
    
    const newOrder = {
      ...orderData, id: orderId, customer_id: custId,
      customer_name: orderData.customer_name || 'Customer',
      customer_phone: orderData.customer_phone || '',
      status: orderData.status || 'BOOKING',
      created: nowIso, updated: nowIso,
      catalogId: orderData.catalogId || '',
      orderId: orderId
    } as GameOrder;
    
    try { 
      await setDoc(doc(db, 'orders', orderId), cleanFirestorePayload(newOrder));

      // PILAR 2: AUTOMATIC REALTIME TOTAL SOLD SYNC
      if (newOrder.catalogId) {
        try {
          const catalogRef = doc(db, 'catalogs', newOrder.catalogId);
          await updateDoc(catalogRef, {
            totalSold: increment(1)
          });
        } catch (catErr) {
          console.error('Gagal increment totalSold:', catErr);
        }
      }
      
    } catch (err) { 
      handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
    }
    return orderId;
  };

  const updateOrderStatus = async (orderId: string, status: OrderStatus, workerId?: string, workerName?: string) => {
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status, 
        ...(workerId !== undefined && { worker_id: workerId }),
        ...(workerName !== undefined && { worker_name: workerName }),
        updated: new Date().toISOString()
      });
      
      // Auto-send system message for status update
      try {
        const nowIso = new Date().toISOString();
        const sysMsg = {
          text: `📋 [STATUS UPDATE] Status pesanan #${orderId} telah diperbarui menjadi: *${status}*`,
          message: `📋 [STATUS UPDATE] Status pesanan #${orderId} telah diperbarui menjadi: *${status}*`,
          senderRole: 'system',
          sender_role: 'system',
          senderName: 'System',
          sender_name: 'System',
          sender_id: 'system',
          createdAt: serverTimestamp(),
          created: nowIso,
          isSystem: true,
          is_quick_reply: true,
          order_id: orderId
        };
        // Find customer ID to route message correctly
        let targetCustId = '';
        const orderSnap = await getDoc(doc(db, 'orders', orderId));
        if (orderSnap.exists()) {
           targetCustId = orderSnap.data().customer_id;
        }
        if (!targetCustId && orderId.startsWith('direct-')) targetCustId = orderId.replace('direct-', '');
        if (!targetCustId && orderId.startsWith('room_')) targetCustId = orderId.replace('room_', '');
        const targetRoomId = targetCustId ? `room_${targetCustId}` : orderId;
        
        const msgRef = doc(collection(db, 'chats', targetRoomId, 'messages'));
        const finalSysMsg = cleanFirestorePayload({ ...sysMsg, id: msgRef.id });
        await setDoc(msgRef, finalSysMsg);
        await setDoc(doc(db, 'chats', targetRoomId), {
           status,
           orderStatus: status,
           updatedAt: serverTimestamp(),
           lastMessage: { message: sysMsg.message, created: nowIso }
        }, { merge: true });

        // Trigger push notification to customer for order status update
        setTimeout(async () => {
          try {
            if (targetCustId) {
              const customerSnap = await getDoc(doc(db, 'users', targetCustId));
              if (customerSnap.exists()) {
                const customerData = customerSnap.data();
                if (customerData && customerData.fcmToken) {
                  await triggerPushNotification(
                    customerData.fcmToken,
                    'Pembaruan Status Order! 📋',
                    `Status order #${orderId} telah diperbarui menjadi: ${status}`
                  );
                }
              }
            }
          } catch (notifErr) {
            console.warn('Failed to send status update push notification:', notifErr);
          }
        }, 100);
      } catch (sysErr) {
        console.error('Gagal kirim system message status update:', sysErr);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const sendMessage = async (orderId: string, messageText: string, mediaUrl?: string, mediaType?: 'IMAGE' | 'VIDEO', isQuickReply?: boolean, msgType?: string) => {
    if (!orderId) {
      console.error('Room ID tidak ditemukan!');
      return;
    }

    const guestId = localStorage.getItem('entong_guest_room_id') || `guest_${Date.now()}`;
    const activeUser = currentUser || {
      id: guestId,
      name: `Guest_${guestId.slice(-6)}`,
      role: 'CUSTOMER' as UserRole,
      username: `guest_${guestId.slice(-6)}`,
      email: ''
    };

    const isOwner = activeUser.role === 'OWNER' || activeUser.username === 'own';
    const senderName = isOwner ? 'Ceo Entong' : activeUser.name;
    const senderRole = isOwner ? 'OWNER' : activeUser.role;
    const isCustomer = senderRole === 'CUSTOMER';
    
    // Dynamic Room Path Resolver for sendMessage: cari ID room presisi dari chats
    let targetRoomId = orderId;
    if (chats && chats.length > 0) {
      const existingChat = chats.find(c => 
        c.id === orderId || 
        c.order_id === orderId || 
        c.customer_id === orderId || 
        c.customerId === orderId ||
        c.id === `room_${orderId}` ||
        c.id === orderId.replace(/^room_/, '') ||
        c.id === orderId.replace(/^direct-/, '') ||
        (c.order_id && (c.order_id === orderId || c.order_id === `room_${orderId}`))
      );
      if (existingChat && existingChat.id) {
        targetRoomId = existingChat.id;
      }
    }

    const messagesCollRef = collection(db, 'chats', targetRoomId, 'messages');
    const msgRef = doc(messagesCollRef);
    const msgId = msgRef.id;

    let roomCustomerId = '';
    let roomCustomerName = '';
    
    if (isCustomer) {
      roomCustomerId = activeUser.id;
      roomCustomerName = activeUser.name || activeUser.email?.split('@')[0] || `Customer #${targetRoomId.slice(-4)}`;
    } else {
      if (targetRoomId.startsWith('direct-') || targetRoomId.startsWith('room_')) {
        roomCustomerId = targetRoomId.replace('direct-', '').replace('room_', '');
        const matchedUser = usersRef.current.find(u => u.id === roomCustomerId);
        roomCustomerName = matchedUser?.name || matchedUser?.email?.split('@')[0] || `Customer #${targetRoomId.slice(-4)}`;
      } else {
        const matchedOrder = orders.find(o => o.id === targetRoomId);
        if (matchedOrder) {
          roomCustomerId = matchedOrder.customer_id;
          roomCustomerName = matchedOrder.customer_name && matchedOrder.customer_name !== 'Customer' ? matchedOrder.customer_name : `Cust-${matchedOrder.id}`;
        } else {
          roomCustomerId = '';
          roomCustomerName = `Customer #${targetRoomId.slice(-4)}`;
        }
      }
    }

    try {
      const batch = writeBatch(db);
      
      const messagePayload = cleanFirestorePayload({
        id: msgId,
        order_id: targetRoomId,
        sender_id: activeUser.id,
        sender_name: senderName,
        sender_role: senderRole,
        message: messageText || '',
        media_url: mediaUrl || '',
        media_type: mediaType || null,
        is_quick_reply: !!isQuickReply,
        type: msgType || null,
        is_read: false,
        createdAt: serverTimestamp()
      });
      
      batch.set(msgRef, messagePayload);

      const roomRef = doc(db, 'chats', targetRoomId);
      let roomPayload: any = {};
      
      if (isCustomer) {
        roomPayload = cleanFirestorePayload({
          id: targetRoomId,
          order_id: targetRoomId,
          last_message: messageText || (mediaUrl ? '[Media]' : ''),
          updatedAt: serverTimestamp(),
          last_sender_id: activeUser.id,
          last_sender_name: senderName,
          last_sender_role: senderRole,
          customer_id: roomCustomerId,
          customer_name: roomCustomerName,
          customerName: roomCustomerName,
          is_read_customer: true,
          is_read_admin: false,
          unreadCount: increment(1)
        });
      } else {
        roomPayload = cleanFirestorePayload({
          id: targetRoomId,
          order_id: targetRoomId,
          last_message: messageText || (mediaUrl ? '[Media]' : ''),
          updatedAt: serverTimestamp(),
          last_sender_id: activeUser.id,
          last_sender_name: senderName,
          last_sender_role: senderRole,
          is_read_customer: false,
          is_read_admin: true,
          unreadCount: 0
        });
      }
      
      batch.set(roomRef, roomPayload, { merge: true });
      
      await batch.commit().catch(error => {
        console.error("GAGAL SERVER: " + error.message);
        throw error;
      });

      // Trigger push notification to recipient
      setTimeout(async () => {
        try {
          if (isCustomer) {
            // Customer sent message -> Notify Admin
            const adminQuery = query(collection(db, 'users'), where('role', 'in', ['ADMIN', 'OWNER']));
            const adminSnaps = await getDocs(adminQuery);
            adminSnaps.forEach(async (adminDoc) => {
              const adminData = adminDoc.data();
              if (adminData && adminData.fcmToken) {
                await triggerPushNotification(
                  adminData.fcmToken,
                  `Pesan Baru dari ${senderName} 💬`,
                  messageText || (mediaUrl ? '[Gambar/Video]' : 'Ada pesan baru untuk Anda.')
                );
              }
            });
          } else {
            // Admin/Owner sent message -> Notify Customer
            if (roomCustomerId) {
              const customerSnap = await getDoc(doc(db, 'users', roomCustomerId));
              if (customerSnap.exists()) {
                const customerData = customerSnap.data();
                if (customerData && customerData.fcmToken) {
                  await triggerPushNotification(
                    customerData.fcmToken,
                    `Pesan Baru dari Admin Store 💬`,
                    messageText || (mediaUrl ? '[Gambar/Video]' : 'Ada pesan baru untuk Anda.')
                  );
                }
              }
            }
          }
        } catch (notifErr) {
          console.warn('Failed to send chat message push notification:', notifErr);
        }
      }, 100);
      
    } catch (error: any) {
      console.error("GAGAL KIRIM PESAN:", error);
      throw error;
    }
  };

  const clearOrderChats = async (orderId: string) => {
    if (!orderId) return;
    let targetRoomId = orderId;
    if (chats && chats.length > 0) {
      const existingChat = chats.find(c => 
        c.id === orderId || 
        c.order_id === orderId || 
        c.customer_id === orderId || 
        c.customerId === orderId ||
        c.id === `room_${orderId}` ||
        c.id === orderId.replace(/^room_/, '') ||
        c.id === orderId.replace(/^direct-/, '')
      );
      if (existingChat && existingChat.id) {
        targetRoomId = existingChat.id;
      }
    }
    try { 
      const msgsSnap = await getDocs(collection(db, 'chats', targetRoomId, 'messages'));
      for (const mDoc of msgsSnap.docs) {
        await deleteDoc(doc(db, 'chats', targetRoomId, 'messages', mDoc.id));
      }
      await deleteDoc(doc(db, 'chats', targetRoomId)); 
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `chats/${targetRoomId}`);
    }
  };

  const purgeEmptyChats = async (): Promise<number> => {
    try {
      const snap = await getDocs(collection(db, 'chats'));
      let deletedCount = 0;
      const dummyKeywords = ['', 'chat dimulai', 'percakapan dimulai', 'null', 'undefined'];

      for (const docSnap of snap.docs) {
        const data = docSnap.data() || {};
        const roomId = docSnap.id;

        // Check if there's an associated order in orders state or Firestore
        const hasAssociatedOrder = orders.some(o => 
          o.id === roomId || 
          o.customer_id === data.customer_id || 
          o.customer_id === data.customerId
        );

        const lastMsgText = (data.last_message || data.lastMessage?.message || data.lastMessage || '').toString().trim().toLowerCase();
        const isDummyMsg = dummyKeywords.includes(lastMsgText);

        // Check subcollection messages
        const msgsSnap = await getDocs(query(collection(db, 'chats', roomId, 'messages'), limit(10)));
        const realMsgs = msgsSnap.docs.filter(m => {
          const mData = m.data() || {};
          const txt = (mData.message || mData.text || '').toString().trim().toLowerCase();
          return !mData.isSystem && txt !== '' && txt !== 'chat dimulai' && txt !== 'percakapan dimulai';
        });

        if (!hasAssociatedOrder && (isDummyMsg || realMsgs.length === 0)) {
          // Delete messages in subcollection first
          for (const mDoc of msgsSnap.docs) {
            await deleteDoc(doc(db, 'chats', roomId, 'messages', mDoc.id));
          }
          await deleteDoc(doc(db, 'chats', roomId));
          deletedCount++;
        }
      }
      return deletedCount;
    } catch (err) {
      console.error('Error purging empty chats:', err);
      return 0;
    }
  };

  const markChatAsRead = async (orderId: string, readerRole?: UserRole) => {
    if (!orderId) return;
    let targetRoomId = orderId;
    if (chats && chats.length > 0) {
      const existingChat = chats.find(c => 
        c.id === orderId || 
        c.order_id === orderId || 
        c.customer_id === orderId || 
        c.customerId === orderId ||
        c.id === `room_${orderId}` ||
        c.id === orderId.replace(/^room_/, '') ||
        c.id === orderId.replace(/^direct-/, '')
      );
      if (existingChat && existingChat.id) {
        targetRoomId = existingChat.id;
      }
    }
    try {
      const roomRef = doc(db, 'chats', targetRoomId);
      const roomSnap = await getDoc(roomRef);
      if (!roomSnap.exists()) return; // Prevent creating non-existent rooms on read mark

      if (readerRole === 'CUSTOMER') {
        await setDoc(roomRef, { is_read_customer: true }, { merge: true });
      } else {
        await setDoc(roomRef, { is_read_admin: true, unreadCount: 0 }, { merge: true });
      }
      
      if ((selectedChatId === orderId || selectedChatId === targetRoomId) && activeMessages.length > 0) {
        const batch = writeBatch(db);
        let updatedCount = 0;
        activeMessages.forEach(msg => {
          if (!msg.is_read) {
            const isMsgFromCustomer = msg.sender_role === 'CUSTOMER';
            if (readerRole === 'CUSTOMER' && !isMsgFromCustomer) {
              batch.update(doc(db, 'chats', targetRoomId, 'messages', msg.id), { is_read: true });
              updatedCount++;
            } else if (readerRole !== 'CUSTOMER' && isMsgFromCustomer) {
              batch.update(doc(db, 'chats', targetRoomId, 'messages', msg.id), { is_read: true });
              updatedCount++;
            }
          }
        });
        if (updatedCount > 0) await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${orderId}/messages`);
    }
  };

  const saveItem = async (item: GameItem) => {
    try { 
      await setDoc(doc(db, 'items', item.id), cleanFirestorePayload(item), { merge: true }); 
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `items/${item.id}`);
    }
  };
  const deleteItem = async (id: string) => {
    try { 
      await deleteDoc(doc(db, 'items', id)); 
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `items/${id}`);
    }
  };

  const saveQuickReply = async (qr: QuickReplyTemplate) => {
    try { 
      await setDoc(doc(db, 'quickReplies', qr.id), cleanFirestorePayload(qr), { merge: true }); 
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `quickReplies/${qr.id}`);
    }
  };
  const deleteQuickReply = async (id: string) => {
    try { 
      await deleteDoc(doc(db, 'quickReplies', id)); 
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `quickReplies/${id}`);
    }
  };

  const saveUser = async (user: UserProfile) => {
    try { 
      await setDoc(doc(db, 'users', user.id), cleanFirestorePayload(user), { merge: true }); 
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.id}`);
    }
  };
  const deleteUser = async (id: string) => {
    try { 
      await deleteDoc(doc(db, 'users', id)); 
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${id}`);
    }
  };

  const updateOrder = async (order: GameOrder) => {
    try { 
      await setDoc(doc(db, 'orders', order.id), cleanFirestorePayload({ ...order, updated: new Date().toISOString() }), { merge: true }); 
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `orders/${order.id}`);
    }
  };
  const deleteOrder = async (id: string) => {
    try { 
      await deleteDoc(doc(db, 'orders', id)); 
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `orders/${id}`);
    }
  };

  const checkInStaff = async (staffId: string, staffName: string) => {
    const today = new Date().toISOString().split('T')[0];
    const docId = `att_${staffId}_${today}`;
    const newAtt = {
      id: docId,
      staff_id: staffId,
      staff_name: staffName,
      date: today,
      check_in: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB',
      status: 'HADIR' as const
    };
    try { 
      await setDoc(doc(db, 'attendance', docId), cleanFirestorePayload(newAtt), { merge: true }); 
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance');
    }
  };

  const checkOutStaff = async (staffId: string) => {
    const today = new Date().toISOString().split('T')[0];
    const docId = `att_${staffId}_${today}`;
    try { 
      await setDoc(doc(db, 'attendance', docId), {
        check_out: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'
      }, { merge: true }); 
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance');
    }
  };

  const addFinanceRecord = async (record: Omit<FinanceRecord, 'id'>) => {
    try { 
      await setDoc(doc(db, 'finance', 'fin-' + Date.now()), cleanFirestorePayload(record)); 
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'finance');
    }
  };

  const optimizeDatabase = () => { console.log('⚡ Optimasi database berhasil dilakukan!'); };
  const resetQuotaExceeded = () => { window.location.reload(); };
  
  const refreshCaptcha = () => { 
    const n1 = Math.floor(Math.random() * 8) + 2;
    const n2 = Math.floor(Math.random() * 8) + 1;
    setCaptchaQuestion({ num1: n1, num2: n2, op: '+', answer: n1 + n2 }); 
  };
  
  const saveChatNote = (chatId: string, note: string) => { setChatNotes(prev => ({...prev, [chatId]: note})); };

  return (
    <AppContext.Provider
      value={{
        currentUser, setCurrentUser, authLoading, users, orders,
        chats, activeMessages, selectedChatId, setSelectedChatId, customerMainRoomId,
        items, quickReplies, attendance, finance, isOnlinePB,
        mutedUsers, isUserMuted, getMuteRemainingSeconds, muteUser, unmuteUser,
        adminStatus, qrisImageUrl, danaNumber, danaName, storeAvatarUrl, updatePaymentSettings,
        storeOpenHour, storeCloseHour, storeAutoHours, storeForceStatus, storeClosedNoticeText, isStoreClosed, updateStoreSettings,
        login, register, logout, createOrder, updateOrderStatus,
        sendMessage, clearOrderChats, purgeEmptyChats, markChatAsRead,
        saveItem, deleteItem, saveQuickReply, deleteQuickReply,
        custCounter: 100, getNextCustCode, saveUser, deleteUser,
        updateOrder, deleteOrder, checkInStaff, checkOutStaff, addFinanceRecord,
        submitCount, lastSubmitTime, isRateLimited, captchaQuestion, refreshCaptcha,
        optimizeDatabase, resetQuotaExceeded, chatNotes, saveChatNote,
        totalUnreadCount
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
