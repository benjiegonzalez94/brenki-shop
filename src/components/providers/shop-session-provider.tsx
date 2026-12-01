"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { getSessionSummaryAction, signOutAction } from "@/actions/auth";
import {
  clearCartAction,
  getCartSnapshotAction,
  mergeGuestCartAction,
  removeCartItemAction,
  upsertCartItemAction,
} from "@/actions/cart";
import {
  getFavoriteIdsAction,
  mergeGuestFavoritesAction,
  toggleFavoriteAction,
} from "@/actions/favorites";
import type {
  CartSnapshot,
  GuestCartItemInput,
  SessionUserSummary,
} from "@/types/account";
import type { ActionResult } from "@/types/domain";

/** Clave de almacenamiento local para el carrito de compradores invitados. */
const GUEST_CART_STORAGE_KEY = "brenki_guest_cart_v1";

/** Clave de almacenamiento local para favoritos de compradores invitados. */
const GUEST_FAVORITES_STORAGE_KEY = "brenki_guest_favorites_v1";

/** Tope máximo de unidades por variante permitido en carrito. */
const MAX_QUANTITY_PER_VARIANT = 10;

/** Umbral predeterminado de envío gratis en centavos USD ($60.00). */
const DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS = 6000;

/** Snapshot vacío inicial antes de hidratar carrito local o servidor. */
const INITIAL_EMPTY_CART: CartSnapshot = {
  items: [],
  subtotalCents: 0,
  totalQuantity: 0,
  freeShippingThresholdCents: DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS,
  remainingForFreeShippingCents: DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS,
};

/**
 * Crea un snapshot vacío conservando el umbral de envío gratis vigente.
 */
function createEmptyCartSnapshot(
  freeShippingThresholdCents = DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS,
): CartSnapshot {
  const safeThreshold =
    Number.isSafeInteger(freeShippingThresholdCents) &&
    freeShippingThresholdCents >= 0
      ? freeShippingThresholdCents
      : DEFAULT_FREE_SHIPPING_THRESHOLD_CENTS;

  return {
    items: [],
    subtotalCents: 0,
    totalQuantity: 0,
    freeShippingThresholdCents: safeThreshold,
    remainingForFreeShippingCents: safeThreshold,
  };
}

/**
 * Lee y sanea los artículos de carrito guardados en `localStorage` para invitados.
 */
function readGuestCartStorage(): GuestCartItemInput[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(GUEST_CART_STORAGE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const mergedByVariant = new Map<string, number>();

    for (const entry of parsed) {
      if (typeof entry !== "object" || entry === null) continue;
      const record = entry as Record<string, unknown>;
      const variantId =
        typeof record.variantId === "string" ? record.variantId.trim() : "";
      const quantity =
        typeof record.quantity === "number" && Number.isFinite(record.quantity)
          ? Math.floor(record.quantity)
          : 0;

      if (!variantId || quantity <= 0) continue;

      const accumulated = (mergedByVariant.get(variantId) ?? 0) + quantity;
      mergedByVariant.set(
        variantId,
        Math.min(MAX_QUANTITY_PER_VARIANT, accumulated),
      );
    }

    return Array.from(mergedByVariant.entries()).map(
      ([variantId, quantity]) => ({
        variantId,
        quantity,
      }),
    );
  } catch {
    return [];
  }
}

/**
 * Persiste los artículos del carrito invitado en `localStorage`.
 */
function writeGuestCartStorage(items: GuestCartItemInput[]): void {
  if (typeof window === "undefined") return;

  try {
    if (items.length === 0) {
      window.localStorage.removeItem(GUEST_CART_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(GUEST_CART_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignora fallos de cuota o modo privado estricto del navegador
  }
}

/**
 * Limpia el carrito local de invitado tras fusionarlo o vaciarlo.
 */
function clearGuestCartStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GUEST_CART_STORAGE_KEY);
  } catch {
    // Ignora errores de acceso a almacenamiento restringido
  }
}

/**
 * Lee y deduplica los IDs de productos favoritos guardados en `localStorage`.
 */
