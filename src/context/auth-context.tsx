
"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { User, Store, StoreInventory } from '@/lib/types';
import { FullPageLoader } from '@/components/cake-loader';
import { getStores } from '@/services/store-service';
import { getStoreInventory } from '@/services/inventory-service';
import { getSupabase } from '@/lib/supabase/client';
import { rowToStoreInventory } from '@/lib/supabase/mappers';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  logout: () => void;
  reloadUser: () => void;
  // Merged from StoreContext
  stores: Store[];
  currentStore: Store | null;
  setCurrentStore: (store: Store) => void;
  inventory: StoreInventory[];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState<Store[]>([]);
  const [currentStore, _setCurrentStore] = useState<Store | null>(null);
  const [inventory, setInventory] = useState<StoreInventory[]>([]);
  const router = useRouter();
  const pathname = usePathname();

  const clearAuthAndStore = useCallback(() => {
    localStorage.removeItem('kraev-pos-user');
    localStorage.removeItem('kraev-pos-store');
    setUser(null);
    setStores([]);
    _setCurrentStore(null);
    setInventory([]);
  }, []);
  
  const logout = useCallback(() => {
    clearAuthAndStore();
    router.replace('/login');
    // Dispatch custom event to ensure all tabs log out
    window.dispatchEvent(new CustomEvent('kraev-pos-logout'));
  }, [router, clearAuthAndStore]);
  
  const initializeAuth = useCallback(async () => {
    setLoading(true);
    const storedUser = localStorage.getItem('kraev-pos-user');
    
    if (storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser) as User;
        setUser(parsedUser);
        
        const allStores = await getStores();
        let userStores = allStores;
        
        if (parsedUser.role !== 'Admin' && parsedUser.role !== 'Owner') {
          userStores = allStores.filter(s => parsedUser.accessibleStoreIds.includes(s.id));
        }
        setStores(userStores);
        
        const storedStoreData = localStorage.getItem('kraev-pos-store');
        let storeToLoad = null;
        if (storedStoreData) {
            const storedStore = JSON.parse(storedStoreData);
            if (userStores.some(s => s.id === storedStore.id)) {
                storeToLoad = storedStore;
            }
        }
        
        if (!storeToLoad) {
            storeToLoad = userStores.find(s => s.id === parsedUser.defaultStoreId) || userStores[0] || null;
        }

        if (storeToLoad) {
          _setCurrentStore(storeToLoad);
        }

      } catch (error) {
        console.error("Auth initialization failed:", error);
        logout();
      }
    }
    setLoading(false);
  }, [logout]);

  useEffect(() => {
    if (!currentStore) {
      setInventory([]);
      if (!user) setLoading(false);
      return;
    }

    const supabase = getSupabase();
    const storeId = currentStore.id;

    const refresh = async () => {
      setLoading(true);
      const { data, error } = await supabase.from('store_inventory').select('*').eq('store_id', storeId);
      if (error) {
        console.error('Failed to load inventory:', error);
      } else {
        setInventory((data ?? []).map((row) => rowToStoreInventory(row)));
      }
      setLoading(false);
    };

    void refresh();

    const channel = supabase
      .channel(`store_inventory:${storeId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_inventory', filter: `store_id=eq.${storeId}` },
        () => {
          void refresh();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [currentStore, user]);

  const setCurrentStore = (store: Store) => {
    _setCurrentStore(store);
    localStorage.setItem('kraev-pos-store', JSON.stringify(store));
  };

  useEffect(() => {
    const handleStorageChange = (event: StorageEvent | CustomEvent) => {
      const isLogoutEvent = event.type === 'kraev-pos-logout';
      const isStorageEvent = event.type === 'storage' && (event as StorageEvent).key === 'kraev-pos-user';
      if (isLogoutEvent || isStorageEvent) {
        initializeAuth();
      }
    };
    
    initializeAuth();
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('kraev-pos-logout', handleStorageChange);
    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('kraev-pos-logout', handleStorageChange);
    };
  }, [initializeAuth]);
  
  useEffect(() => {
    if (loading) return;

    if (user) {
      if (pathname === '/login') {
        router.replace(user.role === 'Admin' || user.role === 'Owner' ? '/super-admin' : '/pos');
      }
    } else {
      if (pathname !== '/login') {
        router.replace('/login');
      }
    }
  }, [user, loading, pathname, router]);

  const value = { 
    user, 
    loading, 
    logout, 
    reloadUser: initializeAuth,
    stores,
    currentStore,
    setCurrentStore,
    inventory,
  };

  if (loading && !user && pathname !== '/login') {
    return <FullPageLoader message="Initializing..." />;
  }
  
  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