function readGuestFavoritesStorage(): string[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(GUEST_FAVORITES_STORAGE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const uniqueIds = new Set<string>();
    for (const item of parsed) {
      if (typeof item === "string" && item.trim().length > 0) {
        uniqueIds.add(item.trim());
      }
    }

    return Array.from(uniqueIds);
  } catch {
    return [];
  }
}

/**
 * Persiste la lista de IDs de favoritos de invitado en `localStorage`.
 */
function writeGuestFavoritesStorage(productIds: string[]): void {
  if (typeof window === "undefined") return;

  try {
    const unique = Array.from(
      new Set(productIds.map((id) => id.trim()).filter(Boolean)),
    );
    if (unique.length === 0) {
      window.localStorage.removeItem(GUEST_FAVORITES_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      GUEST_FAVORITES_STORAGE_KEY,
      JSON.stringify(unique),
    );
  } catch {
    // Ignora errores de cuota en almacenamiento del navegador
  }
}

/**
 * Limpia los favoritos locales de invitado tras sincronizarlos con Supabase.
 */
function clearGuestFavoritesStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GUEST_FAVORITES_STORAGE_KEY);
  } catch {
    // Ignora errores de acceso a almacenamiento restringido
  }
}

export interface ShopSessionContextValue {
  user: SessionUserSummary | null;
  isLoadingSession: boolean;
  cart: CartSnapshot;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  isMutatingCart: boolean;
  cartErrorMessage: string | null;
  clearCartError: () => void;
  addToCart: (
    variantId: string,
    quantityToAdd?: number,
  ) => Promise<ActionResult<CartSnapshot>>;
  setItemQuantity: (
    variantId: string,
    quantity: number,
  ) => Promise<ActionResult<CartSnapshot>>;
  removeFromCart: (variantId: string) => Promise<ActionResult<CartSnapshot>>;
  clearCart: () => Promise<ActionResult<CartSnapshot>>;
  favoriteIds: string[];
  isFavorite: (productId: string) => boolean;
  toggleFavorite: (
    productId: string,
  ) => Promise<ActionResult<{ isFavorite: boolean; favoriteIds: string[] }>>;
  refreshSession: () => Promise<SessionUserSummary | null>;
  signOut: () => Promise<ActionResult<null>>;
}

const ShopSessionContext = createContext<ShopSessionContextValue | null>(null);

export interface ShopSessionProviderProps {
  children: ReactNode;
}

/**
 * Proveedor global híbrido de sesión, carrito y favoritos de Brenki Shop.
 * Sincroniza transparentemente `localStorage` para visitantes invitados y
 * fusiona automáticamente carrito y favoritos hacia Supabase al autenticar.
 */
export function ShopSessionProvider({ children }: ShopSessionProviderProps) {
  const [user, setUser] = useState<SessionUserSummary | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState<boolean>(true);
  const [cart, setCart] = useState<CartSnapshot>(INITIAL_EMPTY_CART);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [isMutatingCart, setIsMutatingCart] = useState<boolean>(false);
  const [cartErrorMessage, setCartErrorMessage] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);

  // Guarda referencia al elemento que abrió el CartDrawer para restaurar foco accesible al cerrar
  const drawerOpenerRef = useRef<HTMLElement | null>(null);
  const cartRef = useRef<CartSnapshot>(INITIAL_EMPTY_CART);
  const userRef = useRef<SessionUserSummary | null>(null);
  const favoriteIdsRef = useRef<string[]>([]);

  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    favoriteIdsRef.current = favoriteIds;
  }, [favoriteIds]);

  const clearCartError = useCallback(() => {
    setCartErrorMessage(null);
  }, []);

  const openCart = useCallback(() => {
    if (
      typeof document !== "undefined" &&
      document.activeElement instanceof HTMLElement
    ) {
      drawerOpenerRef.current = document.activeElement;
    }
    setCartErrorMessage(null);
    setIsCartOpen(true);
  }, []);

  const closeCart = useCallback(() => {
    setIsCartOpen(false);
    const opener = drawerOpenerRef.current;
    drawerOpenerRef.current = null;
    if (opener && typeof opener.focus === "function") {
      // Espera al siguiente frame tras desmontar el diálogo modal para devolver el foco limpio
      window.requestAnimationFrame(() => {
        if (document.contains(opener)) {
          opener.focus();
        }
      });
    }
  }, []);

  /**
   * Hidrata o refresca el estado completo de sesión, carrito y favoritos.
   * Si detecta sesión activa y datos locales previos, ejecuta fusión atómica y limpia `localStorage`.
   */
  const refreshSession =
    useCallback(async (): Promise<SessionUserSummary | null> => {
      setIsLoadingSession(true);

      try {
        const sessionResult = await getSessionSummaryAction();
        const activeUser = sessionResult.ok ? sessionResult.data : null;

        setUser(activeUser);
        userRef.current = activeUser;

        const guestCartItems = readGuestCartStorage();
        const guestFavoriteIds = readGuestFavoritesStorage();

        if (activeUser) {
          // Usuario autenticado: fusiona carrito y favoritos de invitado si existen en localStorage
          const [cartOutcome, favoritesOutcome] = await Promise.all([
            guestCartItems.length > 0
              ? mergeGuestCartAction(guestCartItems)
              : getCartSnapshotAction(),
            guestFavoriteIds.length > 0
              ? mergeGuestFavoritesAction(guestFavoriteIds)
              : getFavoriteIdsAction(),
          ]);

          if (cartOutcome.ok) {
            if (guestCartItems.length > 0) {
              clearGuestCartStorage();
            }
            setCart(cartOutcome.data);
            cartRef.current = cartOutcome.data;
          }

          if (favoritesOutcome.ok) {
            if (guestFavoriteIds.length > 0) {
              clearGuestFavoritesStorage();
            }
            setFavoriteIds(favoritesOutcome.data);
            favoriteIdsRef.current = favoritesOutcome.data;
          }

          return activeUser;
        }

        // Visitante invitado: sincroniza favoritos locales y enriquece el carrito local desde el servidor
        setFavoriteIds(guestFavoriteIds);
        favoriteIdsRef.current = guestFavoriteIds;

        const guestSnapshotResult = await getCartSnapshotAction(guestCartItems);
        if (guestSnapshotResult.ok) {
          setCart(guestSnapshotResult.data);
          cartRef.current = guestSnapshotResult.data;

          // Mantiene localStorage depurado con las variantes válidas y cantidades ajustadas al stock
          const normalizedGuestItems: GuestCartItemInput[] =
            guestSnapshotResult.data.items.map((item) => ({
              variantId: item.variantId,
              quantity: item.quantity,
            }));
          writeGuestCartStorage(normalizedGuestItems);
        } else if (guestCartItems.length === 0) {
          const empty = createEmptyCartSnapshot(
            cartRef.current.freeShippingThresholdCents,
          );
          setCart(empty);
          cartRef.current = empty;
        }

        return null;
      } catch {
        return userRef.current;
      } finally {
        setIsLoadingSession(false);
      }
    }, []);

  // Hidratación inicial en cliente y sincronización entre pestañas del navegador
  useEffect(() => {
    // Se difiere la hidratación a una tarea asíncrona para no disparar setState de forma
    // síncrona dentro del cuerpo del efecto (evita renders en cascada al montar la app).
    const hydrationTimer = window.setTimeout(() => {
      void refreshSession();
    }, 0);

    function handleStorageChange(event: StorageEvent) {
      if (userRef.current) return;

      if (event.key === GUEST_FAVORITES_STORAGE_KEY) {
        const updatedFavorites = readGuestFavoritesStorage();
        setFavoriteIds(updatedFavorites);
        favoriteIdsRef.current = updatedFavorites;
      } else if (event.key === GUEST_CART_STORAGE_KEY) {
        const updatedGuestCart = readGuestCartStorage();
        void getCartSnapshotAction(updatedGuestCart).then((res) => {
          if (res.ok) {
            setCart(res.data);
            cartRef.current = res.data;
          }
        });
      }
    }

    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.clearTimeout(hydrationTimer);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [refreshSession]);

  /**
   * Agrega unidades de una variante a la bolsa (invitado o autenticado).
   */
  const addToCart = useCallback(
    async (
      variantId: string,
      quantityToAdd = 1,
    ): Promise<ActionResult<CartSnapshot>> => {
      const cleanVariantId = variantId.trim();
      const safeDelta = Math.max(1, Math.floor(quantityToAdd));

      if (!cleanVariantId) {
        return {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Selecciona una variante válida antes de agregar a la bolsa.",
          },
        };
      }

      setIsMutatingCart(true);
      setCartErrorMessage(null);

      try {
        const existingInSnapshot = cartRef.current.items.find(
          (item) => item.variantId === cleanVariantId,
        );
        const currentQty = existingInSnapshot?.quantity ?? 0;
        const maxByKnownStock = existingInSnapshot
          ? Math.min(MAX_QUANTITY_PER_VARIANT, existingInSnapshot.stockQuantity)
          : MAX_QUANTITY_PER_VARIANT;

        if (existingInSnapshot && currentQty >= maxByKnownStock) {
          const stockMsg =
            existingInSnapshot.stockQuantity <= MAX_QUANTITY_PER_VARIANT
              ? `Ya tienes el máximo disponible en stock (${existingInSnapshot.stockQuantity}) en tu bolsa.`
              : `Puedes agregar hasta ${MAX_QUANTITY_PER_VARIANT} unidades por variante.`;
          const limitError: ActionResult<CartSnapshot> = {
            ok: false,
            error: {
              code: "INSUFFICIENT_STOCK",
              message: stockMsg,
            },
          };
          setCartErrorMessage(stockMsg);
          return limitError;
        }

        const targetQuantity = Math.min(
          maxByKnownStock,
          currentQty + safeDelta,
        );

        if (userRef.current) {
          const result = await upsertCartItemAction({
            variantId: cleanVariantId,
            quantity: targetQuantity,
          });

          if (result.ok) {
            setCart(result.data);
            cartRef.current = result.data;
          } else {
            setCartErrorMessage(result.error.message);
          }

          return result;
        }

        // Flujo invitado: actualiza lista local y consulta snapshot enriquecido en servidor
        const currentGuestItems = readGuestCartStorage();
        const existingGuestIndex = currentGuestItems.findIndex(
          (item) => item.variantId === cleanVariantId,
        );

        const nextGuestItems: GuestCartItemInput[] =
          existingGuestIndex >= 0
            ? currentGuestItems.map((item, index) =>
                index === existingGuestIndex
                  ? { ...item, quantity: targetQuantity }
                  : item,
              )
            : [
                ...currentGuestItems,
                { variantId: cleanVariantId, quantity: targetQuantity },
              ];

        const snapshotResult = await getCartSnapshotAction(nextGuestItems);

        if (snapshotResult.ok) {
          const addedItem = snapshotResult.data.items.find(
            (item) => item.variantId === cleanVariantId,
          );

          if (!addedItem || !addedItem.isAvailable || addedItem.quantity <= 0) {
            const unavailableMsg =
              "Esta variante se acaba de agotar y no pudo añadirse a tu bolsa.";
            setCartErrorMessage(unavailableMsg);
            return {
              ok: false,
              error: {
                code: "INSUFFICIENT_STOCK",
                message: unavailableMsg,
              },
            };
          }

          const persistedItems: GuestCartItemInput[] =
            snapshotResult.data.items.map((item) => ({
              variantId: item.variantId,
              quantity: item.quantity,
            }));
          writeGuestCartStorage(persistedItems);
          setCart(snapshotResult.data);
          cartRef.current = snapshotResult.data;
        } else {
          setCartErrorMessage(snapshotResult.error.message);
        }

        return snapshotResult;
      } catch {
        const fallbackError: ActionResult<CartSnapshot> = {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message:
              "No pudimos actualizar tu bolsa en este momento. Intenta nuevamente.",
          },
        };
        setCartErrorMessage(fallbackError.error.message);
        return fallbackError;
      } finally {
        setIsMutatingCart(false);
      }
    },
    [],
  );

  /**
   * Elimina por completo una variante de la bolsa de compras.
   */
  const removeFromCart = useCallback(
    async (variantId: string): Promise<ActionResult<CartSnapshot>> => {
      const cleanVariantId = variantId.trim();
      setIsMutatingCart(true);
      setCartErrorMessage(null);

      try {
        if (userRef.current) {
          const result = await removeCartItemAction(cleanVariantId);
          if (result.ok) {
            setCart(result.data);
            cartRef.current = result.data;
          } else {
            setCartErrorMessage(result.error.message);
          }
          return result;
        }

        const remainingGuestItems = readGuestCartStorage().filter(
          (item) => item.variantId !== cleanVariantId,
        );
        writeGuestCartStorage(remainingGuestItems);

        if (remainingGuestItems.length === 0) {
          const empty = createEmptyCartSnapshot(
            cartRef.current.freeShippingThresholdCents,
          );
          setCart(empty);
          cartRef.current = empty;
          return { ok: true, data: empty };
        }

        const snapshotResult = await getCartSnapshotAction(remainingGuestItems);
        if (snapshotResult.ok) {
          setCart(snapshotResult.data);
          cartRef.current = snapshotResult.data;
          writeGuestCartStorage(
            snapshotResult.data.items.map((item) => ({
              variantId: item.variantId,
              quantity: item.quantity,
            })),
          );
        } else {
          setCartErrorMessage(snapshotResult.error.message);
        }

        return snapshotResult;
      } catch {
        const fallbackError: ActionResult<CartSnapshot> = {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message: "No pudimos retirar la prenda de tu bolsa.",
          },
        };
        setCartErrorMessage(fallbackError.error.message);
        return fallbackError;
      } finally {
        setIsMutatingCart(false);
      }
    },
    [],
  );

  /**
   * Establece la cantidad exacta de una variante en la bolsa (o la elimina si `quantity <= 0`).
   */
  const setItemQuantity = useCallback(
    async (
      variantId: string,
      quantity: number,
    ): Promise<ActionResult<CartSnapshot>> => {
      const cleanVariantId = variantId.trim();
      const normalizedQty = Math.floor(quantity);

      if (normalizedQty <= 0) {
        return removeFromCart(cleanVariantId);
      }

      const cappedQty = Math.min(MAX_QUANTITY_PER_VARIANT, normalizedQty);
      setIsMutatingCart(true);
      setCartErrorMessage(null);

      try {
        if (userRef.current) {
          const result = await upsertCartItemAction({
            variantId: cleanVariantId,
            quantity: cappedQty,
          });
          if (result.ok) {
            setCart(result.data);
            cartRef.current = result.data;
          } else {
            setCartErrorMessage(result.error.message);
          }
          return result;
        }

        const guestItems = readGuestCartStorage();
        const exists = guestItems.some(
          (item) => item.variantId === cleanVariantId,
        );
        const nextGuestItems = exists
          ? guestItems.map((item) =>
              item.variantId === cleanVariantId
                ? { ...item, quantity: cappedQty }
                : item,
            )
          : [...guestItems, { variantId: cleanVariantId, quantity: cappedQty }];

        const snapshotResult = await getCartSnapshotAction(nextGuestItems);
        if (snapshotResult.ok) {
          setCart(snapshotResult.data);
          cartRef.current = snapshotResult.data;
          writeGuestCartStorage(
            snapshotResult.data.items.map((item) => ({
              variantId: item.variantId,
              quantity: item.quantity,
            })),
          );
        } else {
          setCartErrorMessage(snapshotResult.error.message);
        }

        return snapshotResult;
      } catch {
        const fallbackError: ActionResult<CartSnapshot> = {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message: "No pudimos actualizar la cantidad solicitada.",
          },
        };
        setCartErrorMessage(fallbackError.error.message);
        return fallbackError;
      } finally {
        setIsMutatingCart(false);
      }
    },
    [removeFromCart],
  );

  /**
   * Vacía todas las líneas actuales de la bolsa de compras.
   */
  const clearCart = useCallback(async (): Promise<ActionResult<CartSnapshot>> => {
    setIsMutatingCart(true);
    setCartErrorMessage(null);

    try {
      if (userRef.current) {
        const result = await clearCartAction();
        if (result.ok) {
          setCart(result.data);
          cartRef.current = result.data;
        } else {
          setCartErrorMessage(result.error.message);
        }
        return result;
      }

      clearGuestCartStorage();
      const empty = createEmptyCartSnapshot(
        cartRef.current.freeShippingThresholdCents,
      );
      setCart(empty);
      cartRef.current = empty;
      return { ok: true, data: empty };
    } catch {
      const fallbackError: ActionResult<CartSnapshot> = {
        ok: false,
        error: {
          code: "INTERNAL_ERROR",
          message: "No pudimos vaciar la bolsa. Intenta nuevamente.",
        },
      };
      setCartErrorMessage(fallbackError.error.message);
      return fallbackError;
    } finally {
      setIsMutatingCart(false);
    }
  }, []);

  /**
   * Consulta en tiempo constante O(n pequeño) si un producto figura en favoritos.
   */
  const isFavorite = useCallback(
    (productId: string): boolean => favoriteIds.includes(productId),
    [favoriteIds],
  );

  /**
   * Alterna un producto en favoritos con respuesta optimista inmediata.
   */
  const toggleFavorite = useCallback(
    async (
      productId: string,
    ): Promise<ActionResult<{ isFavorite: boolean; favoriteIds: string[] }>> => {
      const cleanProductId = productId.trim();
      if (!cleanProductId) {
        return {
          ok: false,
          error: {
            code: "VALIDATION_ERROR",
            message: "Producto inválido para favoritos.",
          },
        };
      }

      const previousIds = favoriteIdsRef.current;
      const wasFavorite = previousIds.includes(cleanProductId);
      const optimisticIds = wasFavorite
        ? previousIds.filter((id) => id !== cleanProductId)
        : [...previousIds, cleanProductId];

      setFavoriteIds(optimisticIds);
      favoriteIdsRef.current = optimisticIds;

      if (!userRef.current) {
        writeGuestFavoritesStorage(optimisticIds);
        return {
          ok: true,
          data: {
            isFavorite: !wasFavorite,
            favoriteIds: optimisticIds,
          },
        };
      }

      try {
        const result = await toggleFavoriteAction(cleanProductId);
        if (result.ok) {
          setFavoriteIds(result.data.favoriteIds);
          favoriteIdsRef.current = result.data.favoriteIds;
          return result;
        }

        // Revierte actualización optimista si la mutación en servidor falla
        setFavoriteIds(previousIds);
        favoriteIdsRef.current = previousIds;
        return result;
      } catch {
        setFavoriteIds(previousIds);
        favoriteIdsRef.current = previousIds;
        return {
          ok: false,
          error: {
            code: "INTERNAL_ERROR",
            message: "No pudimos actualizar tus favoritos en este momento.",
          },
        };
      }
    },
    [],
  );

  /**
   * Cierra la sesión actual de Supabase y limpia el estado en memoria del cliente.
   */
  const signOut = useCallback(async (): Promise<ActionResult<null>> => {
    const result = await signOutAction();
    if (result.ok) {
      setUser(null);
      userRef.current = null;
      const empty = createEmptyCartSnapshot(
        cartRef.current.freeShippingThresholdCents,
      );
      setCart(empty);
      cartRef.current = empty;
      setFavoriteIds([]);
      favoriteIdsRef.current = [];
      setIsCartOpen(false);
    }
    return result;
  }, []);

  const contextValue = useMemo<ShopSessionContextValue>(
    () => ({
      user,
      isLoadingSession,
      cart,
      isCartOpen,
      openCart,
      closeCart,
      isMutatingCart,
      cartErrorMessage,
      clearCartError,
      addToCart,
      setItemQuantity,
      removeFromCart,
      clearCart,
      favoriteIds,
      isFavorite,
      toggleFavorite,
      refreshSession,
      signOut,
    }),
    [
      user,
      isLoadingSession,
      cart,
      isCartOpen,
      openCart,
      closeCart,
      isMutatingCart,
      cartErrorMessage,
      clearCartError,
      addToCart,
      setItemQuantity,
      removeFromCart,
      clearCart,
      favoriteIds,
      isFavorite,
      toggleFavorite,
      refreshSession,
      signOut,
    ],
  );

  return (
    <ShopSessionContext.Provider value={contextValue}>
      {children}
    </ShopSessionContext.Provider>
  );
}

/**
 * Hook tipado para consumir sesión, bolsa híbrida y favoritos desde cualquier componente cliente.
 */
export function useShopSession(): ShopSessionContextValue {
  const context = useContext(ShopSessionContext);
  if (!context) {
    throw new Error(
      "useShopSession debe utilizarse dentro de un <ShopSessionProvider>.",
    );
  }
  return context;
}
